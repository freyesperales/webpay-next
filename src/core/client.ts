import {
  API_PREFIX,
  BASE_URLS,
  INTEGRATION_CREDENTIALS,
  type Environment,
} from "./environment.js";
import {
  WebpayApiError,
  WebpayNetworkError,
  WebpayValidationError,
} from "./errors.js";
import type {
  CaptureInput,
  CaptureResponse,
  CreateTransactionInput,
  CreateTransactionResponse,
  RefundResponse,
  TransactionResult,
} from "./types.js";

export interface WebpayClientOptions {
  /**
   * `"integration"` uses Transbank's sandbox. `"production"` hits live.
   * Defaults to `"integration"` so a misconfigured deploy can't charge cards.
   */
  environment?: Environment;
  /**
   * Commerce code (`Tbk-Api-Key-Id`). Defaults to the public sandbox code
   * when `environment === "integration"`. Required in production.
   */
  commerceCode?: string;
  /**
   * Secret (`Tbk-Api-Key-Secret`). Defaults to the public sandbox secret
   * when `environment === "integration"`. Required in production.
   */
  apiKey?: string;
  /** Override base URL — useful for tests with a mock server. */
  baseUrl?: string;
  /** Override `fetch` — handy for tests or custom transports. */
  fetch?: typeof fetch;
  /** Request timeout in ms. Default: 30s. */
  timeoutMs?: number;
}

/**
 * Low-level Webpay Plus client. Stateless and safe to share across requests.
 *
 * Use the `next` adapter (`webpay-next/next`) for Next.js integrations
 * instead of calling this directly when possible.
 */
export class WebpayClient {
  readonly environment: Environment;
  readonly #commerceCode: string;
  readonly #apiKey: string;
  readonly #baseUrl: string;
  readonly #fetch: typeof fetch;
  readonly #timeoutMs: number;

  constructor(options: WebpayClientOptions = {}) {
    this.environment = options.environment ?? "integration";

    if (this.environment === "production") {
      if (!options.commerceCode || !options.apiKey) {
        throw new WebpayValidationError(
          "commerceCode and apiKey are required when environment is 'production'",
        );
      }
      this.#commerceCode = options.commerceCode;
      this.#apiKey = options.apiKey;
    } else {
      this.#commerceCode =
        options.commerceCode ?? INTEGRATION_CREDENTIALS.commerceCode;
      this.#apiKey = options.apiKey ?? INTEGRATION_CREDENTIALS.apiKey;
    }

    this.#baseUrl = options.baseUrl ?? BASE_URLS[this.environment];
    this.#fetch = options.fetch ?? globalThis.fetch;
    this.#timeoutMs = options.timeoutMs ?? 30_000;

    if (!this.#fetch) {
      throw new WebpayValidationError(
        "global fetch is not available — pass `fetch` in options (Node 18+ has it built in)",
      );
    }
  }

  /**
   * Create a new transaction. Redirect the user to `response.url` via POST
   * with a single field `token_ws=response.token`.
   */
  async create(
    input: CreateTransactionInput,
  ): Promise<CreateTransactionResponse> {
    validateCreate(input);
    return this.#request<CreateTransactionResponse>("POST", API_PREFIX, {
      buy_order: input.buyOrder,
      session_id: input.sessionId,
      amount: input.amount,
      return_url: input.returnUrl,
    });
  }

  /**
   * Confirm a transaction after the user returns from Transbank.
   * Must be called exactly once per `token_ws`, within the configured
   * Transbank timeout (usually a few minutes). Idempotent retries return
   * the same authorization on the same token.
   */
  async commit(token: string): Promise<TransactionResult> {
    requireToken(token);
    return this.#request<TransactionResult>(
      "PUT",
      `${API_PREFIX}/${encodeURIComponent(token)}`,
    );
  }

  /**
   * Look up the current state of a transaction without authorizing it.
   * Safe to call multiple times.
   */
  async status(token: string): Promise<TransactionResult> {
    requireToken(token);
    return this.#request<TransactionResult>(
      "GET",
      `${API_PREFIX}/${encodeURIComponent(token)}`,
    );
  }

  /**
   * Refund or reverse a transaction.
   *
   * - If called the same day before settlement, Transbank reverses it
   *   (`type: "REVERSED"`).
   * - After settlement, it issues a nullification (`type: "NULLIFIED"`).
   *   Partial nullifications are allowed up to the captured amount.
   */
  async refund(token: string, amount: number): Promise<RefundResponse> {
    requireToken(token);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new WebpayValidationError("refund amount must be > 0");
    }
    return this.#request<RefundResponse>(
      "POST",
      `${API_PREFIX}/${encodeURIComponent(token)}/refunds`,
      { amount },
    );
  }

  /**
   * Capture a previously authorized (but not yet captured) transaction.
   * Only available for commerces configured with deferred capture.
   */
  async capture(
    token: string,
    input: CaptureInput,
  ): Promise<CaptureResponse> {
    requireToken(token);
    return this.#request<CaptureResponse>(
      "PUT",
      `${API_PREFIX}/${encodeURIComponent(token)}/capture`,
      {
        buy_order: input.buyOrder,
        authorization_code: input.authorizationCode,
        capture_amount: input.captureAmount,
      },
    );
  }

  async #request<T>(
    method: "GET" | "POST" | "PUT",
    path: string,
    body?: unknown,
  ): Promise<T> {
    const url = `${this.#baseUrl}${path}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.#timeoutMs);

    let response: Response;
    try {
      response = await this.#fetch(url, {
        method,
        headers: {
          "Tbk-Api-Key-Id": this.#commerceCode,
          "Tbk-Api-Key-Secret": this.#apiKey,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (cause) {
      throw new WebpayNetworkError(
        cause instanceof Error ? cause.message : "network request failed",
        { cause },
      );
    } finally {
      clearTimeout(timer);
    }

    const text = await response.text();
    const parsed = text ? safeJson(text) : undefined;

    if (!response.ok) {
      const detail =
        (parsed && typeof parsed === "object" && "error_message" in parsed
          ? String((parsed as { error_message: unknown }).error_message)
          : undefined) ?? `${response.status} ${response.statusText}`;
      throw new WebpayApiError(
        `Webpay ${method} ${path} failed: ${detail}`,
        response.status,
        parsed ?? text,
      );
    }

    return camelize(parsed) as T;
  }
}

function validateCreate(input: CreateTransactionInput): void {
  if (!input.buyOrder || input.buyOrder.length > 26) {
    throw new WebpayValidationError(
      "buyOrder is required and must be ≤ 26 chars",
    );
  }
  if (!input.sessionId || input.sessionId.length > 61) {
    throw new WebpayValidationError(
      "sessionId is required and must be ≤ 61 chars",
    );
  }
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new WebpayValidationError("amount must be a positive number");
  }
  if (!input.returnUrl || !/^https?:\/\//.test(input.returnUrl)) {
    throw new WebpayValidationError(
      "returnUrl is required and must start with http(s)://",
    );
  }
}

function requireToken(token: string): void {
  if (!token || typeof token !== "string") {
    throw new WebpayValidationError("token is required");
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

// Transbank uses snake_case; this SDK exposes camelCase to match TS norms.
function camelize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(camelize);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[snakeToCamel(k)] = camelize(v);
    }
    return out;
  }
  return value;
}

function snakeToCamel(s: string): string {
  return s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
}
