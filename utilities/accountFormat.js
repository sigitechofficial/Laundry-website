/*
 * Display helpers for the profile tabs Payment methods, Credit & cashback and
 * Unpaid fees (components/chunks/PaymentMethods.jsx, CreditCashback.jsx,
 * UnpaidFees.jsx). Pure functions, tested in accountFormat.test.mjs.
 *
 * Wording and rules follow the customer app (lib/modules/profile_module).
 */

const clean = (v) => (v == null ? "" : String(v).trim());

/**
 * A currency as the API states it: ISO code and/or symbol. Never guessed:
 * unknown formats as the bare number, a code without a symbol as "CHF 12.50".
 */
export function currencyOf(code, symbol) {
  return { code: clean(code).toUpperCase(), symbol: clean(symbol) };
}

/** "£12.50", "CHF 12.50", "12.50"; negative keeps its sign in front: "-£12.50". */
export function formatMoney(amount, currency = {}) {
  const n = Number(amount);
  const value = Number.isFinite(n) ? n : 0;
  const digits = Math.abs(value).toFixed(2);
  const negative = value < 0 && Number(digits) !== 0;
  const mark = currency?.symbol || currency?.code || "";
  const prefix = mark && /\p{L}$/u.test(mark) ? `${mark} ` : mark;
  return `${negative ? "-" : ""}${prefix}${digits}`;
}

/** "9 Dec 2026"; "" for a missing or bad date. */
export function formatDate(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/* ---------- payment methods ---------- */

/** Badge text: VISA / MC / AMEX / DISC / CARD, else the first 4 letters. */
export function cardBrandShort(brand) {
  const b = clean(brand).toLowerCase();
  if (b.includes("visa")) return "VISA";
  if (b.includes("master")) return "MC";
  if (b.includes("amex") || b.includes("american")) return "AMEX";
  if (b.includes("discover")) return "DISC";
  if (!b) return "CARD";
  return b.slice(0, 4).toUpperCase();
}

/** "Visa", "Mastercard"; "Card" when unknown. */
export function cardBrandLabel(brand) {
  const b = clean(brand);
  if (!b) return "Card";
  return b[0].toUpperCase() + b.slice(1);
}

/** "•••• 4242"; "••••" without digits. */
export function cardMasked(last4) {
  const d = clean(last4);
  return d ? `•••• ${d}` : "••••";
}

/** "11/30"; "" when month or year is missing. */
export function cardExpiry(expMonth, expYear) {
  if (expMonth == null || expYear == null || expMonth === "" || expYear === "") return "";
  return `${String(expMonth).padStart(2, "0")}/${String(expYear).slice(-2)}`;
}

/** The list from GET customer/payment-methods: active card first, then the rest in API order. */
export function orderCards(data) {
  const cards = Array.isArray(data?.cards) ? data.cards.filter((c) => c?.paymentMethodId) : [];
  const active = data?.defaultPaymentMethodId || null;
  return cards
    .map((c, i) => ({ ...c, isDefault: Boolean(c.isDefault || (active && c.paymentMethodId === active)), _i: i }))
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a._i - b._i)
    .map(({ _i, ...c }) => c);
}

/* ---------- credit & cashback ---------- */

const ENTRY_TITLE = {
  EARN: "Cashback",
  RESTORE: "Credit returned",
  ADJUST: "Adjustment",
  SPEND: "Used on order",
  REVERSE: "Cashback taken back",
  EXPIRE: "Expired",
};

/** One balance from GET customer/credit (top level or one of `balances`). */
function parseBalance(json) {
  const soon = json?.expiringSoon;
  return {
    currency: currencyOf(json?.currency, json?.currencySymbol),
    balance: Number(json?.balance) || 0,
    held: Number(json?.held) || 0,
    expiringAmount: soon && typeof soon === "object" ? Number(soon.amount) || 0 : null,
    expiringAt: soon && typeof soon === "object" ? soon.expiresAt || null : null,
  };
}

const isEmptyBalance = (b) => b.balance <= 0.004 && b.held <= 0.004;

/**
 * GET customer/credit `data` -> what the Credit tab shows. The top level is the
 * spendable currency; `others` is credit held in other currencies (never added in).
 */
