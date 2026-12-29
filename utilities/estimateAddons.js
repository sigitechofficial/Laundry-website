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

/*
 * Lines: pieces of one item that share the same add-ons, as in the customer app's
 * "Add-ons & Lines". A line is { id, qty, addOns: [{ id, name, price, qty, pieces }] };
 * `pieces` says which pieces (1-based) of a line of several have the add-on, null on a
 * line of one.
 */

let made = 0;
export const newLine = (qty = 0, addOns = []) => ({ id: `l${++made}`, qty, addOns });

export const allPieces = (count) => Array.from({ length: count }, (_, i) => i + 1);

/** Tap on a piece: on, or off. */
export const togglePiece = (pieces, piece) =>
  pieces.includes(piece) ? pieces.filter((p) => p !== piece) : [...pieces, piece].sort((a, b) => a - b);

/** Tap on All: every piece, or none when every piece had it. */
export const toggleAll = (pieces, count) => (pieces.length === count ? [] : allPieces(count));

/** An add-on just ticked goes on every piece of the line. */
export const pickAddOn = (addOn, qty) => ({
  id: addOn.id,
  name: addOn.name,
  price: addOn.price,
  qty: Math.max(1, qty),
  pieces: qty > 1 ? allPieces(qty) : null,
});

/**
 * The line with `qty` pieces: add-ons leave the pieces that are gone, and go when none is left.
 * `keepEmpty`: in the open popup an add-on with no piece picked yet stays.
 */
export function resizeLine(line, qty, keepEmpty = false) {
  const addOns = line.addOns.flatMap((a) => {
    if (qty <= 0) return [];
    if (!a.pieces) {
      // It was on the only piece; more of the same on one piece stays with that piece.
      return qty > 1 ? [{ ...a, qty: 1, pieces: [1] }] : [a];
    }
    if (!a.pieces.length) return keepEmpty && qty > 1 ? [a] : [];
    const pieces = a.pieces.filter((p) => p <= qty);
    if (!pieces.length) return [];
    return [{ ...a, qty: pieces.length, pieces: qty > 1 ? pieces : null }];
  });
  return { ...line, qty: Math.max(0, qty), addOns };
}

/** With add-ons on every line there is one more without, possibly empty, to add further pieces to. */
const withPlain = (lines) => (lines.every((l) => l.addOns.length) ? [...lines, newLine()] : lines);

export const itemQty = (lines) => lines.reduce((n, l) => n + l.qty, 0);
const kept = (lines) => (itemQty(lines) > 0 ? lines : []);

/** + on the item: one more piece without add-ons. */
export function addPiece(lines) {
  if (!lines.length) return [newLine(1)];
  const at = lines.findLastIndex((l) => !l.addOns.length);
  const i = at === -1 ? 0 : at;
  return lines.map((l, n) => (n === i ? resizeLine(l, l.qty + 1) : l));
}

/** The stepper of one line. A line at 0 goes when it had add-ons; no pieces at all: the item goes. */
export function setLineQty(lines, id, qty) {
  const next = lines
    .map((l) => (l.id === id ? { ...resizeLine(l, qty), had: l.addOns.length > 0 } : l))
    .filter((l) => !(l.id === id && l.qty === 0 && l.had && lines.length > 1))
    .map(({ had, ...l }) => l);
  return kept(withPlain(next));
}

/** What the popup saves: add-ons on no piece go, lines without add-ons become one. */
export function saveLines(draft) {
  let lines = draft.map((l) => ({ ...l, addOns: l.addOns.filter((a) => !a.pieces || a.pieces.length) }));
  // Add-ons picked before any piece: one piece.
  lines = lines.map((l) => (l.addOns.length && l.qty === 0 ? { ...l, qty: 1 } : l));
  const plain = lines.filter((l) => !l.addOns.length);
  if (plain.length > 1) {
    lines = lines.filter((l) => l.addOns.length || l === plain[0]).map((l) => (l === plain[0] ? { ...l, qty: itemQty(plain) } : l));
  }
  return kept(withPlain(lines));
}

/** Items and their add-ons. */
export const lineTotal = (line, price) => line.qty * price + line.addOns.reduce((sum, a) => sum + a.qty * a.price, 0);
export const itemTotal = (item) => item.lines.reduce((sum, l) => sum + lineTotal(l, item.price), 0);
