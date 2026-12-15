/*
 * On-hold review: pure logic, a copy of the customer app's
 * (cust app lib/modules/profile_module/data/…):
 *  - model/on_hold_booking_details_model.dart  → parseDetail / parseLine …
 *  - helpers/on_hold_risk_text.dart             → parseRiskText
 *  - helpers/on_hold_return_reasons.dart        → RETURN_REASONS
 *  - helpers/on_hold_bill_off.dart              → billOff
 *  - model/update_customer_response_request_model.dart → buildRequest
 *  - UI/on_hold_booking/widgets/*               → lineChoiceFor, linePicker, canContinue,
 *                                                 reviewPieceOf, resolvedPieceLabel, outcomeOf
 * No React and no fetch here, so it is tested with node:test (utilities/onHold.test.mjs).
 */

/* ---------- small readers (the app's _int / _double / _positive / _flag) ---------- */
const toInt = (v) => {
  if (typeof v === "number") return Number.isFinite(v) ? Math.trunc(v) : null;
  if (v == null) return null;
  const s = String(v).trim();
  if (!/^-?\d+$/.test(s)) return null;
  return parseInt(s, 10);
};
const toNum = (v) => {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const n = parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
};
const positive = (v) => {
  const n = toInt(v);
  return n != null && n > 0 ? n : null;
};
const flag = (v) => v === true || v === 1 || v === "true";
const isMap = (v) => v != null && typeof v === "object" && !Array.isArray(v);
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

/** `[1, 2]`, or the same as text (`"[1,2]"`); null when missing or empty. */
export function pieceList(v) {
  let raw = v;
  if (typeof raw === "string") {
    const t = raw.trim();
    if (!t.startsWith("[")) return null;
    raw = t
      .substring(1, t.endsWith("]") ? t.length - 1 : t.length)
      .split(",")
      .filter((x) => x.trim() !== "");
  }
  if (!Array.isArray(raw)) return null;
  const out = new Set();
  for (const x of raw) {
    const n = positive(typeof x === "string" ? x.trim() : x);
    if (n != null) out.add(n);
  }
  if (!out.size) return null;
  return [...out].sort((a, b) => a - b);
}

/* ---------- money ---------- */

/** The app's Currency.format: "£12.50", "CHF 12.50", "12.50" when unknown; "-£1.00". */
export function formatMoney(currency, amount) {
  const symbol = String(currency?.symbol ?? "").trim();
  const code = String(currency?.code ?? "").trim();
  const mark = symbol || code;
  const prefix = !mark ? "" : /\p{L}$/u.test(mark) ? `${mark} ` : mark;
  const n = toNum(amount);
  const digits = Math.abs(n).toFixed(2);
  const negative = n < 0 && Number(digits) !== 0;
  return `${negative ? "-" : ""}${prefix}${digits}`;
}

/* ---------- risk text and return reasons ---------- */

/** The shop app saves "Risk: <risk>. Note: <note>"; older items are all note. */
export function parseRiskText(description) {
  const text = String(description ?? "").trim();
  const m = /^\s*Risk:\s*([\s\S]+?)\.\s*Note:\s*([\s\S]*)$/.exec(text);
  if (!m) return { risk: null, note: text };
  const risk = m[1].trim();
  return { risk: risk || null, note: m[2].trim() };
}

export const OTHER_REASON = "other";

/** Codes match the server (utils/onHoldReturnReasons.js); "other" needs a note. */
export const RETURN_REASONS = Object.freeze([
  { code: "risk_too_high", label: "I don't want to risk damage" },
  { code: "valuable_or_sentimental", label: "It's valuable or sentimental" },
  { code: "clean_elsewhere", label: "I'll get it cleaned elsewhere" },
  { code: "not_needed_now", label: "I don't need it cleaned now" },
  { code: OTHER_REASON, label: "Other" },
]);

export function returnReasonLabel(code) {
  return RETURN_REASONS.find((r) => r.code === code)?.label ?? null;
}

/* ---------- model ---------- */

export function parseAddOn(json) {
  return {
    addOnServiceId: toInt(json?.addOnServiceId) ?? 0,
    name: json?.name != null ? String(json.name) : "",
    items: toInt(json?.items) ?? 0,
    price: toNum(json?.price),
    coversAllPieces: flag(json?.coversAllPieces),
    removable: flag(json?.removable),
    pieces: pieceList(json?.pieces),
    units: positive(json?.units),
  };
}
const addOnsOf = (v) => (Array.isArray(v) ? v.filter(isMap).map(parseAddOn) : []);

