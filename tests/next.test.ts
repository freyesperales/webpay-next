import { describe, expect, it, vi } from "vitest";
import {
  buildRedirectHtml,
  createWebpayHandler,
  redirectToWebpay,
  startPayment,
} from "../src/next/index.js";

function mockFetch(body: unknown): typeof fetch {
  return async () =>
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
}

describe("buildRedirectHtml", () => {
  it("includes a self-submitting form with the token and URL", () => {
    const html = buildRedirectHtml(
      "https://webpay3gint.transbank.cl/webpayserver/initTransaction",
      "tok_abc",
    );
    expect(html).toContain(
      'action="https://webpay3gint.transbank.cl/webpayserver/initTransaction"',
    );
    expect(html).toContain('name="token_ws"');
    expect(html).toContain('value="tok_abc"');
    expect(html).toContain("getElementById('wp').submit()");
  });

  it("escapes HTML in token and url", () => {
    const html = buildRedirectHtml(
      'https://e.com/"><script>x',
      '"><script>alert(1)</script>',
    );
    expect(html).not.toContain("<script>alert(1)");
    expect(html).toContain("&lt;script&gt;alert(1)");
  });
});

describe("redirectToWebpay", () => {
  it("returns a no-store HTML response", async () => {
    const res = redirectToWebpay("https://e.com", "tok");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/html");
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const text = await res.text();
    expect(text).toContain("tok");
  });
});

describe("startPayment", () => {
  it("returns an HTML POST-redirect after creating the transaction", async () => {
    const res = await startPayment({
      fetch: mockFetch({
        token: "tok_x",
        url: "https://webpay3gint.transbank.cl/webpayserver/initTransaction",
      }),
      buyOrder: "ORD",
      sessionId: "S",
      amount: 1000,
      returnUrl: "https://example.com/return",
    });
    const html = await res.text();
    expect(html).toContain("tok_x");
    expect(html).toContain("webpayserver/initTransaction");
  });
});

describe("createWebpayHandler", () => {
  const baseOptions = {
    returnUrl: "https://example.com/api/webpay/return",
    fetch: mockFetch({
      vci: "TSY",
      amount: 1000,
      status: "AUTHORIZED",
      buy_order: "ORD-9",
      session_id: "S",
      card_detail: { card_number: "6623" },
      accounting_date: "0327",
      transaction_date: "2026-03-27T00:00:00Z",
      authorization_code: "1",
      payment_type_code: "VN",
      response_code: 0,
      installments_number: 0,
    }),
  };

  it("commits token_ws from query and calls onSuccess", async () => {
    const onSuccess = vi.fn().mockResolvedValue("/checkout/gracias?o=ORD-9");
    const handler = createWebpayHandler({
      ...baseOptions,
      onSuccess,
    });

    const req = new Request(
      "https://app.example.com/api/webpay/return?token_ws=tok_a",
    );
    const res = await handler(req);

    expect(onSuccess).toHaveBeenCalledOnce();
    const tx = onSuccess.mock.calls[0]![0];
    expect(tx.buyOrder).toBe("ORD-9");
    expect(res.status).toBe(303);
    expect(res.headers.get("Location")).toBe("/checkout/gracias?o=ORD-9");
  });

  it("reads token_ws from POST form body", async () => {
    const onSuccess = vi.fn().mockReturnValue("/ok");
    const handler = createWebpayHandler({ ...baseOptions, onSuccess });

    const form = new URLSearchParams({ token_ws: "tok_b" });
    const req = new Request("https://app.example.com/api/webpay/return", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });
    const res = await handler(req);
    expect(onSuccess).toHaveBeenCalledOnce();
    expect(res.headers.get("Location")).toBe("/ok");
  });

  it("calls onCancel when only TBK_TOKEN is present (user aborted)", async () => {
    const onCancel = vi.fn().mockReturnValue("/cancelado");
    const handler = createWebpayHandler({
      ...baseOptions,
      onSuccess: () => "/ok",
      onCancel,
    });

    const req = new Request(
      "https://app.example.com/api/webpay/return?TBK_TOKEN=abc&TBK_ORDEN_COMPRA=ORD",
    );
    const res = await handler(req);

    expect(onCancel).toHaveBeenCalledOnce();
    expect(res.headers.get("Location")).toBe("/cancelado");
  });

  it("defaults onCancel to /checkout/cancelado", async () => {
    const handler = createWebpayHandler({
      ...baseOptions,
      onSuccess: () => "/ok",
    });

    const req = new Request("https://app.example.com/api/webpay/return");
    const res = await handler(req);
    expect(res.headers.get("Location")).toBe("/checkout/cancelado");
  });

  it("forwards onSuccess Response objects unchanged", async () => {
    const customResponse = new Response("done", { status: 200 });
    const handler = createWebpayHandler({
      ...baseOptions,
      onSuccess: () => customResponse,
    });

    const req = new Request(
      "https://app.example.com/api/webpay/return?token_ws=tok_z",
    );
    const res = await handler(req);
    expect(res).toBe(customResponse);
  });
});
