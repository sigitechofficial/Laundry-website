"use client";

import { BASE_URL } from "./URL";

/*
 * On-hold calls for Profile → On hold bookings, the same as the customer app
 * (lib/modules/profile_module/data/repository/profile_repo.dart):
 *  - list:    GET   customer/getOnHoldBookingsForCustomer?include=resolved
 *  - detail:  GET   customer/getOnHoldBookings/:bookingId   (+ ?include=all for resolved orders)
 *  - answer:  PATCH customer/updateCustomerResponseForOnHoldBooking  (body: utilities/onHold.js buildRequest)
 * Signed-in customer token from localStorage, sent like the other customer calls
 * (`accesstoken` + Bearer). Plain fetch so the list can ask for resolved orders too.
 */

export class OnHoldApiError extends Error {
  constructor(status, json) {
    super(json?.message || json?.error || (status ? "Something went wrong. Please try again." : "No connection. Please try again."));
    this.status = status;
  }
}

function token() {
  try {
    return localStorage.getItem("accessToken") || "";
  } catch {
    return "";
  }
}

async function call(path, { method = "GET", json } = {}) {
  const headers = {};
  const t = token();
  if (t) {
    headers.accesstoken = t;
    headers.authorization = `Bearer ${t}`;
  }
  if (json !== undefined) headers["content-type"] = "application/json";
  let res;
  try {
    res = await fetch(BASE_URL + path, {
      method,
      headers,
      body: json !== undefined ? JSON.stringify(json) : undefined,
      credentials: "include",
    });
  } catch {
    throw new OnHoldApiError(0, null);
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, ok: res.ok && data?.status !== "0", data };
}

/** Orders on hold and resolved ones; [] when the customer has none (the server says 404). */
export async function fetchOnHoldBookings() {
  const r = await call("customer/getOnHoldBookingsForCustomer?include=resolved");
  if (r.status === 404) return [];
  if (!r.ok) throw new OnHoldApiError(r.status, r.data);
  return r.data?.data?.onHoldBookings || [];
}

/** { onHoldBookings, currency } of one order; resolved orders ask for every item. */
export async function fetchOnHoldDetail(bookingId, { resolved = false } = {}) {
  const r = await call(`customer/getOnHoldBookings/${encodeURIComponent(bookingId)}${resolved ? "?include=all" : ""}`);
  if (r.status === 404) return { onHoldBookings: [], currency: {} };
  if (!r.ok) throw new OnHoldApiError(r.status, r.data);
  return { onHoldBookings: r.data?.data?.onHoldBookings || [], currency: r.data?.data?.currency || {} };
}

export async function sendOnHoldAnswers(body) {
  const r = await call("customer/updateCustomerResponseForOnHoldBooking", { method: "PATCH", json: body });
  if (!r.ok) throw new OnHoldApiError(r.status, r.data);
  return r.data;
}
