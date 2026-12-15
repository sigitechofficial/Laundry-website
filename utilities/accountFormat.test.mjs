// node --test utilities/accountFormat.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  cardBrandLabel,
  cardBrandShort,
  cardExpiry,
  cardMasked,
  currencyOf,
  expiryLine,
  feesSummary,
  formatMoney,
  mergeEntries,
  orderCards,
  otherBalanceLine,
  parseCredit,
  parseFees,
} from "./accountFormat.js";

test("formatMoney uses the stated currency only", () => {
  assert.equal(formatMoney(12.5, currencyOf("GBP", "£")), "£12.50");
  assert.equal(formatMoney(12.5, currencyOf("chf", "")), "CHF 12.50");
  assert.equal(formatMoney(12.5, {}), "12.50");
  assert.equal(formatMoney(-2.4, currencyOf("GBP", "£")), "-£2.40");
  assert.equal(formatMoney(-0.001, currencyOf("GBP", "£")), "£0.00");
  assert.equal(formatMoney("x", currencyOf("GBP", "£")), "£0.00");
});

test("card labels", () => {
  assert.equal(cardBrandShort("visa"), "VISA");
  assert.equal(cardBrandShort("mastercard"), "MC");
  assert.equal(cardBrandShort("American Express"), "AMEX");
  assert.equal(cardBrandShort("unionpay"), "UNIO");
  assert.equal(cardBrandShort(null), "CARD");
  assert.equal(cardBrandLabel("visa"), "Visa");
  assert.equal(cardBrandLabel(""), "Card");
  assert.equal(cardMasked("4242"), "•••• 4242");
  assert.equal(cardMasked(null), "••••");
  assert.equal(cardExpiry(3, 2030), "03/30");
  assert.equal(cardExpiry(null, 2030), "");
});

test("orderCards puts the active card first and keeps one active", () => {
  const cards = orderCards({
    defaultPaymentMethodId: "pm_b",
    cards: [
      { paymentMethodId: "pm_a", isDefault: false },
      { paymentMethodId: "pm_b", isDefault: false },
      { paymentMethodId: "pm_c", isDefault: false },
      { brand: "visa" },
    ],
  });
  assert.deepEqual(cards.map((c) => c.paymentMethodId), ["pm_b", "pm_a", "pm_c"]);
  assert.deepEqual(cards.map((c) => c.isDefault), [true, false, false]);
  assert.deepEqual(orderCards(null), []);
});

test("parseCredit: balance, other currencies, history", () => {
  const c = parseCredit({
    currency: "GBP",
    currencySymbol: "£",
    balance: 7.5,
    held: 1,
    expiringSoon: { amount: 2, expiresAt: "2027-01-01T10:00:00Z" },
    balances: [
      { currency: "GBP", currencySymbol: "£", balance: 7.5, held: 1 },
      { currency: "EUR", currencySymbol: "€", balance: 3, held: 0 },
      { currency: "USD", currencySymbol: "$", balance: 0, held: 0 },
    ],
    expiryDays: 365,
    history: {
      total: 3,
      entries: [
        { id: 1, type: "EARN", status: "POSTED", title: "Cashback", amount: 2.4, currency: "GBP", createdAt: "2026-10-15T07:06:14Z" },
        { id: 2, type: "SPEND", status: "HELD", title: "Held for order", amount: -1, currency: "GBP" },
        { id: 3, type: "EXPIRE", status: "POSTED", amount: -1, currency: "EUR" },
      ],
    },
  });
  assert.equal(c.spendable.balance, 7.5);
  assert.equal(c.others.length, 1);
  assert.equal(c.others[0].currency.code, "EUR");
  assert.equal(otherBalanceLine(c.others[0]), "Also €3.00 credit, used only on invoices in EUR");
  assert.equal(expiryLine(c), "£2.00 expires on 1 Jan 2027");
  assert.equal(c.entries[0].amountText, "+£2.40");
  assert.equal(c.entries[0].tone, "plus");
  assert.equal(c.entries[0].date, "15 Oct 2026");
  assert.equal(c.entries[1].tone, "muted");
  assert.equal(c.entries[2].title, "Expired");
  assert.equal(c.entries[2].amountText, "-€1.00");
  assert.equal(c.total, 3);
});

test("expiryLine falls back on how long credit lasts", () => {
  assert.equal(expiryLine(parseCredit({ currency: "GBP", currencySymbol: "£", expiryDays: 365 })), "Credit lasts 365 days from when you earn it");
  assert.equal(expiryLine(parseCredit({ currency: "GBP", expiryDays: null })), null);
});

test("mergeEntries skips entries already shown", () => {
  assert.deepEqual(mergeEntries([{ id: 1 }, { id: 2 }], [{ id: 2 }, { id: 3 }]).map((e) => e.id), [1, 2, 3]);
});

test("parseFees: total, rows and summary", () => {
  const f = parseFees({
    currency: "GBP",
    currencySymbol: "£",
    total: 13,
    orderCount: 2,
    cashBlocked: true,
    blockThreshold: 2,
    items: [
      { id: 1, feeType: "cancellation", feeTypeLabel: "Cancellation fee", amount: 8, currency: "GBP", reason: "Cancelled late", sourceOrderTrackId: "SP742", sourceShopName: "Shop A", createdAt: "2026-12-04T09:00:00Z" },
      { id: 2, feeType: "no_show", amount: 5, currency: "GBP" },
    ],
  });
  assert.equal(f.totalText, "£13.00");
  assert.equal(f.owed, true);
  assert.equal(f.items[0].details, "Order #SP742 · Shop A · 4 Dec 2026");
  assert.equal(f.items[1].title, "No-show fee");
  assert.equal(f.items[1].amountText, "£5.00");
  assert.equal(feesSummary(f), "From 2 earlier orders. This will be added to your next order's bill.");
  assert.equal(feesSummary(parseFees({ total: 0 })), "You have no unpaid fees.");
  assert.equal(parseFees({}).blockThreshold, 2);
  assert.equal(parseFees({ blockThreshold: 0 }).blockThreshold, null);
});
