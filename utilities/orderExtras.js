/*
 * Pure rules for the after-delivery actions on an order (same as the customer app):
 *  - Rate your order (stars, reasons by sentiment, "Other" needs a note)
 *  - Add an extra tip (presets, £1–£200, one extra tip per order)
 *  - Add to calendar (pickup / delivery events → Google Calendar link or an .ics file)
 * No React and no fetch here, so node:test can cover it (orderExtras.test.mjs).
 */

/* ---------- order state ---------- */

const COMPLETED_STATUS_IDS = new Set([16, 17]);

/** Completed (or the older "Delivered" 16), the same test the app uses. */
export function isOrderCompleted(order) {
  const id = Number(order?.bookingStatusId ?? order?.bookingStatus?.id);
  if (COMPLETED_STATUS_IDS.has(id)) return true;
  return String(order?.bookingStatus?.title || "").trim().toLowerCase() === "completed";
}

/* ---------- Rate your order ---------- */

export const REVIEW_ISSUES = {
  noRating: "Select a star rating",
  noReason: "Choose at least one reason",
  otherTextMissing: 'Tell us more about your "Other" reason',
};

/** Reasons shown for a star rating: 1–2 negative, 4–5 positive, 3 all of them. */
export function reasonsForRating(rating, codes) {
  const list = Array.isArray(codes) ? codes : [];
  const r = Number(rating) || 0;
  if (r <= 0) return [];
  if (r <= 2) return list.filter((c) => c.sentiment === "negative");
  if (r >= 4) return list.filter((c) => c.sentiment === "positive");
  return list.slice();
}

/** Heading over the reason chips. */
export function reasonsHeading(rating) {
  const r = Number(rating) || 0;
  if (r <= 2) return "What went wrong?";
  if (r >= 4) return "What went well?";
  return "What stood out?";
}

/** Keep only selected reasons that are still on offer for this rating. */
export function keepVisibleReasons(selectedIds, rating, codes) {
  const visible = new Set(reasonsForRating(rating, codes).map((c) => c.id));
  return (selectedIds || []).filter((id) => visible.has(id));
}

/** The first problem with a review draft, or null when it can be sent. */
export function reviewDraftIssue({ rating, reasonIds, codes, otherTexts }) {
  const r = Number(rating) || 0;
  if (r < 1 || r > 5) return "noRating";
  const ids = reasonIds || [];
  if (!ids.length) return "noReason";
  const otherIds = new Set((codes || []).filter((c) => c.isOther === true || c.isOther === 1).map((c) => c.id));
  for (const id of ids) {
    if (otherIds.has(id) && !String(otherTexts?.[id] ?? "").trim()) return "otherTextMissing";
  }
  return null;
}

/** POST /customer/shopReviews body, exactly as the app sends it. */
export function reviewRequestBody({ bookingId, rating, reasonIds, comment, otherTexts }) {
  const body = { bookingId: Number(bookingId), rating: Number(rating), reasonCodeIds: [...(reasonIds || [])] };
  const c = String(comment ?? "").trim();
  if (c) body.comment = c;
  const others = {};
  for (const id of reasonIds || []) {
    const t = otherTexts?.[id];
    if (t != null && String(t).trim()) others[String(id)] = String(t).trim();
  }
  if (Object.keys(others).length) body.otherTexts = others;
  return body;
}

/* ---------- Extra tip ---------- */

export const EXTRA_TIP_PRESETS = [2, 5, 10];
export const EXTRA_TIP_DEFAULT = 5;
export const EXTRA_TIP_MIN = 1; // backend extraTipService MIN_TIP
export const EXTRA_TIP_MAX = 200; // backend extraTipService MAX_TIP

export function money(symbol, amount, digits = 2) {
  const n = Number(amount) || 0;
  return `${symbol || ""}${n.toFixed(digits)}`;
}

/** null when the amount can be sent, else the message the app shows. */
export function extraTipIssue(amount, symbol = "£") {
  const n = Number(amount);
  if (!Number.isFinite(n) || n < EXTRA_TIP_MIN || n > EXTRA_TIP_MAX) {
    return `Enter an amount between ${money(symbol, EXTRA_TIP_MIN, 0)} and ${money(symbol, EXTRA_TIP_MAX, 0)}`;
  }
  return null;
}

/** Parse a typed custom tip ("7", "7.5", "£7.50"); NaN when it is not a number. */
export function parseTipInput(text) {
  const cleaned = String(text ?? "").replace(/[^0-9.]/g, "");
  if (!cleaned || (cleaned.match(/\./g) || []).length > 1) return NaN;
  return Math.round(Number(cleaned) * 100) / 100;
}

/* ---------- Add to calendar ---------- */

