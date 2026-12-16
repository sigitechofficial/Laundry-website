import test from "node:test";
import assert from "node:assert/strict";
import { endedText, hidesDriver, roundText } from "./driverRound.js";

test("a customer with stops before them gets the count and the window, not the van", () => {
  const queue = { state: "waiting", stopsBefore: 3, window: "11:40 to 12:10", late: false };
  assert.equal(hidesDriver(queue), true);
  assert.equal(roundText(queue).title, "3 stops before you");
  assert.equal(roundText(queue).time, "Expected 11:40 to 12:10");
  assert.equal(roundText({ ...queue, stopsBefore: 1 }).title, "1 stop before you");
  assert.match(roundText({ ...queue, late: true }).note, /running a little late/);
});

test("next but not set off to yet", () => {
  assert.equal(hidesDriver({ state: "next" }), true);
  assert.equal(roundText({ state: "next", window: null }).time, "");
});

test("their turn, or a server without rounds: the live map as before", () => {
  for (const queue of [{ state: "live" }, { state: "arrived" }, null, undefined]) {
    assert.equal(hidesDriver(queue), false);
    assert.equal(roundText(queue), null);
  }
});

test("the end of the trip says why", () => {
  assert.equal(endedText("pickup_arrived"), "Your driver has arrived");
  assert.equal(endedText("status_14"), "Your driver has arrived");
  assert.equal(endedText("admin_status_15"), "Delivery attempt failed — please reschedule");
  assert.equal(endedText("status_19"), "This order was cancelled");
  assert.equal(endedText("cancelled"), "This order was cancelled");
  assert.equal(endedText(undefined), "Live tracking ended");
});
