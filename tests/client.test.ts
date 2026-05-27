import { describe, expect, it, vi } from "vitest";
import {
  WebpayApiError,
  WebpayClient,
  WebpayNetworkError,
  WebpayValidationError,
} from "../src/index.js";

function mockFetch(
  status: number,
  body: unknown,
): { fetch: typeof fetch; calls: Array<{ url: string; init: RequestInit }> } {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const f: typeof fetch = async (input, init = {}) => {
    calls.push({ url: String(input), init });
    return new Response(
      typeof body === "string" ? body : JSON.stringify(body),
      {
        status,
        headers: { "Content-Type": "application/json" },
      },
    );
  };
  return { fetch: f, calls };
}

describe("WebpayClient.create", () => {
  it("hits the integration endpoint with auth headers and snake_case body", async () => {
    const { fetch, calls } = mockFetch(200, {
      token: "tok_123",
      url: "https://webpay3gint.transbank.cl/webpayserver/initTransaction",
    });
    const client = new WebpayClient({ fetch });

    const res = await client.create({
      buyOrder: "ORD-1",
      sessionId: "sess-1",
      amount: 19990,
      returnUrl: "https://example.com/return",
    });

    expect(res.token).toBe("tok_123");
    expect(calls).toHaveLength(1);
    const call = calls[0]!;
    expect(call.url).toBe(
      "https://webpay3gint.transbank.cl/rswebpaytransaction/api/webpay/v1.2/transactions",
    );
    expect(call.init.method).toBe("POST");
    const headers = call.init.headers as Record<string, string>;
    expect(headers["Tbk-Api-Key-Id"]).toBe("597055555532");
    expect(headers["Tbk-Api-Key-Secret"]).toBeDefined();
    expect(JSON.parse(String(call.init.body))).toEqual({
      buy_order: "ORD-1",
      session_id: "sess-1",
      amount: 19990,
      return_url: "https://example.com/return",
    });
  });

  it("rejects bad input before hitting the network", async () => {
    const fetchSpy = vi.fn();
    const client = new WebpayClient({ fetch: fetchSpy as unknown as typeof fetch });

    await expect(
      client.create({
        buyOrder: "",
        sessionId: "s",
        amount: 100,
        returnUrl: "https://example.com",
      }),
    ).rejects.toBeInstanceOf(WebpayValidationError);

    await expect(
      client.create({
        buyOrder: "ORD",
        sessionId: "s",
        amount: 100,
        returnUrl: "not-a-url",
      }),
    ).rejects.toBeInstanceOf(WebpayValidationError);

    await expect(
      client.create({
        buyOrder: "ORD",
        sessionId: "s",
        amount: -5,
        returnUrl: "https://example.com",
      }),
    ).rejects.toBeInstanceOf(WebpayValidationError);

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("throws WebpayApiError with parsed body on non-2xx", async () => {
    const { fetch } = mockFetch(401, { error_message: "Unauthorized" });
    const client = new WebpayClient({ fetch });

    await expect(
      client.create({
        buyOrder: "ORD",
        sessionId: "s",
        amount: 100,
        returnUrl: "https://example.com",
      }),
    ).rejects.toMatchObject({
      name: "WebpayApiError",
      status: 401,
      body: { error_message: "Unauthorized" },
    });
  });
});

describe("WebpayClient.commit", () => {
  it("returns camelCased TransactionResult", async () => {
    const { fetch, calls } = mockFetch(200, {
      vci: "TSY",
      amount: 19990,
      status: "AUTHORIZED",
      buy_order: "ORD-1",
      session_id: "sess-1",
      card_detail: { card_number: "6623" },
      accounting_date: "0327",
      transaction_date: "2026-03-27T12:00:00.000Z",
      authorization_code: "123456",
      payment_type_code: "VN",
      response_code: 0,
      installments_number: 0,
    });
    const client = new WebpayClient({ fetch });

    const tx = await client.commit("tok_xyz");

    expect(tx.buyOrder).toBe("ORD-1");
    expect(tx.cardDetail.cardNumber).toBe("6623");
    expect(tx.authorizationCode).toBe("123456");
    expect(tx.status).toBe("AUTHORIZED");
    expect(calls[0]!.init.method).toBe("PUT");
    expect(calls[0]!.url).toContain("/transactions/tok_xyz");
  });

  it("requires a token", async () => {
    const client = new WebpayClient({ fetch: vi.fn() as unknown as typeof fetch });
    await expect(client.commit("")).rejects.toBeInstanceOf(WebpayValidationError);
  });
});

describe("WebpayClient.refund", () => {
  it("POSTs amount to refunds endpoint", async () => {
    const { fetch, calls } = mockFetch(200, {
      type: "REVERSED",
      authorization_code: "999",
    });
    const client = new WebpayClient({ fetch });

    const res = await client.refund("tok_a", 5000);

    expect(res.type).toBe("REVERSED");
    expect(res.authorizationCode).toBe("999");
    expect(calls[0]!.url).toContain("/transactions/tok_a/refunds");
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ amount: 5000 });
  });

  it("rejects non-positive amounts", async () => {
    const client = new WebpayClient({ fetch: vi.fn() as unknown as typeof fetch });
    await expect(client.refund("tok", 0)).rejects.toBeInstanceOf(
      WebpayValidationError,
    );
  });
});

describe("WebpayClient construction", () => {
  it("requires credentials in production", () => {
    expect(() => new WebpayClient({ environment: "production" })).toThrow(
      WebpayValidationError,
    );
    expect(
      () =>
        new WebpayClient({
          environment: "production",
          commerceCode: "x",
          apiKey: "y",
        }),
    ).not.toThrow();
  });

  it("uses production base URL when environment is production", async () => {
    const { fetch, calls } = mockFetch(200, { token: "t", url: "u" });
    const client = new WebpayClient({
      environment: "production",
      commerceCode: "x",
      apiKey: "y",
      fetch,
    });
    await client.create({
      buyOrder: "O",
      sessionId: "s",
      amount: 1,
      returnUrl: "https://e.com",
    });
    expect(calls[0]!.url).toContain("webpay3g.transbank.cl");
  });
});

describe("network errors", () => {
  it("wraps fetch failures in WebpayNetworkError", async () => {
    const f: typeof fetch = () => Promise.reject(new Error("ECONNRESET"));
    const client = new WebpayClient({ fetch: f });
    await expect(client.commit("tok")).rejects.toBeInstanceOf(
      WebpayNetworkError,
    );
  });
});

describe("WebpayApiError export", () => {
  it("is a subclass of Error for proper instanceof checks", () => {
    const e = new WebpayApiError("x", 500, {});
    expect(e).toBeInstanceOf(Error);
    expect(e.name).toBe("WebpayApiError");
  });
});
