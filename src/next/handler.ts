import { WebpayClient, type WebpayClientOptions } from "../core/client.js";
import { WebpayApiError, WebpayValidationError } from "../core/errors.js";
import type {
  CreateTransactionInput,
  TransactionResult,
} from "../core/types.js";
import { redirectToWebpay } from "./redirect.js";

export interface WebpayHandlerOptions extends WebpayClientOptions {
  /**
   * Where Transbank sends the user after payment. Must be an absolute URL
   * (Transbank rejects relatives). The handler will POST `token_ws` here.
   */
  returnUrl: string;
  /**
   * Called on `GET /return` when the user comes back from Transbank with
   * `token_ws`. Receives the committed transaction. Return a `Response` or
   * a relative URL to redirect to (e.g. `/checkout/gracias?order=123`).
   *
   * Note: the same handler is also called on POST since some Transbank
   * flows return via POST. Both shapes are normalized.
   */
  onSuccess: (
    result: TransactionResult,
    request: Request,
  ) => Promise<Response | string> | Response | string;
  /**
   * Called when the user aborts on Transbank (we receive `TBK_TOKEN`
   * without `token_ws`) or commit fails. Defaults to redirecting to
   * `/checkout/cancelado`.
   */
  onCancel?: (request: Request) => Promise<Response | string> | Response | string;
  /**
   * Optional error handler. If omitted, errors return 500 with a JSON body.
   */
  onError?: (
    error: unknown,
    request: Request,
  ) => Promise<Response> | Response;
}

/**
 * App Router route handler factory for Webpay Plus.
 *
 * Mount it at `app/api/webpay/return/route.ts`:
 *
 * ```ts
 * import { createWebpayHandler } from "webpay-next/next";
 *
 * const handler = createWebpayHandler({
 *   environment: "integration",
 *   returnUrl: "https://example.com/api/webpay/return",
 *   onSuccess: async (tx) => {
 *     // mark order paid in your DB, then…
 *     return `/checkout/gracias?order=${tx.buyOrder}`;
 *   },
 * });
 *
 * export const GET = handler;
 * export const POST = handler;
 * ```
 *
 * Then start a transaction from a Server Action using `startPayment` from
 * the same module.
 */
export function createWebpayHandler(
  options: WebpayHandlerOptions,
): (request: Request) => Promise<Response> {
  const client = new WebpayClient(options);

  return async (request: Request): Promise<Response> => {
    try {
      const { tokenWs, tbkToken } = await readWebpayParams(request);

      if (!tokenWs) {
        const cancel =
          options.onCancel ??
          (() => "/checkout/cancelado");
        return await toResponse(await cancel(request));
      }

      const result = await client.commit(tokenWs);
      const next = await options.onSuccess(result, request);
      // tbkToken is informational here; commit on token_ws is the source of truth.
      void tbkToken;
      return await toResponse(next);
    } catch (error) {
      if (options.onError) return await options.onError(error, request);
      return jsonError(error);
    }
  };
}

/**
 * Start a Webpay Plus transaction and return an HTML `Response` that
 * auto-POSTs the user to Transbank. Designed to be returned from a
 * Server Action or route handler.
 *
 * ```ts
 * "use server";
 * import { startPayment } from "webpay-next/next";
 *
 * export async function pay(formData: FormData) {
 *   return startPayment({
 *     environment: "integration",
 *     returnUrl: "https://example.com/api/webpay/return",
 *     buyOrder: String(formData.get("order")),
 *     sessionId: String(formData.get("session")),
 *     amount: Number(formData.get("amount")),
 *   });
 * }
 * ```
 */
export async function startPayment(
  input: CreateTransactionInput & WebpayClientOptions,
): Promise<Response> {
  const { buyOrder, sessionId, amount, returnUrl, ...clientOptions } = input;
  const client = new WebpayClient(clientOptions);
  const { token, url } = await client.create({
    buyOrder,
    sessionId,
    amount,
    returnUrl,
  });
  return redirectToWebpay(url, token);
}

async function readWebpayParams(
  request: Request,
): Promise<{ tokenWs: string | null; tbkToken: string | null }> {
  const url = new URL(request.url);
  let tokenWs = url.searchParams.get("token_ws");
  let tbkToken = url.searchParams.get("TBK_TOKEN");

  if ((!tokenWs && !tbkToken) && request.method === "POST") {
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("application/x-www-form-urlencoded")) {
      const form = await request.formData();
      tokenWs ??= asString(form.get("token_ws"));
      tbkToken ??= asString(form.get("TBK_TOKEN"));
    } else if (contentType.includes("application/json")) {
      const body = (await request.json().catch(() => null)) as
        | { token_ws?: string; TBK_TOKEN?: string }
        | null;
      tokenWs ??= body?.token_ws ?? null;
      tbkToken ??= body?.TBK_TOKEN ?? null;
    }
  }

  return { tokenWs, tbkToken };
}

function asString(v: FormDataEntryValue | null): string | null {
  return typeof v === "string" ? v : null;
}

async function toResponse(value: Response | string): Promise<Response> {
  if (value instanceof Response) return value;
  return new Response(null, {
    status: 303,
    headers: { Location: value, "Cache-Control": "no-store" },
  });
}

function jsonError(error: unknown): Response {
  const status =
    error instanceof WebpayValidationError
      ? 400
      : error instanceof WebpayApiError
        ? error.status
        : 500;
  const message =
    error instanceof Error ? error.message : "unknown error";
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
