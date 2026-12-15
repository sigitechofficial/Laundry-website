// node --test utilities/onHold.test.mjs
// Ported from the customer app's tests: on_hold_bill_off_test, on_hold_held_piece_test,
// on_hold_line_choice_test, on_hold_multi_select_test, on_hold_resolved_test,
// on_hold_risk_text_test.
import test from "node:test";
import assert from "node:assert/strict";
import {
  alsoRemoveText,
  billOff,
  buildRequest,
  canContinue,
  confirmSummary,
  formatMoney,
  initialReview,
  lineChoiceFor,
  linePicker,
  linePieceLabel,
  heldPieceAddOnsText,
  outcomeOf,
  parseBooking,
  parseDetail,
  parseRiskText,
  responseItemJson,
  resolvedPieceLabel,
  returnReasonLabel,
  reviewPieceOf,
  reviewPieceText,
  RETURN_REASONS,
} from "./onHold.js";

const GBP = { code: "GBP", symbol: "£" };

/* ---------- risk text ---------- */
test("risk text: splits risk and note from the shop app", () => {
  const t = parseRiskText("Risk: Beads, sequins or embellishments may come loose. Note: 3 beads loose. Left sleeve.");
  assert.equal(t.risk, "Beads, sequins or embellishments may come loose");
  assert.equal(t.note, "3 beads loose. Left sleeve.");
});
test("risk text: plain text is all note; empty", () => {
  assert.deepEqual(parseRiskText("Stain on collar"), { risk: null, note: "Stain on collar" });
  assert.deepEqual(parseRiskText("  "), { risk: null, note: "" });
  assert.deepEqual(parseRiskText(null), { risk: null, note: "" });
});

/* ---------- reasons, money ---------- */
test("return reasons match the server codes", () => {
  assert.deepEqual(
    RETURN_REASONS.map((r) => r.code),
    ["risk_too_high", "valuable_or_sentimental", "clean_elsewhere", "not_needed_now", "other"]
  );
  assert.equal(returnReasonLabel("clean_elsewhere"), "I'll get it cleaned elsewhere");
  assert.equal(returnReasonLabel("nope"), null);
});
test("money like the app's Currency.format", () => {
  assert.equal(formatMoney(GBP, 7.5), "£7.50");
  assert.equal(formatMoney({ code: "CHF", symbol: "CHF" }, 3), "CHF 3.00");
  assert.equal(formatMoney({}, 3), "3.00");
  assert.equal(formatMoney(GBP, -1), "-£1.00");
});

/* ---------- bill off (on_hold_bill_off_test) ---------- */
const addOn = (id, name, price, items, { pieces, all = false, removable = false } = {}) => ({
  addOnServiceId: id,
  name,
  price,
  items,
  ...(pieces ? { pieces } : {}),
  coversAllPieces: all,
  removable,
});
const option = (addOns, { id = "10:1", items = 2 } = {}) => ({
  optionId: id,
  targetServiceRowId: 10,
  targetLineNum: 1,
  items,
  unitPrice: 8,
  addOns,
});
const hold = ({ line, pieces = 1 } = {}) =>
  parseDetail({
    id: 1,
    noOfItems: pieces,
    service: { id: 1, name: "Dry Clean" },
    subCategory: { id: 2, name: "Wool Trousers", price: 7 },
    ...(line ? { line } : {}),
  });

test("bill off: no line, item only, catalog price", () => {
  const off = billOff(hold({ pieces: 2 }));
  assert.equal(off.rows.length, 1);
  assert.equal(off.rows[0].label, "Wool Trousers (2 pieces)");
  assert.equal(off.total, 14);
  assert.equal(off.pieceKnown, false);
});

test("bill off: covering add-ons come off, partial only when ticked", () => {
  const target = option([addOn(5, "Crease", 1.5, 2, { all: true }), addOn(6, "Re-Proof", 4, 1, { removable: true })]);
  const d = hold({ line: { target, lineOptions: [target] } });
  const o = d.line.target;
  assert.equal(billOff(d, { option: o }).total, 9.5);
  const ticked = billOff(d, { option: o, ticked: new Set([6]) });
  assert.deepEqual(ticked.rows.map((r) => r.label), ["Wool Trousers (1 piece)", "Crease", "Re-Proof"]);
  assert.equal(ticked.total, 13.5);
});

