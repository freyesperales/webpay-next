import { createWebpayHandler } from "webpay-next/next";

const handler = createWebpayHandler({
  environment: "integration",
  returnUrl: "http://localhost:3000/api/webpay/return",

  onSuccess: (tx) => {
    if (tx.status !== "AUTHORIZED") {
      return "/checkout/cancelado";
    }
    const params = new URLSearchParams({
      orden: tx.buyOrder,
      auth: tx.authorizationCode,
    });
    return `/checkout/gracias?${params.toString()}`;
  },

  onCancel: () => "/checkout/cancelado",
});

export const GET = handler;
export const POST = handler;
