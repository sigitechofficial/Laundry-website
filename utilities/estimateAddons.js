/*
 * Add-ons in the price estimate (components/pricing/PriceDetailView.jsx), from
 * GET customer/addOnServices. Which add-ons an item offers follows the customer and
 * shop apps. The estimate is only a guide: nothing here is sent with a booking.
 * Tested in estimateAddons.test.mjs.
 */

/** Add-ons that can be offered: they need a category and at least one item. */
export function parseAddOns(data) {
  return (Array.isArray(data?.addOns) ? data.addOns : [])
    .filter((a) => a?.category && Array.isArray(a.subCategoryIds) && a.subCategoryIds.length)
    .map((a) => ({
      id: Number(a.id),
      name: String(a.name ?? "").trim(),
      price: Number(a.price) || 0,
      itemIds: a.subCategoryIds.map(Number),
    }));
}

/**
 * Add-ons offered on an item. An item without its own borrows those of the other items
 * of its service (`serviceItemIds`); an item with its own never borrows.
 */
export function addOnsForItem(addOns, itemId, serviceItemIds = []) {
  const own = addOns.filter((a) => a.itemIds.includes(Number(itemId)));
  if (own.length) return own;
  const ids = new Set(serviceItemIds.map(Number));
  return ids.has(Number(itemId)) ? addOns.filter((a) => a.itemIds.some((id) => ids.has(id))) : [];
}

/** Sets how many pieces (0..qty) of a line have the add-on; 0 takes it off. */
export function setAddOn(picks, addOn, pieces, qty) {
  const n = Math.max(0, Math.min(qty, pieces));
  const next = { ...picks };
  if (n === 0) delete next[addOn.id];
  else next[addOn.id] = { name: addOn.name, price: addOn.price, qty: n };
  return next;
}

/** After the line went to `qty` pieces: no add-on stays on more pieces than there are. */
export function trimAddOns(picks, qty) {
  return Object.fromEntries(
    Object.entries(picks || {})
      .map(([id, a]) => [id, { ...a, qty: Math.min(a.qty, qty) }])
      .filter(([, a]) => a.qty > 0)
  );
}

/** Items and their add-ons. */
export function lineTotal(line) {
  return line.qty * line.price + Object.values(line.addOns || {}).reduce((sum, a) => sum + a.qty * a.price, 0);
}
