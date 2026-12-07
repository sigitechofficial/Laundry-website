"use client";

import { BASE_URL } from "./URL";
import { errorMessage, fitWithin, MAX_PHOTO_BYTES } from "./supportTickets";

/*
 * Calls for the /support pages.
 *
 * Signed in: the customer's access token from localStorage, sent the same way as the
 * other customer calls (src/app/store/services/api.js): `accesstoken` + Bearer.
 * Guests (support/guest/*): a short-lived support token from guest/verify, kept in
 * sessionStorage, so it lasts for this tab only. It is never written to localStorage,
 * where it would be mistaken for a sign-in.
 *
 * Plain fetch, not RTK Query: photo uploads need longer than the store's 10 s timeout,
 * and guest calls must not carry the visitor's other access token.
 */

const GUEST_KEY = "jdcSupportGuest";

export class SupportApiError extends Error {
  constructor(status, json) {
    super(errorMessage(status, json));
    this.status = status;
    this.data = json?.data;
  }
}

function customerToken() {
  try {
    return localStorage.getItem("accessToken") || "";
  } catch {
    return "";
  }
}

async function call(path, { method = "GET", body, json, auth } = {}) {
  const headers = {};
  if (auth?.guest) headers.authorization = `Bearer ${auth.guest}`;
  else if (auth === "customer") {
    const t = customerToken();
    if (t) {
      headers.authorization = `Bearer ${t}`;
      headers.accesstoken = t;
    }
  }
  let payload = body;
  if (json !== undefined) {
    headers["content-type"] = "application/json";
    payload = JSON.stringify(json);
  }
  let res;
  try {
    res = await fetch(BASE_URL + path, {
      method,
      headers,
      body: payload,
      credentials: auth === "customer" ? "include" : "omit",
    });
  } catch {
    throw new SupportApiError(0, null);
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok || data?.status === "0") throw new SupportApiError(res.status, data);
  return data?.data;
}

/* ---------- signed-in customer ---------- */

export const customerSupport = {
  setup: (bookingId) =>
    call(`customer/support/setup${bookingId ? `?bookingId=${encodeURIComponent(bookingId)}` : ""}`, { auth: "customer" }),
  orders: (all = false) => call(`customer/support/orders${all ? "?all=1" : ""}`, { auth: "customer" }),
  create: (formData) => call("customer/support/tickets", { method: "POST", body: formData, auth: "customer" }),
  list: ({ status = "all", page = 1, limit = 20 } = {}) =>
    call(`customer/support/tickets?status=${status}&page=${page}&limit=${limit}`, { auth: "customer" }),
  ticket: (id) => call(`customer/support/tickets/${encodeURIComponent(id)}`, { auth: "customer" }),
  reply: (id, formData) =>
    call(`customer/support/tickets/${encodeURIComponent(id)}/messages`, { method: "POST", body: formData, auth: "customer" }),
};

/* ---------- website guest ---------- */

export function readGuestSession() {
  try {
    const raw = sessionStorage.getItem(GUEST_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s?.token || !s?.expiresAt || s.expiresAt <= Date.now()) {
      sessionStorage.removeItem(GUEST_KEY);
      return null;
    }
    return s;
  } catch {
    return null;
  }
}

export function saveGuestSession(token, expiresInSeconds) {
  const s = { token, expiresAt: Date.now() + (Number(expiresInSeconds) || 3600) * 1000 };
  try {
    sessionStorage.setItem(GUEST_KEY, JSON.stringify(s));
  } catch {
    // storage blocked: the session still works in memory for this page
  }
  return s;
}

export function clearGuestSession() {
  try {
    sessionStorage.removeItem(GUEST_KEY);
  } catch {
    // nothing stored
  }
}

export const guestSupport = {
  start: (orderNumber, postcodeOrEmail) =>
    call("support/guest/start", { method: "POST", json: { orderNumber, postcodeOrEmail } }),
  verify: (challengeId, code) => call("support/guest/verify", { method: "POST", json: { challengeId, code } }),
  context: (token) => call("support/guest/context", { auth: { guest: token } }),
  create: (token, formData) => call("support/guest/tickets", { method: "POST", body: formData, auth: { guest: token } }),
  ticket: (token, id) => call(`support/guest/tickets/${encodeURIComponent(id)}`, { auth: { guest: token } }),
  reply: (token, id, formData) =>
    call(`support/guest/tickets/${encodeURIComponent(id)}/messages`, {
      method: "POST",
      body: formData,
      auth: { guest: token },
    }),
};

/* ---------- photos ---------- */

const ACCEPTED = /^image\/(jpe?g|png|webp|heic|heif)$/i;

/**
 * Shrinks a photo to at most 1600px on its long side as an ~80% JPEG before upload.
 * Photos the browser cannot draw (e.g. HEIC outside Safari) are sent as they are,
 * if they are an accepted type and under 10 MB. Returns a File, or throws a message.
 */
export async function preparePhoto(file) {
  const type = file.type || (/\.(heic|heif)$/i.test(file.name) ? "image/heic" : "");
  if (!ACCEPTED.test(type)) throw new Error(`${file.name}: please choose a JPG, PNG, WEBP or HEIC photo.`);
  try {
    const bitmap = await loadImage(file);
    const { width, height } = fitWithin(bitmap.width, bitmap.height, 1600);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff"; // transparent PNGs become white, not black
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();
    if (bitmap.dataset?.url) URL.revokeObjectURL(bitmap.dataset.url);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
    if (!blob) throw new Error("encode");
    const name = `${file.name.replace(/\.[^.]+$/, "") || "photo"}.jpg`;
    return new File([blob], name, { type: "image/jpeg" });
  } catch {
    if (file.size > MAX_PHOTO_BYTES) throw new Error(`${file.name} is over 10 MB. Please choose a smaller photo.`);
    return file;
  }
}

async function loadImage(file) {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      // fall through to <img>
    }
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.dataset.url = url; // revoked once drawn
  img.src = url;
  try {
    await img.decode();
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
  return img;
}

/** Multipart body for a new ticket or a reply. */
export function buildTicketForm(fields, photos = []) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    if (v === undefined || v === null || v === "") continue;
    fd.append(k, typeof v === "string" ? v : String(v));
  }
  for (const p of photos) fd.append("photos", p.file || p, (p.file || p).name);
  return fd;
}

/** Browser summary for the support team (app bugs); no personal data. */
export function deviceInfo() {
  if (typeof navigator === "undefined") return "";
  return `Website | ${navigator.userAgent}`.slice(0, 250);
}
