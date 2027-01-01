import test from "node:test";
import assert from "node:assert/strict";
import { chosenRescheduleFee, collectionMoved, driverOutText, onlyDeliveryCanMove, rescheduleFeeData } from "./rescheduleFees.js";
import { sameSlotStart } from "./ConversionFunction.js";

const fee = (rescheduleCharge) => ({ rescheduleCharge, currency: "GBP" });

test("driver out to collect: only moving the collection has the fee", () => {
  const summary = { deliveryOnly: true, feePreview: fee(0), moveCollection: { atDoor: false, feePreview: fee(5) }, driverOut: { leg: "pickup", atDoor: false } };
  const data = rescheduleFeeData(summary);
  assert.equal(onlyDeliveryCanMove(summary), false);
  assert.equal(chosenRescheduleFee(data, true), 5);
  assert.equal(chosenRescheduleFee(data, false), 0);
  assert.match(driverOutText(data.driverOut), /already on the way\. A new collection time/);
});

test("driver out to deliver: the delivery has the fee", () => {
  const summary = { deliveryOnly: true, feePreview: fee(10), moveCollection: null, driverOut: { leg: "delivery", atDoor: true } };
  assert.equal(onlyDeliveryCanMove(summary), true);
  assert.equal(chosenRescheduleFee(rescheduleFeeData(summary), false), 10);
  assert.match(driverOutText(summary.driverOut), /at your door with your laundry/);
});

test("an older server, or none of it", () => {
  const data = rescheduleFeeData({ deliveryOnly: false, feePreview: fee(3) });
  assert.equal(chosenRescheduleFee(data, true), 3);
  assert.equal(driverOutText(data.driverOut), null);
  assert.equal(chosenRescheduleFee(rescheduleFeeData(undefined), true), null);
});

test("the same slot, whatever way the seconds are written", () => {
  const booked = { date: "2027-01-05", from: "09:00:00" };
  assert.equal(collectionMoved(booked, { date: "2027-01-05", from: "09:00" }), false);
  assert.equal(collectionMoved(booked, { date: "2027-01-05", from: "10:00" }), true);
  assert.equal(collectionMoved(booked, { date: "2027-01-06", from: "09:00" }), true);
});

test("the booked slot is found in the slot list, so opening the page changes nothing", () => {
  assert.equal(sameSlotStart("8:00 AM", "08:00:00"), true);
  assert.equal(sameSlotStart("1:00 PM", "13:00"), true);
  assert.equal(sameSlotStart("12:00 PM", "12:00:00"), true);
  assert.equal(sameSlotStart("7:00 AM", "08:00:00"), false);
  assert.equal(sameSlotStart("8:00 AM", ""), false);
});