function icsStamp(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function icsEscape(text) {
  return String(text ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

// RFC 5545: lines over 75 octets continue on the next line after a space.
function icsFold(line) {
  const out = [];
  let rest = line;
  while (rest.length > 74) {
    out.push(rest.slice(0, 74));
    rest = ` ${rest.slice(74)}`;
  }
  out.push(rest);
  return out.join("\r\n");
}

/** A calendar file for some of an order's events (GET /customer/bookings/:id/calendar). */
export function buildIcs(events, { now = new Date() } = {}) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Just Dry Cleans//Orders//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
  for (const e of events || []) {
    const start = icsStamp(e.start);
    const end = icsStamp(e.end);
    if (!start || !end) continue;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.id}`,
      `DTSTAMP:${icsStamp(now)}`,
      `DTSTART:${start}`,
      `DTEND:${end}`,
      `SUMMARY:${icsEscape(e.title)}`,
      `DESCRIPTION:${icsEscape(e.description)}`
    );
    if (e.location) lines.push(`LOCATION:${icsEscape(e.location)}`);
    const alarm = Number(e.alarmMinutes);
    if (Number.isFinite(alarm) && alarm > 0) {
      lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsEscape(e.title)}`, `TRIGGER:-PT${Math.round(alarm)}M`, "END:VALARM");
    }
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(icsFold).join("\r\n") + "\r\n";
}

/** "Add to Google Calendar" link for one event. */
export function googleCalendarUrl(e) {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: e.title || "",
    dates: `${icsStamp(e.start)}/${icsStamp(e.end)}`,
    details: e.description || "",
    location: e.location || "",
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/** Events still to come (the backend marks finished ones `past`). */
export function upcomingEvents(calendar) {
  return (calendar?.events || []).filter((e) => !e.past);
}

/** Why there is nothing to add, or null. */
export function calendarEmptyReason(calendar) {
  if (calendar?.cancelled) return "This order is cancelled, so there is nothing to add.";
  if (!upcomingEvents(calendar).length) return "Pickup and delivery for this order are already over.";
  return null;
}

/** "Thu 10 Sep, 09:00–11:00" in the order's zone. */
export function eventWhen(e, timeZone) {
  const d = new Date(e.start);
  if (Number.isNaN(d.getTime())) return e.zoneWindow || "";
  let day = "";
  try {
    day = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: timeZone || undefined }).format(d);
  } catch {
    day = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" }).format(d);
  }
  return e.zoneWindow ? `${day}, ${e.zoneWindow}` : day;
}

/* ---------- Recurring service: tip on each order ---------- */

export const RECURRING_TIP_PRESETS = [0, 1, 2, 3, 5];
export const RECURRING_TIP_MAX = 100; // backend recurringTipService MAX_TIP

const isDeliveredStatus = (id) => id === 16 || id === 17;
const isTerminalStatus = (id) => id === 19 || id === 21;

/** Under the line when a change does not reach this order: how to tip it. */
export function recurringTipThisOrderHint({ appliesTo, bookingStatusId } = {}) {
  const id = Number(bookingStatusId);
  if (appliesTo !== "next" || isTerminalStatus(id)) return null;
  return isDeliveredStatus(id) ? 'To tip this order, use "Add extra tip".' : 'To tip this order, use "Add extra tip" after delivery.';
}

/** What a tip change does (plan's tipAppliesTo / tipScopeReason); no appliesTo = the plans list. */
export function recurringTipNote({ appliesTo, reason, canLowerTipForThisOrder = true, bookingStatusId } = {}) {
  if (appliesTo === "this_and_next") {
    const noLower = canLowerTipForThisOrder ? "" : " Your card is already charged for this order, so its tip can go up but not down.";
    return `Goes to your laundry shop. This order (if not invoiced yet) and every next order get it.${noLower}`;
  }
  if (appliesTo === "next") {
    const why =
      reason === "invoiced" ? "is already invoiced" : reason === "paid" ? "is already paid" : isTerminalStatus(Number(bookingStatusId)) ? "is closed" : "is already delivered";
    const hint = recurringTipThisOrderHint({ appliesTo, bookingStatusId });
    return `This order ${why}, so the new tip starts from your next order.${hint ? ` ${hint}` : ""}`;
  }
  return "Goes to your laundry shop with every recurring order. Orders not invoiced or paid yet are updated too.";
}

/** null when the recurring tip can be saved. */
export function recurringTipIssue(amount, symbol = "£") {
  const n = Number(amount);
  if (amount === "" || amount == null || !Number.isFinite(n) || n < 0 || n > RECURRING_TIP_MAX) {
    return `Enter an amount from ${money(symbol, 0, 0)} to ${money(symbol, RECURRING_TIP_MAX, 0)}`;
  }
  return null;
}

/** A paused cash plan that can't resume as cash: only "Switch to card and resume". */
export function planResumeNeedsCard(plan) {
  return String(plan?.paymentType || "").toLowerCase() === "cash" && plan?.canResumeWithCash === false;
}

/** Which plan buttons to show, the app's rules. */
export function planActions(plan) {
  const needsCard = planResumeNeedsCard(plan);
  const paused = plan?.status === "paused";
  return {
    pause: Boolean(plan?.canPause),
    resume: Boolean(plan?.canResume) && !needsCard,
    switchToCard: paused && (Boolean(plan?.pausedForUnpaidFees) || needsCard),
    cancel: Boolean(plan?.canCancel),
    tip: Boolean(plan?.canChangeTip),
  };
}
