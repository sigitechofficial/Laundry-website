// node --test utilities/repairBooking.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  buildRepairItemsPayload,
  isRepairService,
  linesWithPendingPhotos,
  makeRepairItem,
  parseRepairCatalog,
  repairPieceTotal,
  repairServiceCartRow,
  repairServiceLine,
  repairSummaryLabel,
  validateGarmentDraft,
  validateRepairItems,
  withUploadedPhotos,
} from "./repairBooking.js";

const SHIRT = {
  repairGarmentId: 1,
  name: "Shirt",
  options: [
    { id: 1, name: "Button resew / replace", price: 3.5 },
    { id: 4, name: "Seam repair", price: 7 },
  ],
};

test("isRepairService follows the app's name rule", () => {
  assert.equal(isRepairService("Alteration & Repair"), true);
  assert.equal(isRepairService("Repairing"), true);
  assert.equal(isRepairService("Alterations"), true);
  assert.equal(isRepairService("Dry Clean"), false);
  assert.equal(isRepairService(undefined), false);
});

test("parseRepairCatalog parses numbers and drops garments without options", () => {
  const out = parseRepairCatalog({
    garments: [
      { repairGarmentId: "2", name: " Dress ", options: [{ id: "3", name: "Hemming", price: "8.00" }] },
      { repairGarmentId: 9, name: "Empty", options: [] },
    ],
  });
  assert.deepEqual(out, [{ repairGarmentId: 2, name: "Dress", options: [{ id: 3, name: "Hemming", price: 8 }] }]);
  assert.deepEqual(parseRepairCatalog(null), []);
});

test("validateGarmentDraft needs a garment and one of its options", () => {
  assert.match(validateGarmentDraft(null, []), /^Select a garment/);
  assert.match(validateGarmentDraft(SHIRT, []), /^Select a repair option/);
  assert.match(validateGarmentDraft(SHIRT, [99]), /^Select a repair option/);
  assert.equal(validateGarmentDraft(SHIRT, [4]), null);
});

test("makeRepairItem keeps catalog order, trims, clamps quantity", () => {
  const it = makeRepairItem({ garment: SHIRT, optionIds: [4, 1], instruction: "  2 buttons ", quantity: 0, localId: "a" });
  assert.deepEqual(it, {
    localId: "a",
    repairGarmentId: 1,
    garmentName: "Shirt",
    options: [
      { id: 1, name: "Button resew / replace", price: 3.5 },
      { id: 4, name: "Seam repair", price: 7 },
    ],
    instruction: "2 buttons",
    quantity: 1,
    imageUrls: [],
  });
  assert.equal(repairSummaryLabel({ ...it, quantity: 3 }), "Shirt: Button resew / replace, Seam repair × 3");
  assert.equal(repairSummaryLabel(it), "Shirt: Button resew / replace, Seam repair");
});

test("validateRepairItems: app messages", () => {
  assert.equal(validateRepairItems([]), "Add at least one garment to repair or alter");
  assert.equal(validateRepairItems([{ garmentName: "Shirt", options: [] }]), "Choose a repair option for Shirt");
  assert.equal(validateRepairItems([{ garmentName: "Shirt", options: [{ id: 1 }] }]), null);
});

const a = makeRepairItem({ garment: SHIRT, optionIds: [1], quantity: 2, localId: "a" });
const b = makeRepairItem({ garment: SHIRT, optionIds: [4], instruction: "left sleeve", localId: "b" });

test("cart row: pieces, chips, note", () => {
  const row = repairServiceCartRow({ serviceName: "Alteration & Repair", items: [a, b], note: " be careful " });
  assert.equal(row.itemsCount, 3);
  assert.equal(row.additionalInstructions, "be careful");
  assert.deepEqual(row.preferencesArray, []);
  assert.deepEqual(row.preferencesDisplay.map((p) => p.value), ["Shirt × 2", "Shirt"]);
  assert.equal(repairPieceTotal([a, b]), 3);
});

test("createBooking payload matches the app's toBookingJson and service line", () => {
  const cart = [
    { serviceId: 2, serviceName: "Dry Clean", preferencesArray: [], itemsCount: 4 },
    { serviceId: 1, ...repairServiceCartRow({ serviceName: "Alteration & Repair", items: [withUploadedPhotos(a, ["Public/repairImages/x.jpg"]), b], note: "hi" }) },
  ];
  assert.deepEqual(buildRepairItemsPayload(cart), [
    { serviceId: 1, repairGarmentId: 1, repairOptionIds: [1], instruction: null, imageUrls: ["Public/repairImages/x.jpg"], quantity: 2 },
    { serviceId: 1, repairGarmentId: 1, repairOptionIds: [4], instruction: "left sleeve", imageUrls: [], quantity: 1 },
  ]);
  assert.deepEqual(repairServiceLine(cart[1]), { serviceId: 1, serviceInstruction: "hi", items: 3 });
  assert.deepEqual(repairServiceLine({ serviceId: 1, repairItems: [a] }), { serviceId: 1, items: 2 });
  assert.deepEqual(buildRepairItemsPayload([cart[0]]), []);
});

test("photos: pending lines and at most 5 uploaded paths", () => {
  const cart = [{ serviceId: 1, repairItems: [a, b] }];
  assert.deepEqual(linesWithPendingPhotos(cart, (id) => (id === "b" ? 2 : 0)), [{ serviceId: 1, localId: "b" }]);
  const many = withUploadedPhotos(withUploadedPhotos(a, ["1", "2", "3"]), ["4", "5", "6"]);
  assert.deepEqual(many.imageUrls, ["1", "2", "3", "4", "5"]);
});