export function parseCredit(data) {
  const spendable = parseBalance(data || {});
  const balances = Array.isArray(data?.balances) ? data.balances.map(parseBalance) : [];
  const known = [spendable, ...balances].map((b) => b.currency).filter((c) => c.code);
  const entryCurrency = (code) => {
    const c = clean(code).toUpperCase();
    return known.find((k) => k.code === c) || currencyOf(c, "");
  };
  const history = data?.history || {};
  return {
    spendable,
    others: balances.filter((b) => b.currency.code !== spendable.currency.code && !isEmptyBalance(b)),
    expiryDays: Number.isFinite(Number(data?.expiryDays)) && Number(data?.expiryDays) > 0 ? Number(data.expiryDays) : null,
    howItWorks: clean(data?.howItWorks) || "Cashback is added after delivery and used automatically on your next invoice.",
    total: Number(history.total) || 0,
    page: Number(history.page) || 1,
    entries: (Array.isArray(history.entries) ? history.entries : []).map((e) => creditEntry(e, entryCurrency(e?.currency))),
  };
}

function creditEntry(e, currency) {
  const amount = Number(e?.amount) || 0;
  const held = e?.type === "SPEND" && e?.status === "HELD";
  return {
    id: e?.id,
    type: clean(e?.type),
    title: clean(e?.title) || ENTRY_TITLE[e?.type] || "Credit",
    description: clean(e?.description) || null,
    date: formatDate(e?.createdAt),
    amountText: `${amount > 0 ? "+" : "-"}${formatMoney(Math.abs(amount), currency)}`,
    tone: held ? "muted" : amount > 0 ? "plus" : "minus",
  };
}

/** Second line under the balance: what expires soon, or how long credit lasts. */
export function expiryLine(credit) {
  const s = credit?.spendable;
  if (s?.expiringAmount != null && s?.expiringAt) {
    return `${formatMoney(s.expiringAmount, s.currency)} expires on ${formatDate(s.expiringAt)}`;
  }
  if (credit?.expiryDays) return `Credit lasts ${credit.expiryDays} days from when you earn it`;
  return null;
}

/** "Also €3.00 credit, used only on invoices in EUR (€1.00 is being used …; €2.00 expires on …)". */
export function otherBalanceLine(b) {
  const where = b.currency.code || "its own currency";
  const notes = [];
  if (b.held > 0.004) notes.push(`${formatMoney(b.held, b.currency)} is being used on an order that is not paid yet`);
  if (b.expiringAmount != null && b.expiringAt) notes.push(`${formatMoney(b.expiringAmount, b.currency)} expires on ${formatDate(b.expiringAt)}`);
  const line = `Also ${formatMoney(b.balance, b.currency)} credit, used only on invoices in ${where}`;
  return notes.length ? `${line} (${notes.join("; ")})` : line;
}

/** Joins a page of history onto what is already shown, without repeating an entry. */
export function mergeEntries(shown, more) {
  const seen = new Set(shown.map((e) => e.id));
  return [...shown, ...more.filter((e) => !seen.has(e.id))];
}

/* ---------- unpaid fees ---------- */

const FEE_TITLE = {
  cancellation: "Cancellation fee",
  no_show: "No-show fee",
  reschedule: "Reschedule fee",
  storage: "Storage fee",
};

/** GET customer/outstandingFees `data` -> what the Unpaid fees tab shows. */
export function parseFees(data) {
  const currency = currencyOf(data?.currency, data?.currencySymbol);
  const feeCurrency = (code) => {
    const c = clean(code).toUpperCase();
    return c && c !== currency.code ? currencyOf(c, "") : currency;
  };
  const items = (Array.isArray(data?.items) ? data.items : []).map((f) => ({
    id: f?.id,
    feeType: clean(f?.feeType),
    title: clean(f?.feeTypeLabel) || FEE_TITLE[f?.feeType] || "Fee",
    reason: clean(f?.reason),
    details: [
      f?.sourceOrderTrackId ? `Order #${f.sourceOrderTrackId}` : null,
      clean(f?.sourceShopName) || null,
      formatDate(f?.createdAt) || null,
    ]
      .filter(Boolean)
      .join(" · "),
    amountText: formatMoney(f?.amount, feeCurrency(f?.currency)),
  }));
  const total = Number(data?.total) || 0;
  const threshold = Number(data?.blockThreshold);
  return {
    currency,
    total,
    totalText: formatMoney(total, currency),
    owed: total > 0.004,
    orderCount: Number(data?.orderCount) || 0,
    cashBlocked: Boolean(data?.cashBlocked),
    // 0 = cash is never blocked (the "How it works" line about it is then left out);
    // not sent at all = the default of 2, as in the app.
    blockThreshold: data?.blockThreshold == null ? 2 : Number.isFinite(threshold) && threshold > 0 ? threshold : null,
    items,
  };
}

/** Line under the total in the Unpaid fees card. */
export function feesSummary(fees) {
  if (!fees?.owed) return "You have no unpaid fees.";
  const n = fees.orderCount;
  return n > 0
    ? `From ${n} earlier ${n === 1 ? "order" : "orders"}. This will be added to your next order's bill.`
    : "This will be added to your next order's bill.";
}
