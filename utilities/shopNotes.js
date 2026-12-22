/*
 * The shop's notes on an order (GET customer/bookingDetailsById, customerSelectedServices[]):
 *  - one per service line (`serviceLines[].instructions`), with or without add-ons;
 *  - one per add-on (`addOns[].instructions`).
 * Older servers send neither; anything blank or malformed is ignored.
 */

/** A note as text: trimmed, "" when blank or not text-like. */
export function noteText(value) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string" && typeof value !== "number") return "";
  return String(value).replace(/\r\n?/g, "\n").trim();
}

/** The shop's note for an add-on, "" when none. */
export function addOnNote(addOn) {
  return noteText(addOn?.instructions ?? addOn?.instruction);
}

/**
 * The shop's notes for one service row, in line order. A service split into several lines says
 * which line each note is for ("Line 2 · 1 item: …"); a single line gives the note as written.
 */
export function shopLineNotes(service) {
  const raw = Array.isArray(service?.serviceLines) ? service.serviceLines : [];
  const lines = raw
    .filter((l) => l && typeof l === "object")
    .map((l, i) => {
      const num = Number.parseInt(l.lineNum, 10);
      const items = Number.parseInt(l.items, 10);
      return {
        lineNum: Number.isFinite(num) && num > 0 ? num : i + 1,
        items: Number.isFinite(items) && items > 0 ? items : null,
        note: noteText(l.instructions ?? l.instruction ?? l.note),
      };
    })
    .sort((a, b) => a.lineNum - b.lineNum);
  const split = lines.length > 1;
  return lines
    .filter((l) => l.note)
    .map((l) => {
      if (!split) return l.note;
      const count = l.items ? ` · ${l.items} ${l.items === 1 ? "item" : "items"}` : "";
      return `Line ${l.lineNum}${count}: ${l.note}`;
    });
}
