/** Helpers for the public "Track your order" page (no React, so they are testable). */

/** " #2277–831820 " → "2277-831820" */
export function cleanOrderNumber(value) {
  return String(value || "")
    .replace(/[‐-―−]/g, "-")
    .replace(/[\s#]/g, "");
}

export function isOrderNumber(value) {
  return /^\d{1,12}-\d{4,10}$/.test(cleanOrderNumber(value));
}

/** Day and time of an update in the order's own time zone: { day: "Tue 15 Dec", time: "14:05" }. */
export function stamp(iso, timeZone) {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return { day: "", time: "" };
  const fmt = (opts) => {
    try {
      return new Intl.DateTimeFormat("en-GB", { ...opts, timeZone }).format(d);
    } catch {
      return new Intl.DateTimeFormat("en-GB", opts).format(d);
    }
  };
  return {
    day: fmt({ weekday: "short", day: "numeric", month: "short" }).replace(",", ""),
    time: fmt({ hour: "2-digit", minute: "2-digit", hour12: false }),
  };
}

/** Updates grouped by day, keeping their order (newest first). */
export function groupByDay(timeline, timeZone) {
  const days = [];
  for (const e of timeline || []) {
    const s = stamp(e.at, timeZone);
    const last = days[days.length - 1];
    const item = { ...e, time: s.time };
    if (last && last.day === s.day) last.items.push(item);
    else days.push({ day: s.day, items: [item] });
  }
  return days;
}

export function money(amount, symbol = "") {
  const n = Number(amount);
  return Number.isFinite(n) ? `${symbol}${n.toFixed(2)}` : "";
}