/** On one piece: "Stain Removal ×2", or the name. */
export function addOnPieceText(a) {
  const u = a.units ?? 1;
  const n = a.name || "Add-on";
  return u > 1 ? `${n} ×${u}` : n;
}
/** What it costs on one piece (price × units). */
export const addOnPieceAmount = (a) => a.price * (a.units ?? 1);

export function parseOption(json) {
  const rowId = toInt(json?.targetServiceRowId) ?? 0;
  const lineNum = toInt(json?.targetLineNum);
  const id = json?.optionId != null ? String(json.optionId) : "";
  return {
    optionId: id || `${rowId}:${lineNum ?? 0}`,
    targetServiceRowId: rowId,
    targetLineNum: lineNum,
    items: toInt(json?.items) ?? 0,
    unitPrice: toNum(json?.unitPrice),
    label: json?.label != null ? String(json.label) : "",
    addOns: addOnsOf(json?.addOns),
    repairItems: Array.isArray(json?.repairItems)
      ? json.repairItems.filter(isMap).map((r) => ({
          id: toInt(r.id) ?? 0,
          garmentName: r.garmentName != null ? String(r.garmentName) : "",
        }))
      : [],
    canHold: json?.canHold == null ? true : flag(json.canHold),
    piecesKnown: flag(json?.piecesKnown),
    itemPieceFrom: positive(json?.itemPieceFrom),
    itemPieceCount: positive(json?.itemPieceCount),
  };
}

export function parseHeldPiece(json) {
  if (!isMap(json)) return null;
  return {
    itemPieceNo: positive(json.itemPieceNo),
    itemPieceCount: positive(json.itemPieceCount),
    addOns: addOnsOf(json.addOns),
    amount: json.amount == null ? null : toNum(json.amount),
  };
}

/** "Piece 3 of 4"; null when not known or the item has one piece on the order. */
export function heldPieceLabel(held) {
  const no = held?.itemPieceNo;
  const of = held?.itemPieceCount;
  if (no == null || of == null || of < 2) return null;
  return `Piece ${no} of ${of}`;
}

/** "Stain Removal ×2, Re-Proof"; empty when the piece has no add-ons. */
export function heldPieceAddOnsText(held) {
  return (held?.addOns || [])
    .filter((a) => a.name)
    .map(addOnPieceText)
    .join(", ");
}

/** null for anything that is not a `line` object (older backends). */
export function parseLine(json) {
  if (!isMap(json)) return null;
  const options = Array.isArray(json.lineOptions)
    ? json.lineOptions.filter(isMap).map(parseOption).filter((o) => o.targetServiceRowId > 0)
    : [];
  const target = isMap(json.target) ? parseOption(json.target) : null;
  return {
    lineStatus: json.lineStatus != null ? String(json.lineStatus) : "",
    hasChoice: flag(json.hasChoice) && options.length > 1,
    target: (target?.targetServiceRowId ?? 0) > 0 ? target : null,
    lineOptions: options,
    targetPieceNo: positive(json.targetPieceNo),
    pieceCount: positive(json.pieceCount),
    pieceKnown: flag(json.pieceKnown) && positive(json.targetPieceNo) != null,
    pieceAddOns: addOnsOf(json.pieceAddOns),
    otherPiecesAddOns: addOnsOf(json.otherPiecesAddOns),
    amountOff: json.amountOff == null ? null : toNum(json.amountOff),
    heldPiece: parseHeldPiece(json.heldPiece),
  };
}

/** "Piece 3 of 4" (among all pieces of the item), else within its line; else null. */
export function linePieceLabel(line) {
  if (!line) return null;
  const held = heldPieceLabel(line.heldPiece);
  if (held != null) return held;
  if (line.pieceKnown && line.targetPieceNo != null && (line.pieceCount ?? 0) > 1) {
    const from = line.target?.itemPieceFrom;
    const count = line.target?.itemPieceCount;
    if (from != null && count != null && line.targetPieceNo <= line.pieceCount) {
      return `Piece ${from + line.targetPieceNo - 1} of ${count}`;
    }
    return `Piece ${line.targetPieceNo} of ${line.pieceCount}`;
  }
  return null;
}

