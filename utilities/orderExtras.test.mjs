import test from "node:test";
import assert from "node:assert/strict";
import {
  isOrderCompleted,
  reasonsForRating,
  reasonsHeading,
  keepVisibleReasons,
  reviewDraftIssue,
  reviewRequestBody,
  extraTipIssue,
  parseTipInput,
  buildIcs,
  googleCalendarUrl,
  calendarEmptyReason,
} from "./orderExtras.js";

const CODES = [
  { id: 1, label: "Excellent cleaning quality", sentiment: "positive", isOther: false },
  { id: 6, label: "Other", sentiment: "positive", isOther: true },
  { id: 7, label: "Poor cleaning quality", sentiment: "negative", isOther: false },
  { id: 12, label: "Other", sentiment: "negative", isOther: true },
];

test("completed: status 16/17 or the Completed title", () => {
  assert.equal(isOrderCompleted({ bookingStatusId: 17 }), true);
  assert.equal(isOrderCompleted({ bookingStatusId: 16 }), true);
  assert.equal(isOrderCompleted({ bookingStatusId: 12, bookingStatus: { title: "Completed (At Facility)" } }), false);
  assert.equal(isOrderCompleted({ bookingStatus: { title: " Completed " } }), true);
});

test("reasons follow the star rating", () => {
  assert.deepEqual(reasonsForRating(0, CODES), []);
  assert.deepEqual(reasonsForRating(2, CODES).map((c) => c.id), [7, 12]);
  assert.deepEqual(reasonsForRating(3, CODES).map((c) => c.id), [1, 6, 7, 12]);
  assert.deepEqual(reasonsForRating(5, CODES).map((c) => c.id), [1, 6]);
  assert.equal(reasonsHeading(1), "What went wrong?");
  assert.equal(reasonsHeading(3), "What stood out?");
  assert.equal(reasonsHeading(4), "What went well?");
  assert.deepEqual(keepVisibleReasons([1, 7], 5, CODES), [1]);
});

test("review draft issues in the app's order", () => {
  assert.equal(reviewDraftIssue({ rating: 0, reasonIds: [], codes: CODES }), "noRating");
  assert.equal(reviewDraftIssue({ rating: 4, reasonIds: [], codes: CODES }), "noReason");
  assert.equal(reviewDraftIssue({ rating: 4, reasonIds: [6], codes: CODES, otherTexts: { 6: "  " } }), "otherTextMissing");
  assert.equal(reviewDraftIssue({ rating: 4, reasonIds: [1, 6], codes: CODES, otherTexts: { 6: "Fast" } }), null);
});

test("review body matches the app", () => {
  assert.deepEqual(
    reviewRequestBody({ bookingId: "38", rating: 5, reasonIds: [1, 6], comment: "  great ", otherTexts: { 6: " quick ", 9: "x" } }),
    { bookingId: 38, rating: 5, reasonCodeIds: [1, 6], comment: "great", otherTexts: { 6: "quick" } }
  );
  assert.deepEqual(reviewRequestBody({ bookingId: 2, rating: 3, reasonIds: [7], comment: "" }), {
    bookingId: 2,
    rating: 3,
    reasonCodeIds: [7],
  });
});

test("extra tip limits £1–£200", () => {
  assert.equal(extraTipIssue(5), null);
  assert.equal(extraTipIssue(0.5), "Enter an amount between £1 and £200");
  assert.equal(extraTipIssue(201), "Enter an amount between £1 and £200");
  assert.equal(parseTipInput("£7.50"), 7.5);
  assert.ok(Number.isNaN(parseTipInput("1.2.3")));
  assert.ok(Number.isNaN(parseTipInput("")));
});

const CAL = {
  cancelled: false,
  events: [
    {
      id: "order-38-pickup@justdrycleans.com",
      leg: "pickup",
      title: "Just Dry Cleans pickup · Order #38-388611",
      description: "Pickup window 09:00–11:00 UK time\nShop: Bright Wash Co, London",
      location: "3 Baker Street, Marylebone, W1U 6AA",
      start: "2026-09-10T08:00:00.000Z",
      end: "2026-09-10T10:00:00.000Z",
      alarmMinutes: 60,
      past: true,
    },
  ],
};

test("ics file has the event, escapes text, and folds long lines", () => {
  const ics = buildIcs(CAL.events, { now: new Date("2026-12-09T00:00:00Z") });
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /DTSTART:20260910T080000Z/);
  assert.match(ics, /DTEND:20260910T100000Z/);
  assert.match(ics, /TRIGGER:-PT60M/);
  assert.match(ics, /LOCATION:3 Baker Street\\, Marylebone\\, W1U 6AA/);
  const unfolded = ics.replace(/\r\n /g, "");
  assert.match(unfolded, /DESCRIPTION:Pickup window 09:00–11:00 UK time\\nShop: Bright Wash Co\\, London/);
  for (const line of ics.split("\r\n")) assert.ok(line.length <= 75, line);
  assert.match(ics, /END:VCALENDAR\r\n$/);
});

test("google link and empty reasons", () => {
  const url = new URL(googleCalendarUrl(CAL.events[0]));
  assert.equal(url.searchParams.get("dates"), "20260910T080000Z/20260910T100000Z");
  assert.equal(url.searchParams.get("action"), "TEMPLATE");
  assert.equal(calendarEmptyReason(CAL), "Pickup and delivery for this order are already over.");
  assert.equal(calendarEmptyReason({ ...CAL, cancelled: true }), "This order is cancelled, so there is nothing to add.");
  assert.equal(calendarEmptyReason({ events: [{ ...CAL.events[0], past: false }] }), null);
});

import { recurringTipNote, recurringTipIssue, planActions, recurringTipThisOrderHint } from "./orderExtras.js";

test("recurring tip note follows where the change applies", () => {
  assert.match(recurringTipNote(), /^Goes to your laundry shop with every recurring order/);
  assert.match(recurringTipNote({ appliesTo: "this_and_next", canLowerTipForThisOrder: false }), /can go up but not down\.$/);
  assert.equal(
    recurringTipNote({ appliesTo: "next", reason: "invoiced", bookingStatusId: 11 }),
    'This order is already invoiced, so the new tip starts from your next order. To tip this order, use "Add extra tip" after delivery.'
  );
  assert.equal(recurringTipNote({ appliesTo: "next", bookingStatusId: 19 }), "This order is closed, so the new tip starts from your next order.");
  assert.equal(recurringTipThisOrderHint({ appliesTo: "next", bookingStatusId: 17 }), 'To tip this order, use "Add extra tip".');
});

test("recurring tip £0–£100", () => {
  assert.equal(recurringTipIssue(0), null);
  assert.equal(recurringTipIssue(100), null);
  assert.equal(recurringTipIssue(""), "Enter an amount from £0 to £100");
  assert.equal(recurringTipIssue(100.5), "Enter an amount from £0 to £100");
});

test("plan buttons: cash plan paused for unpaid fees only offers switch to card", () => {
  const cashPaused = { status: "paused", paymentType: "cash", canResume: true, canResumeWithCash: false, pausedForUnpaidFees: true, canCancel: true };
  assert.deepEqual(planActions(cashPaused), { pause: false, resume: false, switchToCard: true, cancel: true, tip: false });
  const active = { status: "active", paymentType: "card", canPause: true, canCancel: true, canChangeTip: true };
  assert.deepEqual(planActions(active), { pause: true, resume: false, switchToCard: false, cancel: true, tip: true });
});