test("bill off: piece known, add-ons on the piece, server total, others stay", () => {
  const target = option([
    addOn(7, "Re-Clean", 4, 1, { pieces: [1], all: true }),
    addOn(8, "Stain Removal", 2.5, 2, { pieces: [1, 2], all: true }),
  ]);
  const d = hold({
    line: {
      target,
      lineOptions: [target],
      targetPieceNo: 1,
      pieceCount: 2,
      pieceKnown: true,
      pieceAddOns: target.addOns,
      otherPiecesAddOns: [addOn(8, "Stain Removal", 2.5, 2, { pieces: [1, 2] })],
      amountOff: 14.5,
    },
  });
  const off = billOff(d, { option: d.line.target, ticked: new Set([7]) });
  assert.equal(off.pieceKnown, true);
  assert.deepEqual(off.rows.map((r) => r.amount), [8, 4, 2.5]);
  assert.equal(off.total, 14.5);
  assert.equal(off.staying[0].name, "Stain Removal");
});

test("bill off: piece known but another line picked, piece no longer applies", () => {
  const target = option([addOn(7, "Re-Clean", 4, 1, { pieces: [1], all: true })]);
  const other = option([], { id: "11:0" });
  const d = hold({
    line: {
      target,
      lineOptions: [target, { ...other, targetServiceRowId: 11 }],
      hasChoice: true,
      targetPieceNo: 1,
      pieceCount: 2,
      pieceKnown: true,
      pieceAddOns: target.addOns,
      amountOff: 12,
    },
  });
  const off = billOff(d, { option: d.line.lineOptions[1] });
  assert.equal(off.pieceKnown, false);
  assert.equal(off.total, 8);
});

/* ---------- held piece (on_hold_held_piece_test) ---------- */
const lineOption = (id, label) => ({
  optionId: id,
  targetServiceRowId: 10,
  targetLineNum: Number(id.split(":").pop()),
  items: 1,
  unitPrice: 9,
  label,
  addOns: [],
});
const heldHold = (heldPiece, { hasChoice = false } = {}) =>
  parseDetail({
    id: 7,
    noOfItems: 1,
    service: { id: 1, name: "Dry Clean" },
    subCategory: { id: 2, name: "Wool Trousers", price: 9 },
    line: {
      lineStatus: "ok",
      hasChoice,
      target: lineOption("10:1", "Wool Trousers ×1 · Stain Removal ×2, Re-Proof"),
      lineOptions: [
        lineOption("10:1", "Wool Trousers ×1 · Stain Removal ×2, Re-Proof"),
        lineOption("10:2", "Wool Trousers ×1 · Crease"),
        lineOption("10:3", "Wool Trousers ×2"),
      ],
      amountOff: 19,
      ...(heldPiece ? { heldPiece } : {}),
    },
  });
const held = {
  linePieceNo: 1,
  lineItems: 1,
  itemPieceNo: 1,
  itemPieceCount: 4,
  addOns: [
    { addOnServiceId: 1, name: "Stain Removal", price: 3, units: 2 },
    { addOnServiceId: 2, name: "Re-Proof", price: 4, units: 1 },
  ],
  amount: 19,
};

