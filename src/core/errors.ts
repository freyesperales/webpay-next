/**
 * Base class for every error thrown by webpay-next.
 *
 * Catch this if you want to handle any SDK error generically. For specific
 * failure modes, narrow to one of the subclasses below.
 */
export class WebpayError extends Error {
  override readonly name: string = "WebpayError";
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
  }
}

/**
 * The Transbank API returned a non-2xx response.
 *
 * - `status` is the HTTP status code.
 * - `body` is the parsed JSON body (Transbank usually returns `{ error_message }`).
 */
export class WebpayApiError extends WebpayError {
  override readonly name = "WebpayApiError";
  constructor(
    message: string,
    public readonly status: number,
    public readonly body: unknown,
  ) {
    super(message);
  }
}

/**
 * Thrown when input validation fails before hitting the API (bad amount,
 * missing token, etc). Helps catch developer mistakes early.
 */
export class WebpayValidationError extends WebpayError {
  override readonly name = "WebpayValidationError";
}

/**
 * Thrown when the network request fails (DNS, timeout, ECONNRESET) — i.e.
 * the SDK never received a response. Useful to drive retries.
 */
export class WebpayNetworkError extends WebpayError {
  override readonly name = "WebpayNetworkError";
}
