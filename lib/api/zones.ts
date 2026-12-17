"use server";

import { headers } from "next/headers";
import type { ParkingZone } from "@/lib/zones";
import { BookingInput } from "../schemas/booking.schema";
import {
  apiFailure,
  apiSuccess,
  type ApiActionResult,
  type ApiErrorBody,
} from "@/lib/api/action-result";
import type {
  ActivateBookingErrorResponse,
  ActivateBookingResponse,
  BookingQuoteResponse,
  ConfirmBookingResponse,
} from "@/lib/types/zone";

function getApiBaseUrl(): string {
  const base = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
  if (!base) {
    throw new Error("NEXT_PUBLIC_API_URL is not configured");
  }
  return base;
}

/**
 * Headers for every public booking call.
 * X-Client-App-Key identifies this booking site to the API (sent once CLIENT_APP_KEY is set).
 * X-Booking-Host is the browser host: calls run on the Next server, not in the browser.
 */
async function getApiHeaders(
  extra: Record<string, string> = {},
): Promise<Record<string, string>> {
  const key = process.env.CLIENT_APP_KEY?.trim();
  const requestHeaders = await headers();
  const bookingHost =
    process.env.BOOKING_HOST?.trim() ||
    requestHeaders.get("x-forwarded-host") ||
    requestHeaders.get("host");

  return {
    "Content-Type": "application/json",
    ...(key ? { "X-Client-App-Key": key } : {}),
    ...(bookingHost ? { "X-Booking-Host": bookingHost } : {}),
    ...extra,
  };
}

export async function fetchZone(qrId: string) {
  const response = await fetch(
    `${getApiBaseUrl()}/public/zones/${encodeURIComponent(qrId)}/`,
    { cache: "no-store", headers: await getApiHeaders() },
  );
  const data = (await response.json()) as ParkingZone & { detail?: string };

  if (!response.ok) {
    throw new Error(data.detail);
  }

  return data;
}

export async function submitBooking(
  bookingBody: BookingInput,
): Promise<ApiActionResult<BookingQuoteResponse>> {
  const response = await fetch(`${getApiBaseUrl()}/public/bookings/checkout/`, {
    method: "POST",
    headers: await getApiHeaders(),
    body: JSON.stringify(bookingBody),
  });
  const data = (await response.json()) as BookingQuoteResponse & ApiErrorBody;

  if (!response.ok) {
    return apiFailure(data);
  }

  return apiSuccess(data);
}

/**
 * Asks the API whether a checkout was paid, then creates the booking.
 * 200/201 with payment.ok = paid. 202 = shopper has not finished: returned
 * as a failure with `pending: true` (see isPaymentPending).
 * tran_ref = provider reference when the return page has one (Tap's tap_id).
 */
export async function confirmBooking(
  checkout_id: string,
  tran_ref?: string,
): Promise<ApiActionResult<ConfirmBookingResponse>> {
  const response = await fetch(`${getApiBaseUrl()}/public/bookings/confirm/`, {
    method: "POST",
    headers: await getApiHeaders(),
    body: JSON.stringify(tran_ref ? { checkout_id, tran_ref } : { checkout_id }),
  });
  const data = (await response.json()) as ConfirmBookingResponse & ApiErrorBody;

  if (response.status === 202) {
    return apiFailure({ ...data, pending: true });
  }

  if (!response.ok || !data.payment?.ok || !data.booking) {
    return apiFailure({ ...data, status: response.status });
  }

  return apiSuccess(data);
}

export async function activateBooking(params: {
  zone: number;
  plate: string;
}): Promise<ActivateBookingResponse> {
  const search = new URLSearchParams({
    zone: String(params.zone),
    plate: params.plate,
  });
  const response = await fetch(
    `${getApiBaseUrl()}/public/bookings/active/?${search}`,
    {
      cache: "no-store",
      headers: await getApiHeaders(),
    },
  );

  const data = (await response.json()) as
    | ActivateBookingResponse
    | ActivateBookingErrorResponse;

  if (!response.ok) {
    throw data;
  }

  return data as ActivateBookingResponse;
}

export async function fetchBooking(bookingId: string) {
  const response = await fetch(
    `${getApiBaseUrl()}/public/bookings/${bookingId}`,
    {
      cache: "no-store",
      headers: await getApiHeaders(),
    },
  );
  const data = await response.json();

  if (!response.ok) {
    throw data;
  }

  return data;
}

export async function fetchBookingBillHtml(
  bookingId: number,
  plate: string,
): Promise<ApiActionResult<{ html: string }>> {
  const query = new URLSearchParams({ plate });
  const response = await fetch(
    `${getApiBaseUrl()}/public/bookings/${encodeURIComponent(String(bookingId))}/bill/?${query}`,
    {
      cache: "no-store",
      headers: await getApiHeaders({ Accept: "text/html" }),
    },
  );

  if (!response.ok) {
    let error: ApiErrorBody = { detail: "request_failed" };
    try {
      error = (await response.json()) as ApiErrorBody;
    } catch {
      const text = await response.text();
      if (text.length > 0) {
        error = { detail: text.slice(0, 500) };
      }
    }
    return apiFailure(error);
  }

  const html = await response.text();
  return apiSuccess({ html });
}
