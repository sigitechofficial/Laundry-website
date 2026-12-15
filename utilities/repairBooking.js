/*
 * Repairs / alterations in a booking: pure helpers (no browser APIs here, so they run
 * under `node --test`, see repairBooking.test.mjs). Same rules as the customer app
 * (add_order_controller.dart + repair_item_selection_model.dart).
 *
 * A repair service in the cart (state.cart.preferences) is a normal service row with
 * `repairItems`, one per garment the customer added:
 *   { localId, repairGarmentId, garmentName, options: [{ id, name, price }],
 *     instruction, quantity, imageUrls }
 * `imageUrls` are server paths (Public/repairImages/...) once the photos are uploaded;
 * photos not uploaded yet stay in memory (utilities/repairPhotos.js).
 *
 * API:
 *   GET  customer/repairCatalog/:serviceId  -> { serviceId, serviceName, garments: [{ repairGarmentId, name, options: [{ id, name, price }] }] }
 *   POST customer/uploadRepairImages (field "images", up to 5) -> { imageUrls }
 *   POST customer/createBooking: services[] line { serviceId, serviceInstruction?, items }
 *        plus repairItems[] { serviceId, repairGarmentId, repairOptionIds, instruction, imageUrls, quantity }
 */

export const MAX_REPAIR_PHOTOS = 5;

/**
 * Whether a service is the repair / alteration service (app: isRepairOrAlterationService:
 * its name without spaces, lower case, contains "repair" or "alteration", or is "repairing").
 */
export function isRepairService(name) {
  const key = String(name ?? "").replace(/ /g, "").toLowerCase();
  return key.includes("repair") || key.includes("alteration") || key === "repairing";
}

/** Catalog answer -> garments that have at least one option (numbers parsed). */
export function parseRepairCatalog(data) {
  const garments = Array.isArray(data?.garments) ? data.garments : [];
  return garments
    .map((g) => ({
      repairGarmentId: Number(g?.repairGarmentId) || 0,
      name: String(g?.name ?? "").trim(),
      options: (Array.isArray(g?.options) ? g.options : [])
        .map((o) => ({
          id: Number(o?.id) || 0,
          name: String(o?.name ?? "").trim(),
          price: Number.parseFloat(o?.price) || 0,
        }))
        .filter((o) => o.id > 0),
    }))
    .filter((g) => g.repairGarmentId > 0 && g.options.length > 0);
}

/** Pieces of one garment line (never below 1). */
export const pieceCount = (item) => Math.max(1, Math.floor(Number(item?.quantity) || 1));

/** Pieces of all garment lines: the service line's `items`. */
export const repairPieceTotal = (items) =>
  (Array.isArray(items) ? items : []).reduce((sum, item) => sum + pieceCount(item), 0);

/** "Button resew / replace, Seam repair" */
export const optionSummary = (item) =>
  (item?.options || [])
    .map((o) => String(o?.name ?? "").trim())
    .filter(Boolean)
    .join(", ");

/** "Shirt: Hemming, Seam repair × 2" (app summaryLabel). */
export function repairSummaryLabel(item) {
  const opts = optionSummary(item);
  const base = opts ? `${item?.garmentName}: ${opts}` : String(item?.garmentName ?? "");
  const n = pieceCount(item);
  return n > 1 ? `${base} × ${n}` : base;
}

/**
 * "Add this garment": the garment and options chosen in the picker.
 * @returns {string|null} what is missing (title + text, like the app), or null when ok
 */
export function validateGarmentDraft(garment, optionIds) {
  if (!garment) return "Select a garment: choose which garment needs repair or alteration.";
  const ids = new Set((optionIds || []).map(Number));
  if (!(garment.options || []).some((o) => ids.has(Number(o.id)))) {
    return "Select a repair option: pick at least one repair or alteration for this garment.";
  }
  return null;
}

