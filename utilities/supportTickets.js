/*
 * Support tickets: pure helpers shared by the /support pages (no browser APIs here,
 * so they run under `node --test`, see supportTickets.test.mjs).
 * API contract: customer/support/* (signed in) and support/guest/* (website guests).
 */

export const CONTACT_OPTIONS = [
  { value: "email", label: "Email" },
  { value: "phone", label: "Phone call" },
  { value: "app", label: "In the app" },
];

export const MAX_DESCRIPTION = 4000;
export const DEFAULT_MIN_DESCRIPTION = 20;
export const DEFAULT_MAX_PHOTOS = 5;
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

/**
 * Problem types grouped for display, in API order:
 * [{ group, label, items: [category] }]. Unavailable types are left out.
 */
export function groupCategories(categories, { withOrder = true } = {}) {
  const groups = [];
  const byKey = new Map();
  for (const c of categories || []) {
    if (!c || c.available === false) continue;
    // "Not about an order": only problem types that do not need one
    if (!withOrder && c.needsOrder) continue;
    const key = c.group || "other";
    if (!byKey.has(key)) {
      const g = { group: key, label: c.groupLabel || "Other", items: [] };
      byKey.set(key, g);
      groups.push(g);
    }
    byKey.get(key).items.push(c);
  }
  return groups;
}

/** Ticked items as the API wants them: [{ id, qty }] for ticked lines only. */
export function pickedItems(picked) {
  return Object.entries(picked || {})
    .filter(([, qty]) => Number(qty) > 0)
    .map(([id, qty]) => ({ id: Number(id), qty: Number(qty) }));
}

/**
 * Checks the report form before it is sent. Returns { field: message } (empty = fine).
 * form: { category, description, picked, photos, contactPreference, contactTime }
 */
export function validateReport(form, { minDescription = DEFAULT_MIN_DESCRIPTION } = {}) {
  const errors = {};
  const c = form.category;
  if (!c) {
    errors.category = "Choose what went wrong.";
    return errors;
  }
  if (c.needsItems && !pickedItems(form.picked).length) {
    errors.items = "Tick the item or items this is about.";
  }
  const text = String(form.description || "").trim();
  if (text.length < minDescription) {
    errors.description = `Please tell us a little more (at least ${minDescription} characters).`;
  } else if (text.length > MAX_DESCRIPTION) {
    errors.description = `Please keep it under ${MAX_DESCRIPTION} characters.`;
  }
  const need = Number(c.minPhotos) || 0;
  if ((form.photos?.length || 0) < need) {
    errors.photos = need === 1 ? "Please add a photo." : `Please add at least ${need} photos.`;
  }
  if (form.contactPreference === "phone" && !String(form.contactTime || "").trim()) {
    errors.contactTime = "Tell us a good time to call.";
  }
  return errors;
}

/** Full address of an attachment (the API sends paths relative to its base URL). */
export function attachmentUrl(baseUrl, url) {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  const base = String(baseUrl || "").replace(/\/+$/, "");
  return `${base}/${String(url).replace(/^\/+/, "")}`;
}

/** "We'll reply within 8 working hours." from the API promise text. */
export function promiseText(promise) {
  return promise ? `We'll reply within ${promise}.` : "We'll reply as soon as we can.";
}

/**
 * Message for a failed call: the API's own message (always written for people),
 * or a fallback by status.
 */
export function errorMessage(status, json) {
  const msg = json?.message || json?.error;
  if (msg && typeof msg === "string") return msg;
  if (status === 401 || status === 403) return "Your session has ended. Please start again.";
  if (status === 404) return "We couldn't find that.";
  if (status === 429) return "Too many tries. Please wait a while and try again.";
  if (status === 503) return "This is not available right now. Please try again later.";
  if (!status) return "We couldn't reach Just Dry Cleans. Check your connection and try again.";
  return "Something went wrong. Please try again.";
}

/** Tone of a status badge. */
export function statusTone(status) {
  if (status === "waiting_customer") return "action";
  if (status === "resolved" || status === "closed") return "done";
  return "open";
}

/** Width and height that fit inside max x max, keeping the shape (never enlarges). */
export function fitWithin(width, height, max = 1600) {
  const w = Number(width) || 0;
  const h = Number(height) || 0;
  if (!w || !h) return { width: w, height: h };
  const scale = Math.min(1, max / Math.max(w, h));
  return { width: Math.round(w * scale), height: Math.round(h * scale) };
}

/** Order line for pickers: "445-144238 · Delivered 15 Oct" style parts. */
export function orderStageLabel(order) {
  if (!order) return "";
  if (order.stage === "delivered") return "Delivered";
  if (order.stage === "cancelled") return "Cancelled";
  return order.status || "In progress";
}

/**
 * One line about an order for pickers: "Delivered 15 Oct 2026", "Awaiting Collection ·
 * collection 15 Dec 2026", "Cancelled". formatDate turns an ISO date into display text.
 */
export function orderLine(order, formatDate) {
  if (!order) return "";
  if (order.stage === "delivered") return order.deliveredAt ? `Delivered ${formatDate(order.deliveredAt)}` : "Delivered";
  const stage = orderStageLabel(order);
  if (order.stage === "cancelled") return stage;
  return order.collectionDate ? `${stage} · collection ${formatDate(order.collectionDate)}` : stage;
}

/** Guest code: exactly 4 digits. */
export const isGuestCode = (code) => /^\d{4}$/.test(String(code || "").trim());
