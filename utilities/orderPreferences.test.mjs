import test from "node:test";
import assert from "node:assert/strict";
import { groupOrderPreferences, orderServicePreferences } from "./orderPreferences.js";

const pref = (type, value, id, parent = null, note = null) => ({
  preferenceValueId: id,
  parentPreferenceValueId: parent,
  preferenceInstruction: note,
  preferenceType: { name: type },
  preferenceValue: value == null ? null : { value },
});
const wash = [
  pref("Wash type", "Mixed Wash (£19.50 / 6kg)", 1, null, "Cold rinse"),
  pref("Wash Tempreture", "40 °C", 10, 1),
  pref("Detergent", "Bio soap", 20, 1),
  pref("Wash type", "Whites", 2),
  pref("Wash Tempreture", "60 °C", 11, 2),
];

test("each wash type keeps its own temperature, detergent and note", () => {
  assert.deepEqual(groupOrderPreferences(wash), [
    { title: "Mixed Wash", detail: "£19.50 / 6kg", note: "Cold rinse", rows: [{ label: "Temperature", value: "40 °C" }, { label: "Detergent", value: "Bio soap" }] },
    { title: "Whites", rows: [{ label: "Temperature", value: "60 °C" }] },
  ]);
});

test("single choices are rows; several ticks of one list share a row", () => {
  assert.deepEqual(groupOrderPreferences([pref("Finish", "Shirt Hang", 5), pref("Finish", "Polo Folded", 6)]), [
    { title: "", rows: [{ label: "Finish", value: "Shirt Hang, Polo Folded" }] },
  ]);
});

test("a setting whose option is missing is still shown", () => {
  assert.deepEqual(groupOrderPreferences([pref("Detergent", "Bio soap", 20, 99)]), [{ title: "", rows: [{ label: "Detergent", value: "Bio soap" }] }]);
});

test("after the invoice the booking's own choices are used, for this service only", () => {
  const declared = [
    { serviceId: 24, serviceInstruction: "No softener", selectedServicePreferences: wash },
    { serviceId: 25, selectedServicePreferences: [pref("Finish", "Hang", 5)] },
  ];
  const r = orderServicePreferences({ lines: [{ serviceId: 24, selectedServicePreferences: [] }], declared, serviceId: 24 });
  assert.equal(r.groups.length, 2);
  assert.equal(r.instructions, "No softener");
});

test("the order's current choices win over the first booking", () => {
  const r = orderServicePreferences({
    lines: [{ serviceId: 25, selectedServicePreferences: [pref("Finish", "Folded", 6)] }],
    declared: [{ serviceId: 25, selectedServicePreferences: [pref("Finish", "Hang", 5)] }],
    serviceId: 25,
  });
  assert.deepEqual(r.groups, [{ title: "", rows: [{ label: "Finish", value: "Folded" }] }]);
});

test("nothing chosen: nothing to show", () => {
  assert.deepEqual(orderServicePreferences({ lines: [{ serviceId: 26 }], declared: null, serviceId: 26 }), { groups: [], instructions: "" });
});

test("shown in the order they were chosen, whatever order the API sends", () => {
  const rows = [{ ...pref("Finish", "Polo Folded", 6), id: 8 }, { ...pref("Finish", "Shirt Hang", 5), id: 7 }];
  assert.equal(groupOrderPreferences(rows)[0].rows[0].value, "Shirt Hang, Polo Folded");
});
