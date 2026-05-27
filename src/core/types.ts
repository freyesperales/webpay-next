/**
 * Request to create a new Webpay Plus transaction.
 */
export interface CreateTransactionInput {
  /** Your internal order ID. Max 26 chars. Shown on Transbank dashboard. */
  buyOrder: string;
  /** Unique session identifier (e.g. cart token or user session). Max 61 chars. */
  sessionId: string;
  /** Amount in CLP (no decimals) or UF (2 decimals). Max 99,999,999. */
  amount: number;
  /** Absolute URL where Transbank will redirect the user after payment. */
  returnUrl: string;
}

/**
 * Response from creating a transaction. The user must be redirected to
 * `url` via a POST form with `token_ws=token` as the only field.
 */
export interface CreateTransactionResponse {
  /** Token to identify the transaction. Use it on commit/status/refund. */
  token: string;
  /** Transbank URL where the user enters card details. */
  url: string;
}

/**
 * Full transaction details returned by `commit` and `status`.
 */
export interface TransactionResult {
  /** Visa Card Indicator. Empty string for non-Visa cards. */
  vci: string;
  amount: number;
  status: TransactionStatus;
  buyOrder: string;
  sessionId: string;
  cardDetail: {
    cardNumber: string;
  };
  accountingDate: string;
  transactionDate: string;
  authorizationCode: string;
  paymentTypeCode: PaymentTypeCode;
  responseCode: number;
  installmentsAmount?: number;
  installmentsNumber: number;
  balance?: number;
}

export type TransactionStatus =
  | "INITIALIZED"
  | "AUTHORIZED"
  | "FAILED"
  | "NULLIFIED"
  | "PARTIALLY_NULLIFIED"
  | "CAPTURED"
  | "REVERSED";

/**
 * Codes Transbank returns to identify the payment method/installments plan.
 * See https://www.transbankdevelopers.cl/referencia/webpay#codigos-de-tipo-de-pago
 */
export type PaymentTypeCode =
  | "VD" // Venta Débito
  | "VN" // Venta Normal (sin cuotas)
  | "VC" // Venta en cuotas
  | "SI" // Sin Interés (3 cuotas)
  | "S2" // Sin Interés (2 cuotas)
  | "NC" // N° de cuotas sin interés
  | "VP"; // Venta Prepago

export interface RefundResponse {
  type: "REVERSED" | "NULLIFIED";
  authorizationCode?: string;
  authorizationDate?: string;
  nullifiedAmount?: number;
  balance?: number;
  responseCode?: number;
}

export interface CaptureInput {
  buyOrder: string;
  authorizationCode: string;
  captureAmount: number;
}

export interface CaptureResponse {
  authorizationCode: string;
  authorizationDate: string;
  capturedAmount: number;
  responseCode: number;
}
