"use client";

import { BASE_URL } from "./URL";
import { shrinkPhoto } from "./collectionPhoto";
import { MAX_REPAIR_PHOTOS, parseRepairCatalog } from "./repairBooking";

/*
 * Calls for repairs / alterations in a booking (same endpoints as the customer app).
 * Signed in: the access token from localStorage, sent like the other customer calls
 * (`accesstoken` + Bearer). Plain fetch: photo uploads need longer than the store's
 * 10 s timeout, and src/app/store/services/api.js is shared with other work.
 */

export class RepairApiError extends Error {
  constructor(status, json, fallback) {
    super(json?.error || json?.message || fallback);
    this.status = status;
  }
}

function authHeaders() {
  const headers = {};
  try {
    const t = localStorage.getItem("accessToken") || "";
    if (t) {
      headers.authorization = `Bearer ${t}`;
      headers.accesstoken = t;
    }
  } catch {
    /* no storage */
  }
  return headers;
}

async function call(path, init, fallback) {
  let res;
  try {
    res = await fetch(BASE_URL + path, { ...init, headers: authHeaders(), credentials: "include" });
  } catch {
    throw new RepairApiError(0, null, "No connection. Check your internet and try again.");
  }
  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  if (!res.ok || String(json?.status) === "0") throw new RepairApiError(res.status, json, fallback);
  return json?.data;
}

/**
 * GET customer/repairCatalog/:serviceId (prices of the zone at lat/lng).
 * @returns {Promise<Array>} garments with options (parseRepairCatalog)
 */
export async function fetchRepairCatalog(serviceId, { lat, lng } = {}) {
  const q = lat != null && lng != null ? `?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}` : "";
  const data = await call(
    `customer/repairCatalog/${encodeURIComponent(serviceId)}${q}`,
    { method: "GET" },
    "Could not load repair options. Check your connection and try again."
  );
  return parseRepairCatalog(data);
}

/**
 * POST customer/uploadRepairImages (field "images", up to 5). Photos are shrunk first.
 * @returns {Promise<string[]>} server paths for createBooking.repairItems[].imageUrls
 */
export async function uploadRepairImages(files) {
  const list = (files || []).slice(0, MAX_REPAIR_PHOTOS);
  if (!list.length) return [];
  const fd = new FormData();
  for (const original of list) {
    const photo = await shrinkPhoto(original);
    fd.append("images", photo, photo.name || "repair-photo.jpg");
  }
  const data = await call("customer/uploadRepairImages", { method: "POST", body: fd }, "Could not upload repair photos. Try again.");
  const urls = Array.isArray(data?.imageUrls) ? data.imageUrls.map(String).filter(Boolean) : [];
  if (!urls.length) throw new RepairApiError(200, null, "Could not upload repair photos. Try again.");
  return urls;
}