/** New garment line from the picker (options in catalog order). */
export function makeRepairItem({ garment, optionIds, instruction = "", quantity = 1, localId }) {
  const ids = new Set((optionIds || []).map(Number));
  return {
    localId: localId || `${Date.now()}-${Math.round(Math.random() * 1e6)}`,
    repairGarmentId: Number(garment.repairGarmentId),
    garmentName: garment.name,
    options: (garment.options || [])
      .filter((o) => ids.has(Number(o.id)))
      .map((o) => ({ id: Number(o.id), name: o.name, price: Number(o.price) || 0 })),
    instruction: String(instruction ?? "").trim(),
    quantity: Math.max(1, Math.floor(Number(quantity) || 1)),
    imageUrls: [],
  };
}

/** "Save repair details" (app confirmRepairServiceSelection). @returns {string|null} */
export function validateRepairItems(items) {
  const list = Array.isArray(items) ? items : [];
  if (list.length === 0) return "Add at least one garment to repair or alter";
  const bad = list.find((item) => !(item?.options || []).length);
  if (bad) return `Choose a repair option for ${bad.garmentName}`;
  return null;
}

/** Chips on the service card ("Shirt × 2"); the summary lists the garments itself. */
export const repairCardChips = (items) =>
  (Array.isArray(items) ? items : []).map((item) => ({
    preferenceTypeName: "Garment",
    value: pieceCount(item) > 1 ? `${item.garmentName} × ${pieceCount(item)}` : item.garmentName,
  }));

/**
 * Cart row for a repair service, written with updatePreference. Like the app, no
 * preferences and no bags; the note goes in serviceInstruction; items = all pieces.
 */
export function repairServiceCartRow({ serviceName, items, note }) {
  const list = Array.isArray(items) ? items : [];
  return {
    serviceName,
    isRepair: true,
    repairItems: list,
    preferencesArray: [],
    preferencesDisplay: repairCardChips(list),
    additionalInstructions: String(note ?? "").trim(),
    selectedPreferences: {},
    itemsCount: repairPieceTotal(list),
  };
}

const hasRepairs = (row) => Array.isArray(row?.repairItems) && row.repairItems.length > 0;

/**
 * createBooking.repairItems (app _buildRepairItemsPayload / toBookingJson).
 * @param {Array} cart state.cart.preferences
 */
export function buildRepairItemsPayload(cart) {
  const out = [];
  for (const row of Array.isArray(cart) ? cart : []) {
    if (!hasRepairs(row)) continue;
    for (const item of row.repairItems) {
      const instruction = String(item?.instruction ?? "").trim();
      out.push({
        serviceId: Number(row.serviceId),
        repairGarmentId: Number(item.repairGarmentId),
        repairOptionIds: (item.options || []).map((o) => Number(o.id)),
        instruction: instruction || null,
        imageUrls: Array.isArray(item.imageUrls) ? item.imageUrls.slice(0, MAX_REPAIR_PHOTOS) : [],
        quantity: pieceCount(item),
      });
    }
  }
  return out;
}

/**
 * createBooking.services line of a repair service (app _buildBookingServicesPayload):
 * items = all pieces, never bags.
 */
export function repairServiceLine(row) {
  const note = String(row?.additionalInstructions ?? "").trim();
  return {
    serviceId: row.serviceId,
    ...(note ? { serviceInstruction: note } : {}),
    items: repairPieceTotal(row.repairItems),
  };
}

export { hasRepairs as isRepairCartRow };

/**
 * Lines whose photos still need uploading: [{ serviceId, localId }] for each line with
 * pending files (`pendingCount(localId)` > 0).
 */
export function linesWithPendingPhotos(cart, pendingCount) {
  const out = [];
  for (const row of Array.isArray(cart) ? cart : []) {
    if (!hasRepairs(row)) continue;
    for (const item of row.repairItems) {
      if (pendingCount(item.localId) > 0) out.push({ serviceId: row.serviceId, localId: item.localId });
    }
  }
  return out;
}

/** A garment line with uploaded paths added (keeps at most 5). */
export const withUploadedPhotos = (item, urls) => ({
  ...item,
  imageUrls: [...(item.imageUrls || []), ...(urls || [])].slice(0, MAX_REPAIR_PHOTOS),
});
