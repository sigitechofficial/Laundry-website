import test from "node:test";
import assert from "node:assert/strict";
import { cleanOrderNumber, groupByDay, isOrderNumber, money, stamp } from "./trackOrder.js";

test("order numbers as people paste them", () => {
  assert.equal(cleanOrderNumber(" #2277 – 831820 "), "2277-831820");
  assert.equal(isOrderNumber("#2277-831820"), true);
  assert.equal(isOrderNumber("2277"), false);
});

test("times are shown in the order's time zone", () => {
  assert.deepEqual(stamp("2026-07-01T23:30:00.000Z", "Europe/London"), { day: "Thu 2 Jul", time: "00:30" });
  assert.deepEqual(stamp(null, "Europe/London"), { day: "", time: "" });
});

test("updates are grouped by day", () => {
  const days = groupByDay(
    [{ id: 3, at: "2026-12-16T09:00:00Z" }, { id: 2, at: "2026-12-15T12:00:00Z" }, { id: 1, at: "2026-12-15T08:00:00Z" }],
    "Europe/London"
  );
  assert.deepEqual(days.map((d) => [d.day, d.items.length]), [["Wed 16 Dec", 1], ["Tue 15 Dec", 2]]);
});

test("money", () => {
  assert.equal(money("12.5", "£"), "£12.50");
  assert.equal(money(undefined, "£"), "");
});
