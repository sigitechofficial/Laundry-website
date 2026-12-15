"use client";

import { BASE_URL } from "./URL";

/*
 * Calls for the after-delivery actions on an order (rate, extra tip, calendar).
 * Signed-in customer only: the access token from localStorage, sent like the other
 * customer calls (`accesstoken` + Bearer). Plain fetch so the dialogs can show the
 * backend's own message when something is refused.
 */

export class OrderApiError extends Error {
  constructor(status, json) {
    const fallback = status === 0 ? "No connection. Please check your internet and try again." : "Something went wrong. Please try again.";
    super((json && (json.message || json.error)) || fallback);
    this.status = status;
  }
}

async function call(path, { method = "GET", json } = {}) {
  const headers = {};
  try {
    const t = localStorage.getItem("accessToken");
    if (t) {
      headers.authorization = `Bearer ${t}`;
      headers.accesstoken = t;
    }
  } catch {
    /* no storage */
  }
  if (json !== undefined) headers["content-type"] = "application/json";
  let res;
  try {
    res = await fetch(BASE_URL + path, { method, headers, body: json !== undefined ? JSON.stringify(json) : undefined });
  } catch {
    throw new OrderApiError(0, null);
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok || data?.status === "0") throw new OrderApiError(res.status, data);
  return data?.data;
}

const id = (bookingId) => encodeURIComponent(bookingId);

export const orderExtrasApi = {
  reviewEligibility: (bookingId) => call(`customer/bookings/${id(bookingId)}/reviewEligibility`),
  reviewReasonCodes: () => call("customer/reviewReasonCodes"),
  /** { hasPending, count, latest: { bookingId, orderTrackId } }: finished orders not rated yet. */
  pendingReviews: () => call("customer/pendingShopReviews?limit=5"),
  submitReview: (body) => call("customer/shopReviews", { method: "POST", json: body }),
  extraTip: (bookingId) => call(`customer/bookings/${id(bookingId)}/extra-tip`),
  addExtraTip: (bookingId, amount) => call(`customer/bookings/${id(bookingId)}/extra-tip`, { method: "POST", json: { amount } }),
  calendar: (bookingId) => call(`customer/bookings/${id(bookingId)}/calendar`),
};

export const recurringApi = {
  series: (bookingId) => call(`customer/bookings/${id(bookingId)}/recurringSeries`),
  setTip: ({ planId, bookingId, amount }) =>
    call("customer/recurringPlan/tip", { method: "POST", json: { ...(planId ? { planId } : {}), ...(bookingId ? { bookingId } : {}), amount } }),
  update: ({ planId, action, paymentType }) =>
    call("customer/recurringPlan", { method: "POST", json: { planId, action, ...(paymentType ? { paymentType } : {}) } }),
};