/** One item of GET customer/getOnHoldBookings/:id. */
export function parseDetail(json) {
  const n = toInt(json?.noOfItems);
  const svc = isMap(json?.service) ? json.service : {};
  const sub = isMap(json?.subCategory) ? json.subCategory : {};
  return {
    id: toInt(json?.id) ?? 0,
    onHoldImg: json?.onHoldImg != null ? String(json.onHoldImg) : "",
    description: json?.description != null ? String(json.description) : "",
    customerResponse: json?.customerResponse === true || json?.customerResponse === 1,
    noOfItems: (n ?? 0) > 0 ? n : 1,
    service: { id: toInt(svc.id) ?? 0, name: svc.name != null ? String(svc.name) : "" },
    subCategory: {
      id: toInt(sub.id) ?? 0,
      name: sub.name != null ? String(sub.name) : "",
      price: toNum(sub.price),
    },
    answered: json?.responseConformation === true || json?.responseConformation === 1,
    removedByShop: json?.deleted === true || json?.deleted === 1,
    customerNote: json?.customerNote != null ? String(json.customerNote) : "",
    line: parseLine(json?.line),
    targetPieceNo: positive(json?.targetPieceNo),
  };
}

/** One order of GET customer/getOnHoldBookingsForCustomer?include=resolved. */
export function parseBooking(json) {
  return {
    ...json,
    id: toInt(json?.id) ?? 0,
    orderAmount: toNum(json?.orderAmount),
    resolved: json?.resolved === true,
    itemsSummary: json?.itemsSummary != null ? String(json.itemsSummary) : "",
    confirmations: Array.isArray(json?.OnHoldConfirmations) ? json.OnHoldConfirmations : [],
    currency: isMap(json?.currency) ? json.currency : {},
  };
}

/** "Dry Clean · Trousers: Colour may run (+2 more)" from the backend, else the first item's issue. */
export function bookingReason(b) {
  if (b.itemsSummary) return b.itemsSummary;
  if (b.confirmations.length) return String(b.confirmations[0]?.description ?? "");
  return "Order on hold";
}

/* ---------- pieces ---------- */

/**
 * Review sheet: "Piece k of n" when the shop put several pieces of the same item
 * (same line and note) on hold, one photo each. id → [k, n].
 */
