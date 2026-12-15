// node --test utilities/estimateAddons.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { addOnsForItem, lineTotal, parseAddOns, setAddOn, trimAddOns } from "./estimateAddons.js";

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

test("pieces stay within the line, and the total follows", () => {
  let picks = setAddOn({}, addOns[0], 5, 3);
  assert.equal(picks[1].qty, 3);
  assert.equal(lineTotal({ qty: 3, price: 10, addOns: picks }), 37.5);
  picks = trimAddOns(picks, 1);
  assert.equal(lineTotal({ qty: 1, price: 10, addOns: picks }), 12.5);
  assert.deepEqual(trimAddOns(picks, 0), {});
  assert.deepEqual(setAddOn(picks, addOns[0], 0, 1), {});
  assert.equal(lineTotal({ qty: 2, price: 4 }), 8);
});
