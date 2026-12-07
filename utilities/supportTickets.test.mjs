// node --test utilities/supportTickets.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  attachmentUrl,
  errorMessage,
  fitWithin,
  groupCategories,
  isGuestCode,
  pickedItems,
  validateReport,
} from "./supportTickets.js";

const CATS = [
  { code: "item_missing", group: "items", groupLabel: "Items", label: "Item missing", needsOrder: true, needsItems: true, minPhotos: 0, available: true },
  { code: "item_damaged", group: "items", groupLabel: "Items", label: "Item damaged", needsOrder: true, needsItems: true, minPhotos: 1, available: true },
  { code: "late_delivery", group: "delivery", groupLabel: "Collection and delivery", label: "Late", needsOrder: true, needsItems: false, minPhotos: 0, available: true },
  { code: "hidden", group: "delivery", groupLabel: "Collection and delivery", label: "Hidden", needsOrder: true, available: false },
  { code: "app_bug", group: "account", groupLabel: "Account, plans and app", label: "App bug", needsOrder: false, needsItems: false, minPhotos: 0, available: true },
];

test("groups problem types in API order and drops unavailable ones", () => {
  const g = groupCategories(CATS);
  assert.deepEqual(g.map((x) => x.label), ["Items", "Collection and delivery", "Account, plans and app"]);
  assert.deepEqual(g[1].items.map((c) => c.code), ["late_delivery"]);
});

test("without an order only types that need no order are offered", () => {
  const g = groupCategories(CATS, { withOrder: false });
  assert.deepEqual(g.flatMap((x) => x.items.map((c) => c.code)), ["app_bug"]);
});

test("ticked items become [{id, qty}] for ticked lines only", () => {
  assert.deepEqual(pickedItems({ 700: 2, 701: 0 }), [{ id: 700, qty: 2 }]);
  assert.deepEqual(pickedItems(undefined), []);
});

test("report validation: problem, items, 20 characters, photos, call time", () => {
  assert.ok(validateReport({}).category);
  const damaged = CATS[1];
  const e = validateReport({ category: damaged, description: "too short", picked: {}, photos: [], contactPreference: "phone" });
  assert.ok(e.items && e.description && e.photos && e.contactTime);
  const ok = validateReport({
    category: damaged,
    description: "The collar is torn after cleaning.",
    picked: { 700: 1 },
    photos: [{}],
    contactPreference: "phone",
    contactTime: "Weekdays after 5pm",
  });
  assert.deepEqual(ok, {});
  // spaces do not count towards the 20 characters
  assert.ok(validateReport({ category: CATS[2], description: "  short text         " }).description);
});

test("attachment urls are made absolute from the API base", () => {
  assert.equal(attachmentUrl("http://localhost:3010/", "support/files/9?e=1&s=x"), "http://localhost:3010/support/files/9?e=1&s=x");
  assert.equal(attachmentUrl("https://api.example/", "/support/files/1"), "https://api.example/support/files/1");
  assert.equal(attachmentUrl("https://api.example/", "https://cdn.example/a.jpg"), "https://cdn.example/a.jpg");
  assert.equal(attachmentUrl("https://api.example/", ""), "");
});

test("API messages are shown as they are; fallbacks by status", () => {
  assert.equal(errorMessage(404, { message: "Order not found. Check the order number." }), "Order not found. Check the order number.");
  assert.match(errorMessage(429, null), /Too many tries/);
  assert.match(errorMessage(503, {}), /not available/);
  assert.match(errorMessage(0, null), /couldn't reach/);
});

test("photos shrink to 1600px on the long side and never grow", () => {
  assert.deepEqual(fitWithin(4000, 3000), { width: 1600, height: 1200 });
  assert.deepEqual(fitWithin(1200, 3200), { width: 600, height: 1600 });
  assert.deepEqual(fitWithin(800, 600), { width: 800, height: 600 });
});

test("guest code is exactly 4 digits", () => {
  assert.ok(isGuestCode("4321"));
  assert.ok(isGuestCode(" 4321 "));
  assert.ok(!isGuestCode("432"));
  assert.ok(!isGuestCode("43a1"));
});
