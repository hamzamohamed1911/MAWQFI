/** Serializable API error body (DRF-style field errors, `detail`, etc.). */
export type ApiErrorBody = Record<string, unknown>;

export type ApiActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ApiErrorBody };

export function apiSuccess<T>(data: T): ApiActionResult<T> {
  return { ok: true, data };
}

export function apiFailure(error: ApiErrorBody): ApiActionResult<never> {
  return { ok: false, error };
}

/** True when confirm answered 202: the shopper has not finished paying yet. */
export function isPaymentPending(error: ApiErrorBody): boolean {
  return error.pending === true;
}