test("held piece: label and only its add-ons with units", () => {
  const d = heldHold(held);
  assert.equal(d.line.hasChoice, false);
  assert.equal(linePieceLabel(d.line), "Piece 1 of 4");
  assert.equal(heldPieceAddOnsText(d.line.heldPiece), "Stain Removal ×2, Re-Proof");
});
test("held piece: comes off your bill, server total; picker hidden; nothing sent", () => {
  const d = heldHold(held);
  const off = billOff(d, { option: d.line.target });
  assert.equal(off.pieceKnown, true);
  assert.deepEqual(off.rows.map((r) => r.label), ["Wool Trousers (1 piece)", "Stain Removal ×2", "Re-Proof"]);
  assert.deepEqual(off.rows.map((r) => r.amount), [9, 6, 4]);
  assert.equal(off.total, 19);
  assert.equal(linePicker(d, d.line.target.optionId).show, false);
  assert.equal(lineChoiceFor(d, d.line.target.optionId), null);
});
test("held piece: without add-ons; single piece has no label", () => {
  const d = heldHold({ itemPieceNo: 4, itemPieceCount: 4, addOns: [], amount: 9 });
  assert.equal(linePieceLabel(d.line), "Piece 4 of 4");
  assert.equal(heldPieceAddOnsText(d.line.heldPiece), "");
  const off = billOff(d, { option: d.line.target });
  assert.equal(off.rows.length, 1);
  assert.equal(off.total, 9);
  assert.equal(linePieceLabel(heldHold({ itemPieceNo: 1, itemPieceCount: 1, addOns: [], amount: 9 }).line), null);
});
test("held piece: older backend (no heldPiece) unchanged", () => {
  const d = heldHold(null, { hasChoice: true });
  assert.equal(d.line.heldPiece, null);
  assert.equal(d.line.hasChoice, true);
  assert.equal(linePieceLabel(d.line), null);
});
test("line changed after the hold: piece still numbered like the tags", () => {
  const d = parseDetail({
    id: 8,
    noOfItems: 1,
    service: { id: 1, name: "Dry Clean" },
    subCategory: { id: 2, name: "Wool Trousers", price: 9 },
    line: {
      lineStatus: "changed",
      hasChoice: true,
      target: { optionId: "10:2", targetServiceRowId: 10, targetLineNum: 2, items: 3, unitPrice: 9, label: "Wool Trousers ×3", addOns: [], itemPieceFrom: 2, itemPieceCount: 6 },
      lineOptions: [lineOption("10:1", "Wool Trousers ×1"), lineOption("10:2", "Wool Trousers ×3")],
      targetPieceNo: 1,
      pieceCount: 3,
      pieceKnown: true,
      heldPiece: null,
    },
  });
  assert.equal(d.line.heldPiece, null);
  assert.equal(linePieceLabel(d.line), "Piece 2 of 6");
});

/* ---------- line choice (on_hold_line_choice_test) ---------- */
const lineA = () => ({
  optionId: "988:1",
  targetServiceRowId: 988,
  targetLineNum: 1,
  items: 2,
  unitPrice: 7.5,
  label: "Wool Trousers ×2 · Re-Proof ×1, Crease",
  addOns: [
    { addOnServiceId: 5, name: "Re-Proof", items: 1, price: 4, coversAllPieces: false, removable: true },
    { addOnServiceId: 6, name: "Crease", items: 2, price: "1.5", coversAllPieces: true, removable: false },
  ],
  repairItems: [],
  canHold: true,
});
const lineB = () => ({
  optionId: "989:null",
  targetServiceRowId: "989",
  targetLineNum: null,
  items: 1,
  unitPrice: 7.5,
  label: "Wool Trousers ×1 · Trouser / Pants: Medium Repair",
  addOns: [],
  repairItems: [{ id: 77, garmentName: "Trouser / Pants", quantity: 1, options: ["Medium Repair"] }],
  canHold: true,
});
const lineC = () => ({ optionId: "990:1", targetServiceRowId: 990, targetLineNum: 1, items: 0, label: "Wool Trousers ×0 · Old line", canHold: false });
const holdJson = (line) => ({
  id: 41,
  onHoldImg: "",
  description: "Risk: Colour may run. Note: check",
  noOfItems: 1,
  service: { id: 2, name: "Dry Clean" },
  subCategory: { id: 9, name: "Wool Trousers", price: 7.5 },
  ...(line !== undefined ? { line } : {}),
});
const twoLines = () => ({
  lineStatus: "ok",
  needsLineChoice: false,
  hasChoice: true,
  target: lineA(),
  targetChosenBy: "shop",
  targetRepairItemId: null,
  removeAddOnIds: [],
  lineOptions: [lineA(), lineB(), lineC()],
});
const pieceLine = () => {
  const target = {
    optionId: "988:1",
    targetServiceRowId: 988,
    targetLineNum: 1,
    items: 2,
    unitPrice: 7.5,
    label: "Wool Trousers ×2 · Re-Clean ×1, Stain Removal",
    piecesKnown: true,
    addOns: [
      { addOnServiceId: 7, name: "Re-Clean", items: 1, price: 4, pieces: [1], coversAllPieces: true, removable: false },
      { addOnServiceId: 8, name: "Stain Removal", items: 2, price: 2.5, pieces: "[1,2]", coversAllPieces: true, removable: false },
    ],
    repairItems: [],
    canHold: true,
  };
  return {
    lineStatus: "ok",
    hasChoice: false,
    target,
    lineOptions: [target],
    targetPieceNo: 1,
    pieceCount: 2,
    pieceKnown: true,
    pieceAddOns: [
      { addOnServiceId: 7, name: "Re-Clean", price: 4, items: 1, pieces: [1] },
      { addOnServiceId: 8, name: "Stain Removal", price: 2.5, items: 2, pieces: [1, 2] },
    ],
    otherPiecesAddOns: [{ addOnServiceId: 8, name: "Stain Removal", price: 2.5, pieces: [1, 2] }],
    amountOff: 14,
  };
};

