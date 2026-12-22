"use client";

import { BASE_URL } from "./URL";
import { errorMessage } from "./supportTickets";

/*
 * Calls for the profile tabs Payment methods, Credit & cashback and Unpaid fees.
 *
 * Same sign-in as the other customer calls (src/app/store/services/api.js): the
 * access token from localStorage, sent as `accesstoken` and Bearer.
 *
 * The backend answers { status: "1" | "0", message, data }, except GET customer/credit,
 * which answers { success: true, data }. Both are accepted; the call returns `data`
 * (with the server's message on `message` for the card actions) or throws
 * AccountApiError with a message that can be shown.
 */

export class AccountApiError extends Error {
  constructor(status, json) {
    super(errorMessage(status, json));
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
    headers.authorization = `Bearer ${t}`;
    headers.accesstoken = t;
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
    throw new AccountApiError(0, null);
  }
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  const ok = res.ok && body && (body.status === "1" || body.status === 1 || body.success === true);
  if (!ok) throw new AccountApiError(res.status, body);
  return { data: body.data ?? null, message: typeof body.message === "string" ? body.message : "" };
}

export const paymentMethodsApi = {
  /** { defaultPaymentMethodId, cards: [{ paymentMethodId, brand, last4, expMonth, expYear, isDefault, isExpired }] } */
  list: () => call("customer/payment-methods"),
  /** { setupIntentId, clientSecret, customerId, … }: a SetupIntent to save a card (no charge). */
  setupIntent: () => call("customer/payment-methods/setup-intent", { method: "POST" }),
  /** Saves the card from a confirmed SetupIntent and makes it the active card. */
  add: (paymentMethodId) => call("customer/payment-methods", { method: "POST", json: { paymentMethodId } }),
  setActive: (paymentMethodId) => call("customer/payment-methods/default", { method: "PATCH", json: { paymentMethodId } }),
  remove: (paymentMethodId) =>
    call(`customer/payment-methods/${encodeURIComponent(paymentMethodId)}`, { method: "DELETE" }),
};

/** Credit balance (cashback) and one page of its history, newest first. */
export const getCredit = ({ page = 1, limit = 20 } = {}) => call(`customer/credit?page=${page}&limit=${limit}`);

/** Unpaid fees from earlier orders, and whether cash is blocked. */
export const getOutstandingFees = () => call("customer/outstandingFees");

/*
 * Refer a friend (Profile -> Invite friends, ?ref= links, sign-up). Helpers: utilities/referral.js.
 *  - getReferral:        the customer's code, link, offer, reward, terms, stats and friends.
 *  - checkReferralCode:  whether a friend's code works (no sign-in needed; may answer 429).
 *  - applyReferralCode:  adds a friend's code after sign-up; answers with the same data as getReferral.
 */
export const getReferral = () => call("customer/referral");
export const checkReferralCode = (code) => call(`customer/referral/check?code=${encodeURIComponent(code)}`);
export const applyReferralCode = (code) =>
  call("customer/referral/apply", { method: "POST", json: { code, source: "website" } });
