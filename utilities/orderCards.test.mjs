// node --test utilities/orderCards.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  canChangeCard, cancelReasonText, onHoldLabel, orderCurrency, orderFeesView, paymentIssueView, receiptMailto, refundView, repairRows, storageFeeView,
} from "./orderCards.js";

const GBP = { code: "GBP", symbol: "£" };

test("currency from the bill, else the zone", () => {
  assert.equal(orderCurrency({ paymentSummary: { currency: "EUR", currencySymbol: "€" } }).symbol, "€");
  assert.equal(orderCurrency({ zone: { currencyUnit: { symbol: "£" } } }).symbol, "£");
});

test("refund: none, card, cash and several", () => {
  assert.equal(refundView({ totalRefunded: 0, history: [] }, GBP), null);
  assert.match(refundView({ totalRefunded: 5, latest: { channel: "stripe", reason: "Damaged" } }, GBP).body, /^£5\.00 is on its way/);
  const cash = refundView({ totalRefunded: 5, isFullyRefunded: true, latest: { channel: "cash" }, history: [{ amount: 2, reason: "Late" }, { amount: 3 }] }, GBP);
  assert.equal(cash.title, "Refund issued");
  assert.match(cash.body, /^Collect £5\.00 cash/);
  assert.deepEqual(cash.lines, ["£2.00: Late", "£3.00"]);
});

test("payment issue: failed, missing card, nothing", () => {
  assert.equal(paymentIssueView({}), null);
  assert.equal(paymentIssueView({ paymentIssue: { paymentFailed: true, paymentFailureReason: "Insufficient funds", canUpdatePaymentMethod: true } }).body, "Insufficient funds");
  assert.equal(paymentIssueView({ paymentIssue: { canUpdatePaymentMethod: true } }).tone, "info");
  assert.equal(paymentIssueView({ paymentIssue: { canUpdatePaymentMethod: true }, cardDetails: { last4: "4242" } }), null);
});

test("card can be changed only on an open card order", () => {
  const card = { paymentType: "card", cardDetails: { last4: "4242" } };
  assert.equal(canChangeCard({ ...card, bookingStatusId: 8 }), true);
  assert.equal(canChangeCard({ ...card, bookingStatusId: 17 }), false);
  assert.equal(canChangeCard({ paymentType: "cash", bookingStatusId: 8 }), false);
});

test("storage fee states", () => {
  assert.equal(storageFeeView(null, GBP), null);
  assert.match(storageFeeView({ state: "free_period", freeDays: 7, dailyFee: 1, maxFee: 20 }, GBP).body, /free for 7 days, then £1\.00 a day \(at most £20\.00\)/);
  const bill = storageFeeView({ state: "on_bill", onThisBill: 3, chargeableDays: 3, dailyFee: 1, accruing: true }, GBP);
  assert.equal(bill.body, "Storage fee so far £3.00 (3 days), added to this order's bill. It goes up by £1.00 a day until your order is delivered.");
  assert.match(storageFeeView({ state: "waived", waived: 4 }, GBP).body, /of £4\.00 was waived/);
  assert.match(storageFeeView({ state: "paid", totalSoFar: 2, chargeableDays: 1 }, GBP).body, /£2\.00 \(1 day\)/);
});

test("fees on an order are split into earlier orders and this order", () => {
  const order = {
    paymentSummary: { outstandingFees: { collected: false, items: [{ amount: 3, reason: "Cancelled late" }, { amount: 9, fromThisOrder: true }] } },
    unpaidFeesFromThisOrder: [{ amount: 9, feeType: "no_show", status: "waived", statusLabel: "Waived" }],
  };
  const v = orderFeesView(order, GBP);
  assert.equal(v.earlier.total, "£3.00");
  assert.equal(v.earlier.note, "Included in this bill");
  assert.deepEqual(v.own[0], { title: "No-show fee", detail: "", amount: "£9.00", status: "Waived", tone: "muted", struck: true });
  assert.deepEqual(orderFeesView({}, GBP), { earlier: null, own: null });
});

test("on-hold label", () => {
  assert.equal(onHoldLabel(null), null);
  assert.equal(onHoldLabel({ total: 0, waitingItems: 0 }), null);
  assert.equal(onHoldLabel({ total: 2, waiting: true }), "On hold · your reply needed");
  assert.equal(onHoldLabel({ total: 2, waiting: false }), "On-hold items (resolved)");
});

test("receipt email and cancel text", () => {
  assert.equal(receiptMailto({ customer: {} }, "£1.00"), null);
  assert.match(receiptMailto({ orderTrackId: "1-2", customer: { email: "a@b.co", firstName: "Al" } }, "£5.00"), /^mailto:a@b\.co\?subject=Laundry%20Receipt/);
  assert.equal(cancelReasonText("Changed my mind", "  "), "Changed my mind");
  assert.equal(cancelReasonText("Other", "moving house"), "Other: moving house");
  assert.equal(cancelReasonText(undefined, "moving house"), "moving house");
});

test("repairs: one row per garment, not repeated when lines share it", () => {
  const item = { id: 7, garmentName: "Trousers", quantity: 2, options: [{ optionName: "Shorten" }, { optionName: "Zip" }], instruction: " 2 cm ", images: [{ imageUrl: "/a.jpg" }] };
  assert.deepEqual(repairRows([{ repairItems: [item] }, { repairItems: [item] }]), [
    { garment: "Trousers", quantity: 2, work: "Shorten, Zip", note: "2 cm", photos: ["/a.jpg"] },
  ]);
  assert.deepEqual(repairRows([{}]), []);
});