test("model: parses line, target and options", () => {
  const line = parseDetail(holdJson(twoLines())).line;
  assert.equal(line.hasChoice, true);
  assert.equal(line.target.optionId, "988:1");
  assert.equal(line.target.items, 2);
  assert.equal(line.lineOptions.length, 3);
  assert.equal(line.target.addOns[0].removable, true);
  assert.equal(line.target.addOns[0].price, 4);
  assert.equal(line.target.addOns[1].coversAllPieces, true);
  assert.equal(line.target.addOns[1].price, 1.5);
  const b = line.lineOptions[1];
  assert.equal(b.targetServiceRowId, 989);
  assert.equal(b.targetLineNum, null);
  assert.equal(b.repairItems[0].id, 77);
  assert.equal(line.lineOptions[2].canHold, false);
});
test("model: piece fields, MariaDB text pieces, older backends", () => {
  const d = parseDetail({ ...holdJson(pieceLine()), targetPieceNo: "1" });
  assert.equal(d.targetPieceNo, 1);
  assert.equal(d.line.pieceKnown, true);
  assert.equal(d.line.pieceCount, 2);
  assert.equal(d.line.amountOff, 14);
  assert.deepEqual(d.line.pieceAddOns.map((a) => a.name), ["Re-Clean", "Stain Removal"]);
  assert.deepEqual(d.line.target.addOns[1].pieces, [1, 2]);
  const old = parseDetail(holdJson(twoLines()));
  assert.equal(old.targetPieceNo, null);
  assert.equal(old.line.pieceKnown, false);
  assert.equal(old.line.amountOff, null);
  assert.equal(old.line.target.addOns[0].pieces, null);
  const noNo = pieceLine();
  delete noNo.targetPieceNo;
  assert.equal(parseDetail(holdJson(noNo)).line.pieceKnown, false);
});
test("model: no line, or junk, means old behaviour", () => {
  assert.equal(parseDetail(holdJson()).line, null);
  assert.equal(parseDetail(holdJson("x")).line, null);
  const empty = parseDetail(holdJson({ hasChoice: true, target: null, lineOptions: "nope" })).line;
  assert.equal(empty.target, null);
  assert.equal(empty.hasChoice, false);
});

test("request item: send back carries the line; keep sends nothing new", () => {
  assert.deepEqual(
    responseItemJson({
      onHoldId: 41,
      customerResponse: false,
      returnReason: "clean_elsewhere",
      line: { targetServiceRowId: 989, targetLineNum: null, targetRepairItemId: 77, removeAddOnIds: [] },
    }),
    {
      onHoldId: 41,
      customerResponse: false,
      returnReason: "clean_elsewhere",
      targetServiceRowId: 989,
      targetLineNum: null,
      targetRepairItemId: 77,
      removeAddOnIds: [],
    }
  );
  assert.deepEqual(
    responseItemJson({
      onHoldId: 41,
      customerResponse: true,
      line: { targetServiceRowId: 988, targetLineNum: 1, removeAddOnIds: [5] },
    }),
    { onHoldId: 41, customerResponse: true }
  );
});

