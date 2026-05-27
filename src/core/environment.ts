/**
 * Transbank Webpay Plus environments.
 *
 * - `integration`: sandbox. Use the public test credentials below.
 * - `production`: live. Use credentials issued by Transbank to your commerce.
 */
export type Environment = "integration" | "production";

export const BASE_URLS: Record<Environment, string> = {
  integration: "https://webpay3gint.transbank.cl",
  production: "https://webpay3g.transbank.cl",
};

/**
 * Public sandbox credentials published by Transbank for the integration
 * environment. Safe to commit. Do NOT use in production.
 *
 * Source: https://www.transbankdevelopers.cl/documentacion/como_empezar
 */
export const INTEGRATION_CREDENTIALS = {
  commerceCode: "597055555532",
  apiKey: "579B532A7440BB0C9079DED94D31EA1615BACEB56610332264630D42D0A36B1C",
} as const;

export const API_PREFIX = "/rswebpaytransaction/api/webpay/v1.2/transactions";
