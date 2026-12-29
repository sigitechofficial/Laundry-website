// node --test utilities/estimateAddons.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  addOnsForItem, addPiece, itemQty, itemTotal, newLine, parseAddOns, pickAddOn, resizeLine, saveLines, setLineQty, toggleAll, togglePiece,
} from "./estimateAddons.js";

const addOns = parseAddOns({
  addOns: [
    { id: 1, name: "Stain", price: "2.50", category: { id: 1 }, subCategoryIds: [10] },
    { id: 2, name: "Starch", price: 1, category: { id: 1 }, subCategoryIds: ["11"] },
    { id: 3, name: "No category", price: 1, category: null, subCategoryIds: [10] },
    { id: 4, name: "No items", price: 1, category: { id: 1 }, subCategoryIds: [] },
  ],
});

test("only add-ons with a category and items are offered", () => {
  assert.deepEqual(addOns.map((a) => a.id), [1, 2]);
  assert.deepEqual(parseAddOns(null), []);
});

test("an item's own add-ons, else those of its service, else none", () => {
  assert.deepEqual(addOnsForItem(addOns, 10, [10, 11, 12]).map((a) => a.id), [1]);
  assert.deepEqual(addOnsForItem(addOns, 12, [10, 11, 12]).map((a) => a.id), [1, 2]);
  assert.deepEqual(addOnsForItem(addOns, 99, [10, 11]), []);
});

const [stain, starch] = addOns;
const shape = (lines) => lines.map((l) => [l.qty, ...l.addOns.map((a) => `${a.name}x${a.qty}`)]);

test("All: every piece, then none; one piece on and off", () => {
  assert.deepEqual(toggleAll([2], 3), [1, 2, 3]);
  assert.deepEqual(toggleAll([1, 2, 3], 3), []);
  assert.deepEqual(toggleAll([], 3), [1, 2, 3]);
  assert.deepEqual(togglePiece([3], 1), [1, 3]);
  assert.deepEqual(togglePiece([1], 1), []);
});

test("saving add-ons splits the item: further pieces go on a line without them", () => {
  let lines = addPiece(addPiece([]));
  assert.deepEqual(shape(lines), [[2]]);
  lines = saveLines([{ ...lines[0], addOns: [pickAddOn(stain, 2), { ...pickAddOn(starch, 2), pieces: [], qty: 0 }] }]);
  assert.deepEqual(shape(lines), [[2, "Stainx2"], [0]]);
  lines = addPiece(addPiece(lines));
  assert.deepEqual(shape(lines), [[2, "Stainx2"], [2]]);
  assert.equal(itemQty(lines), 4);
  assert.equal(itemTotal({ price: 10, lines }), 45);
});

test("fewer pieces: add-ons leave those that are gone", () => {
  const line = newLine(3, [{ ...pickAddOn(stain, 3), pieces: [3], qty: 1 }, { ...pickAddOn(starch, 3), pieces: [1, 3], qty: 2 }]);
  assert.deepEqual(resizeLine(line, 2).addOns.map((a) => [a.id, a.qty, a.pieces]), [[2, 1, [1]]]);
  assert.deepEqual(resizeLine(line, 1).addOns.map((a) => [a.id, a.qty, a.pieces]), [[2, 1, null]]);
  // One piece becomes two: the add-on stays on the first.
  assert.deepEqual(resizeLine(newLine(1, [{ ...pickAddOn(stain, 1), qty: 2 }]), 2).addOns[0].pieces, [1]);
});

test("in the popup an add-on with no piece picked stays open", () => {
  const line = newLine(3, [{ ...pickAddOn(stain, 3), pieces: [], qty: 0 }]);
  assert.equal(resizeLine(line, 4, true).addOns.length, 1);
  assert.equal(resizeLine(line, 4).addOns.length, 0);
});

test("a line at 0 goes, and the item with its last piece", () => {
  const a = newLine(1, [pickAddOn(stain, 1)]);
  const plain = newLine(2);
  assert.deepEqual(shape(setLineQty([a, plain], a.id, 0)), [[2]]);
  assert.deepEqual(shape(setLineQty([a, plain], plain.id, 0)), [[1, "Stainx1"], [0]]);
  assert.deepEqual(setLineQty([a, newLine(0)], a.id, 0), []);
  assert.deepEqual(setLineQty([plain], plain.id, 0), []);
});

test("add-ons before any piece: one piece. Lines without add-ons become one", () => {
  assert.deepEqual(shape(saveLines([newLine(0, [pickAddOn(stain, 0)])])), [[1, "Stainx1"], [0]]);
  assert.deepEqual(shape(saveLines([newLine(2), newLine(1, [pickAddOn(stain, 1)]), newLine(3)])), [[5], [1, "Stainx1"]]);
  assert.deepEqual(saveLines([newLine(0)]), []);
});