test("picker: shop line preselected, partial add-on to tick, covering one automatic", () => {
  const d = parseDetail(holdJson(twoLines()));
  const { lineOption } = initialReview([d]);
  const p = linePicker(d, lineOption[41]);
  assert.equal(p.show, true);
  assert.equal(p.hasChoice, true);
  assert.equal(p.selectedId, "988:1");
  assert.equal(p.options.length, 3);
  assert.deepEqual(p.removable.map((a) => a.name), ["Re-Proof"]);
  assert.deepEqual(p.automatic.map((a) => a.name), ["Crease"]);
  assert.equal(alsoRemoveText(p.removable[0], d.noOfItems, GBP), "Also remove Re-Proof (−£4.00 off your bill)");
  // Add-ons stay by default.
  assert.deepEqual(lineChoiceFor(d, "988:1"), { targetServiceRowId: 988, targetLineNum: 1, targetRepairItemId: null, removeAddOnIds: [] });
  // Ticked add-on is sent.
  assert.deepEqual(lineChoiceFor(d, "988:1", new Set([5])).removeAddOnIds, [5]);
});
test("picker: other line with one repair garment sends its id, ticks of the old line dropped", () => {
  const d = parseDetail(holdJson(twoLines()));
  assert.deepEqual(lineChoiceFor(d, "989:null", new Set([5])), {
    targetServiceRowId: 989,
    targetLineNum: null,
    targetRepairItemId: 77,
    removeAddOnIds: [],
  });
  assert.equal(linePicker(d, "989:null").removable.length, 0);
});
test("picker: legacy add-on at £0, no price", () => {
  const line = twoLines();
  const free = [{ addOnServiceId: 5, name: "Re-Proof", items: 1, price: 0, removable: true }];
  line.target.addOns = free;
  line.lineOptions[0].addOns = free;
  const d = parseDetail(holdJson(line));
  assert.equal(alsoRemoveText(linePicker(d, "988:1").removable[0], 1, GBP), "Also remove Re-Proof");
});
test("legacy hold: box lists item and covering add-on, ticked joins total", () => {
  const d = parseDetail(holdJson(twoLines()));
  const off = billOff(d, { option: d.line.target });
  assert.deepEqual(off.rows.map((r) => [r.label, r.amount]), [["Wool Trousers (1 piece)", 7.5], ["Crease", 1.5]]);
  assert.equal(off.total, 9);
  assert.equal(billOff(d, { option: d.line.target, ticked: new Set([5]) }).total, 13);
});
test("piece known: no ticks, box, others stay, nothing to choose", () => {
  const d = parseDetail(holdJson(pieceLine()));
  assert.equal(reviewPieceText(d, reviewPieceOf([d])), "Piece 1 of 2 (see photo)");
  const p = linePicker(d, "988:1");
  assert.equal(p.show, false);
  const off = billOff(d, { option: d.line.target });
  assert.deepEqual(off.rows.map((r) => r.label), ["Wool Trousers (1 piece)", "Re-Clean", "Stain Removal"]);
  assert.equal(off.total, 14);
  assert.deepEqual(off.staying.map((a) => a.name), ["Stain Removal"]);
  assert.equal(lineChoiceFor(d, "988:1"), null);
});
test("no line from the backend: as before", () => {
  const d = parseDetail(holdJson());
  assert.equal(linePicker(d, undefined).show, false);
  assert.equal(reviewPieceText(d, reviewPieceOf([d])), null);
  assert.equal(lineChoiceFor(d, undefined), null);
});

/* ---------- several items (on_hold_multi_select_test) ---------- */
const three = () =>
  [1, 2, 3].map((id) =>
    parseDetail({ id, description: `Issue ${id}`, noOfItems: 1, service: { id: 2, name: "Dry Clean" }, subCategory: { id: id, name: `Item ${id}`, price: 5 } })
  );
