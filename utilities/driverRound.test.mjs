import test from "node:test";
import assert from "node:assert/strict";
import { endedText, hidesDriver, hidesRoute, roundText } from "./driverRound.js";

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

test("the next customer may watch the van, but never the road to the other door", () => {
  const queue = { state: "waiting", stopsBefore: 1, window: "11:10 to 11:40", late: false, seesDriver: true };
  assert.equal(hidesDriver(queue), false);
  assert.equal(hidesRoute(queue), true);
  assert.equal(roundText(queue).title, "1 stop before you");
  assert.equal(roundText(queue).time, "Expected 11:10 to 11:40");
  assert.match(roundText(queue).note, /^You can watch your driver on the map/);
  assert.match(roundText({ ...queue, late: true }).note, /^Running a little late\. You can watch/);
});

test("everyone may watch: the words fit how far back they are, and a driver at a stop", () => {
  const far = { state: "waiting", stopsBefore: 3, window: "11:40 to 12:10", seesDriver: true };
  assert.equal(hidesDriver(far), false);
  assert.equal(roundText(far).title, "3 stops before you");
  assert.equal(roundText(far).note, "You can watch your driver on the map. They have other stops before yours.");
  assert.equal(
    roundText({ ...far, driverAtStop: true }).note,
    "Your driver is at a stop before yours. You can watch them on the map."
  );
  assert.equal(
    roundText({ ...far, driverAtStop: true, late: true }).note,
    "Running a little late. Your driver is at a stop before yours. You can watch them on the map."
  );
});

test("further back, or a server that does not send seesDriver: no van, no road", () => {
  for (const queue of [
    { state: "waiting", stopsBefore: 2, seesDriver: false },
    { state: "waiting", stopsBefore: 2 },
    { state: "next", seesDriver: true },
  ]) {
    assert.equal(hidesRoute(queue), true);
  }
  assert.equal(hidesDriver({ state: "waiting", stopsBefore: 2 }), true);
  assert.equal(hidesDriver({ state: "waiting", stopsBefore: 2, seesDriver: false }), true);
  assert.equal(hidesDriver({ state: "waiting", stopsBefore: 2, seesDriver: "yes" }), true, "only a real true counts");
});

test("their own turn: van and road", () => {
  for (const queue of [{ state: "live", seesDriver: true }, { state: "arrived" }, null, undefined]) {
    assert.equal(hidesRoute(queue), false);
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