export function reviewPieceOf(details) {
  const groups = new Map();
  for (const d of details) {
    const key = `${d.service.id}:${d.subCategory.id}:${d.line?.target?.optionId ?? ""}:${d.description}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(d.id);
  }
  const out = new Map();
  for (const ids of groups.values()) {
    if (ids.length < 2) continue;
    ids.forEach((id, i) => out.set(id, [i + 1, ids.length]));
  }
  return out;
}

/** Review sheet card: the line's piece label, else the grouping one; with " (see photo)". */
export function reviewPieceText(d, pieceOf) {
  const label = linePieceLabel(d.line);
  if (label != null) return `${label} (see photo)`;
  const p = pieceOf.get(d.id);
  return p ? `Piece ${p[0]} of ${p[1]} (see photo)` : null;
}

/** Resolved sheet: the line piece the shop picked, else the number among the same item's holds. */
export function resolvedPieceLabel(d, details) {
  const label = linePieceLabel(d.line);
  if (label != null) return label;
  const key = (x) =>
    `${x.service.id}:${x.subCategory.id}:${x.line?.target?.targetServiceRowId ?? ""}:${x.line?.target?.targetLineNum ?? ""}:${parseRiskText(x.description).risk ?? ""}`;
  const same = details.filter((x) => key(x) === key(d));
  if (same.length < 2) return null;
  return `Piece ${same.indexOf(d) + 1} of ${same.length}`;
}

/* ---------- lines, add-ons and what comes off the bill ---------- */

/** The line going back: the picked one (item on several lines), else the shop's line. */
export function selectedLine(detail, optionId) {
  const line = detail.line;
  if (!line) return null;
  if (line.hasChoice && optionId != null) {
    const o = line.lineOptions.find((x) => x.optionId === optionId);
    if (o) return o;
  }
  return line.target;
}

/**
 * What comes off the bill when the item goes back uncleaned: rows, total, whether the
 * piece is known, and add-ons that stay (other pieces). The app's OnHoldBillOff.of.
 */
export function billOff(detail, { option = null, ticked = new Set() } = {}) {
  const tickedSet = ticked instanceof Set ? ticked : new Set(ticked || []);
  const line = detail.line;
  const pieces = detail.noOfItems < 1 ? 1 : detail.noOfItems;
  const itemName = detail.subCategory.name || detail.service.name || "Item";

  const held = line?.heldPiece;
  if (held) {
    const unit = (line?.target?.unitPrice ?? 0) > 0 ? line.target.unitPrice : detail.subCategory.price;
    const rows = [
      { label: `${itemName} (1 piece)`, amount: unit },
      ...held.addOns.map((a) => ({ label: addOnPieceText(a), amount: addOnPieceAmount(a) })),
    ];
    const sum = rows.reduce((s, r) => s + r.amount, 0);
    return {
      rows,
      total: round2(held.amount ?? sum),
      pieceKnown: true,
      staying: line.otherPiecesAddOns,
    };
  }
  const onTarget = option == null || line?.target == null || option.optionId === line.target.optionId;
  const pieceKnown = Boolean(line && line.pieceKnown && onTarget);

  const unit = (option?.unitPrice ?? 0) > 0 ? option.unitPrice : detail.subCategory.price;
  const rows = [
    { label: pieces === 1 ? `${itemName} (1 piece)` : `${itemName} (${pieces} pieces)`, amount: unit * pieces },
  ];
  const addOns = [];
  if (pieceKnown) {
    addOns.push(...(line.pieceAddOns.length ? line.pieceAddOns : (option ?? line.target)?.addOns ?? []));
  } else {
    for (const a of option?.addOns ?? []) {
      if (a.coversAllPieces || (a.removable && tickedSet.has(a.addOnServiceId))) addOns.push(a);
    }
  }
  const n = pieceKnown ? 1 : pieces;
  const lineItems = (option ?? line?.target)?.items ?? 0;
  for (const a of addOns) {
    // The whole line going takes every unit; a ticked partial add-on up to its count;
    // else one per piece (server: addOnUnitsOff).
    let units;
    if (pieceKnown || a.coversAllPieces) {
      units = lineItems > 0 && n >= lineItems && a.items > n ? a.items : n;
    } else {
      units = a.items < n ? a.items : n;
    }
    const name = a.name || "Add-on";
    rows.push({ label: units > 1 ? `${name} ×${units}` : name, amount: a.price * units });
  }
  const sum = rows.reduce((s, r) => s + r.amount, 0);
  const total = pieceKnown && line.amountOff != null ? line.amountOff : sum;
  return {
    rows,
    total: round2(total),
    pieceKnown,
    staying: pieceKnown ? line.otherPiecesAddOns : [],
  };
}

/**
 * What the "don't clean" part of a card shows above the bill box: "Which one should we
 * send back?" (hasChoice) with its lines, partial add-ons to tick, and add-ons that come
 * off by themselves. show=false: nothing.
 */
export function linePicker(detail, optionId, ticked = new Set()) {
  const none = { show: false, hasChoice: false, options: [], removable: [], automatic: [], selectedId: null };
  const line = detail.line;
  const selected = selectedLine(detail, optionId);
  if (!line || (selected == null && !line.hasChoice)) return none;
  if (line.heldPiece) return none;
  const pieceKnown = billOff(detail, { option: selected, ticked }).pieceKnown;
  const removable = pieceKnown ? [] : (selected?.addOns ?? []).filter((a) => a.removable);
  const automatic = pieceKnown ? [] : (selected?.addOns ?? []).filter((a) => a.coversAllPieces && a.name);
  if (!line.hasChoice && !removable.length && !automatic.length) return none;
  return {
    show: true,
    hasChoice: line.hasChoice,
    options: line.hasChoice ? line.lineOptions : [],
    removable,
    automatic,
    selectedId: selected?.optionId ?? null,
  };
}

/** "Also remove Re-Proof (−£4.00 off your bill)"; no price when it is 0. */
export function alsoRemoveText(a, pieces, currency) {
  const off = a.price * (pieces < 1 ? 1 : pieces);
  return off > 0 ? `Also remove ${a.name} (−${formatMoney(currency, off)} off your bill)` : `Also remove ${a.name}`;
}

/** A line tile's "Add-ons: …" text. */
export const optionAddOnsText = (o) =>
  o.addOns
    .filter((a) => a.name)
    .map((a) => (a.items > 0 ? `${a.name} ×${a.items}` : a.name))
    .join(", ");
/** A line tile's "Repair: …" text. */
export const optionRepairsText = (o) =>
  o.repairItems
    .map((r) => r.garmentName)
    .filter(Boolean)
    .join(", ");

/**
 * The line sent with a "don't clean" answer; null = nothing new to send (one line and
 * nothing ticked: the shop's line stays as it is).
 */
export function lineChoiceFor(detail, optionId, ticked = new Set()) {
  const option = selectedLine(detail, optionId);
  if (!option) return null;
  const removable = new Set(option.addOns.filter((a) => a.removable).map((a) => a.addOnServiceId));
  const remove = [...(ticked instanceof Set ? ticked : new Set(ticked || []))].filter((id) => removable.has(id));
  if (detail.line?.hasChoice !== true && !remove.length) return null;
  return {
    targetServiceRowId: option.targetServiceRowId,
    targetLineNum: option.targetLineNum,
    targetRepairItemId: option.repairItems.length === 1 ? option.repairItems[0].id : null,
    removeAddOnIds: remove,
  };
}

/* ---------- answers, confirmation, request ---------- */

/** Initial answers: every item "clean it" (avoids accidental removals); the shop's line picked. */
export function initialReview(details) {
  const choice = {};
  const lineOption = {};
  for (const d of details) {
    choice[d.id] = 1;
    if (d.line?.target) lineOption[d.id] = d.line.target.optionId;
  }
  return { choice, lineOption, reason: {}, note: {}, removeAddOns: {} };
}

/** Every item answered; every "don't clean" has a reason, and "Other" a note. */
export function canContinue(details, { choice = {}, reason = {}, note = {} } = {}) {
  for (const d of details) {
    const c = choice[d.id];
    if (c !== 0 && c !== 1) return false;
    if (c !== 0) continue;
    const r = reason[d.id];
    if (!r) return false;
    if (r === OTHER_REASON && !String(note[d.id] ?? "").trim()) return false;
  }
  return true;
}

/** "Clean: 2 items  ·  Return uncleaned: 1 item" */
export function confirmSummary(details, choice) {
  const clean = details.filter((d) => choice[d.id] === 1).length;
  const back = details.length - clean;
  return [
    clean > 0 ? `Clean: ${clean} item${clean === 1 ? "" : "s"}` : null,
    back > 0 ? `Return uncleaned: ${back} item${back === 1 ? "" : "s"}` : null,
  ]
    .filter(Boolean)
    .join("  ·  ");
}

/** One response, exactly as the app's CustomerResponseItem.toJson. */
export function responseItemJson({ onHoldId, customerResponse, note, returnReason, line }) {
  const out = { onHoldId, customerResponse };
  if (note != null && String(note).trim()) out.note = String(note).trim();
  if (!customerResponse && returnReason != null) out.returnReason = returnReason;
  if (!customerResponse && line != null) {
    out.targetServiceRowId = line.targetServiceRowId;
    out.targetLineNum = line.targetLineNum ?? null;
    if (line.targetRepairItemId != null) out.targetRepairItemId = line.targetRepairItemId;
    out.removeAddOnIds = line.removeAddOnIds || [];
  }
  return out;
}

/**
 * PATCH customer/updateCustomerResponseForOnHoldBooking body, as the app's
 * UpdateCustomerResponseRequest.toJson: { bookingId, responses, timeZone? }.
 * The optional comment goes with every answer, after an item's own note (" — ").
 */
export function buildRequest({ bookingId, details, review, comment = "", timeZone }) {
  const { choice = {}, reason = {}, note = {}, lineOption = {}, removeAddOns = {} } = review || {};
  const shared = String(comment ?? "").trim();
  const responses = details.map((d) => {
    const keep = choice[d.id] === 1;
    const own = keep ? "" : String(note[d.id] ?? "").trim();
    const itemNote = [own, shared].filter(Boolean).join(" — ");
    return responseItemJson({
      onHoldId: d.id,
      customerResponse: keep,
      note: itemNote || null,
      returnReason: keep ? null : reason[d.id] ?? null,
      line: keep ? null : lineChoiceFor(d, lineOption[d.id], removeAddOns[d.id]),
    });
  });
  const body = { bookingId: toInt(bookingId) ?? 0, responses };
  if (timeZone) body.timeZone = timeZone;
  return body;
}

/* ---------- resolved ---------- */

/** What was decided for one item (resolved sheet). tone: ok | back | shop */
export function outcomeOf(d) {
  if (d.answered && d.customerResponse) return { label: "Clean it · you accepted the risk", tone: "ok" };
  if (d.answered) return { label: "Returned uncleaned · off your bill", tone: "back" };
  if (d.removedByShop) return { label: "Taken off your order by the shop", tone: "shop" };
  return { label: "Handled by the shop", tone: "shop" };
}