test("continue: defaults to clean; returns need a reason; Other needs a note", () => {
  const ds = three();
  const r = initialReview(ds);
  assert.deepEqual(r.choice, { 1: 1, 2: 1, 3: 1 });
  assert.equal(canContinue(ds, r), true);
  r.choice[2] = 0;
  assert.equal(canContinue(ds, r), false);
  r.reason[2] = "other";
  assert.equal(canContinue(ds, r), false);
  r.note[2] = "   ";
  assert.equal(canContinue(ds, r), false);
  r.note[2] = "Wedding dress";
  assert.equal(canContinue(ds, r), true);
  r.reason[2] = "clean_elsewhere";
  r.note[2] = "";
  assert.equal(canContinue(ds, r), true);
});
test("request: each answer, reason only on returns, shared comment after own note", () => {
  const ds = three();
  const review = initialReview(ds);
  review.choice[2] = 0;
  review.reason[2] = "risk_too_high";
  review.note[2] = "Family piece";
  review.note[3] = "ignored: kept items send no own note";
  const body = buildRequest({ bookingId: "440", details: ds, review, comment: "Thanks", timeZone: "Europe/London" });
  assert.deepEqual(body, {
    bookingId: 440,
    responses: [
      { onHoldId: 1, customerResponse: true, note: "Thanks" },
      { onHoldId: 2, customerResponse: false, note: "Family piece — Thanks", returnReason: "risk_too_high" },
      { onHoldId: 3, customerResponse: true, note: "Thanks" },
    ],
    timeZone: "Europe/London",
  });
  const plain = buildRequest({ bookingId: 440, details: ds, review: initialReview(ds) });
  assert.deepEqual(plain.responses[0], { onHoldId: 1, customerResponse: true });
  assert.equal("timeZone" in plain, false);
});
test("request: a send-back with a line choice carries it", () => {
  const d = parseDetail(holdJson(twoLines()));
  const review = initialReview([d]);
  review.choice[41] = 0;
  review.reason[41] = "clean_elsewhere";
  review.removeAddOns[41] = new Set([5]);
  assert.deepEqual(buildRequest({ bookingId: 2173, details: [d], review }).responses[0], {
    onHoldId: 41,
    customerResponse: false,
    returnReason: "clean_elsewhere",
    targetServiceRowId: 988,
    targetLineNum: 1,
    removeAddOnIds: [5],
  });
});
test("confirmation summary", () => {
  const ds = three();
  assert.equal(confirmSummary(ds, { 1: 1, 2: 0, 3: 1 }), "Clean: 2 items  ·  Return uncleaned: 1 item");
  assert.equal(confirmSummary(ds, { 1: 1, 2: 1, 3: 1 }), "Clean: 3 items");
});

/* ---------- pieces of the same item ---------- */
test("review: same item, line and note → Piece k of n", () => {
  const base = { description: "Small tear", noOfItems: 1, service: { id: 2, name: "Dry Clean" }, subCategory: { id: 3, name: "Cotton Trousers", price: 8 } };
  const ds = [parseDetail({ ...base, id: 4 }), parseDetail({ ...base, id: 5 }), parseDetail({ ...base, id: 6, description: "Other" })];
  const map = reviewPieceOf(ds);
  assert.equal(reviewPieceText(ds[0], map), "Piece 1 of 2 (see photo)");
  assert.equal(reviewPieceText(ds[1], map), "Piece 2 of 2 (see photo)");
  assert.equal(reviewPieceText(ds[2], map), null);
  assert.equal(resolvedPieceLabel(ds[1], ds), "Piece 2 of 3", "resolved groups by risk (none here), not the note");
});

/* ---------- resolved (on_hold_resolved_test) ---------- */
test("resolved flag from the list, false when missing", () => {
  assert.equal(parseBooking({ id: 440, resolved: true, OnHoldConfirmations: [] }).resolved, true);
  assert.equal(parseBooking({ id: 1 }).resolved, false);
});
test("answer fields (MariaDB 0/1) and outcomes", () => {
  const d = parseDetail({ id: 1, customerResponse: 0, responseConformation: 1, deleted: 0, customerNote: "Please return it" });
  assert.equal(d.answered, true);
  assert.equal(d.customerResponse, false);
  assert.equal(d.removedByShop, false);
  assert.equal(d.customerNote, "Please return it");
  assert.equal(outcomeOf(d).label, "Returned uncleaned · off your bill");
  assert.equal(outcomeOf({ answered: true, customerResponse: true }).label, "Clean it · you accepted the risk");
  assert.equal(outcomeOf({ answered: false, removedByShop: true }).label, "Taken off your order by the shop");
  assert.equal(outcomeOf({ answered: false, removedByShop: false }).label, "Handled by the shop");
});
