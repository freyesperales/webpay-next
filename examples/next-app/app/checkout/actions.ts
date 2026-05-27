"use server";

import { startPayment } from "webpay-next/next";
import { randomUUID } from "node:crypto";

export async function pagar(formData: FormData) {
  const amount = Number(formData.get("amount") ?? 0);

  return startPayment({
    environment: "integration",
    buyOrder: `ORD-${Date.now()}`,
    sessionId: randomUUID(),
    amount,
    returnUrl: "http://localhost:3000/api/webpay/return",
  });
}
