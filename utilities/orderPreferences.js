/**
 * The preferences a customer chose for one service of a placed order, grouped for the order
 * details: each option that has its own settings (a wash type) is a block with its
 * temperature / detergent and note; single choices are plain label/value rows.
 * Same shape as groupServicePrefs (utilities/serviceChips.js), from the order API's rows.
 *
 * The lines carry the preferences until the shop makes the invoice (its items replace them);
 * after that they come from customerDeclaredServices, the booking as the customer made it.
 */

const text = (v) => String(v == null ? "" : v).trim();
// "Wash Tempreture" (backend spelling) -> "Temperature"
const tidy = (l) => text(l).replace(/^wash\s+(?=temp)/i, "").replace(/tempreture/i, "Temperature");
// "Mixed Wash (£19.50 / 6kg)" -> title "Mixed Wash", detail "£19.50 / 6kg"
const split = (v) => {
  const m = text(v).match(/^(.*?)\s*\((.*)\)\s*$/);
  return m && m[1] ? { title: m[1], detail: m[2] } : { title: text(v) };
};
const prefsOf = (lines) =>
  (Array.isArray(lines) ? lines : []).flatMap((l) =>
    Array.isArray(l?.selectedServicePreferences) ? l.selectedServicePreferences : []
  );
const sameService = (serviceId) => (l) =>
  serviceId != null && l?.serviceId != null && Number(l.serviceId) === Number(serviceId);

/** @returns {Array<{title: string, detail?: string, rows: Array<{label: string, value: string}>, note?: string}>} */
export function groupOrderPreferences(prefs) {
  // the API gives them in any order: show them as they were chosen
  const chosen = [...(Array.isArray(prefs) ? prefs : [])].sort((a, b) => (Number(a?.id) || 0) - (Number(b?.id) || 0));
  const list = chosen.map((p) => ({
    valueId: p?.preferenceValueId ?? null,
    parentId: p?.parentPreferenceValueId ?? null,
    label: tidy(p?.preferenceType?.name) || "Preference",
    value: text(p?.preferenceValue?.value),
    note: text(p?.preferenceInstruction),
  }));
  const top = list.filter((p) => p.parentId == null);
  const blocks = [];
  const rows = []; // single choices, several ticks of one list on one row
  const byId = new Map();
  const addRow = (label, value) => {
    const row = rows.find((r) => r.label === label);
    if (!row) rows.push({ label, value });
    else if (!row.value.split(", ").includes(value)) row.value += `, ${value}`;
  };

  for (const p of top) {
    const hasOwn = p.note || list.some((c) => c.parentId != null && String(c.parentId) === String(p.valueId));
    if (p.value && hasOwn) {
      const block = { ...split(p.value), rows: [] };
      if (p.note) block.note = p.note;
      blocks.push(block);
      byId.set(String(p.valueId), block);
    } else if (p.value) addRow(p.label, p.value);
    else if (p.note) addRow("Note", p.note);
  }
  for (const c of list.filter((p) => p.parentId != null)) {
    const block = byId.get(String(c.parentId));
    if (!block) {
      if (c.value) addRow(c.label, c.value);
      continue;
    }
    if (c.value) block.rows.push({ label: c.label, value: c.value });
    if (c.note && !block.note) block.note = c.note;
  }
  return rows.length ? [...blocks, { title: "", rows }] : blocks;
}

/**
 * @param {{ lines: Array, declared?: Array, serviceId: number }} args the service's lines on
 *   the order, and the booking's customerDeclaredServices
 * @returns {{ groups: Array, instructions: string }}
 */
export function orderServicePreferences({ lines, declared, serviceId }) {
  const own = (Array.isArray(declared) ? declared : []).filter(sameService(serviceId));
  const live = prefsOf(lines);
  const note = [...(Array.isArray(lines) ? lines : []), ...own].map((l) => text(l?.serviceInstruction)).find(Boolean);
  return { groups: groupOrderPreferences(live.length ? live : prefsOf(own)), instructions: note || "" };
}
