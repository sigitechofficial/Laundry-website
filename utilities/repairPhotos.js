"use client";

import { MAX_REPAIR_PHOTOS } from "./repairBooking";

/**
 * Repair photos not uploaded yet, per garment line (localId -> File[]).
 *
 * Like the app, photos are uploaded only when the order is placed (Payment), so nothing
 * is stored for an order that is never placed. Files cannot go in the cart (localStorage),
 * so they are kept here for this visit; once uploaded, their server paths go on the line
 * (repairItems[].imageUrls) and the files are dropped. A page reload loses photos that were
 * not uploaded yet (the garment line itself stays).
 */
const pending = new Map();

export const getRepairPhotos = (localId) => pending.get(localId) || [];

export const setRepairPhotos = (localId, files) => {
  const list = Array.isArray(files) ? files.filter(Boolean).slice(0, MAX_REPAIR_PHOTOS) : [];
  if (list.length) pending.set(localId, list);
  else pending.delete(localId);
};

export const pendingRepairPhotoCount = (localId) => getRepairPhotos(localId).length;

/** Keep only the lines still in the cart. */
export const keepRepairPhotos = (localIds) => {
  const keep = new Set(localIds || []);
  for (const id of [...pending.keys()]) if (!keep.has(id)) pending.delete(id);
};

export const clearRepairPhotos = () => pending.clear();
