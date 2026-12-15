/*
 * What the order detail cards show (components/orders/OrderMoneyCards.jsx): refund,
 * failed payment, storage fee, unpaid fees, receipt email. Pure functions, tested in
 * orderCards.test.mjs. Wording and rules follow the customer app (booking_detail_screen).
 */

import { currencyOf, formatMoney } from "./accountFormat.js";

const num = (v) => Number(v) || 0;
const text = (v) => (v == null ? "" : String(v).trim());
const plural = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** Bookings that are over: no card change is offered (as in the app). */
const CLOSED_STATUS = new Set([17, 19, 20, 21]);

/** The booking's currency: from the bill, else from its zone. */
export function orderCurrency(order) {
  const bill = order?.paymentSummary;
  if (bill?.currencySymbol || bill?.currency) return currencyOf(bill.currency, bill.currencySymbol);
  const unit = order?.zone?.currencyUnit;
  return currencyOf(unit?.code ?? unit?.name, unit?.symbol);
}

/** Refund banner; null when nothing was refunded. */
export function refundView(refunds, currency) {
  const history = Array.isArray(refunds?.history) ? refunds.history : [];
  const total = num(refunds?.totalRefunded);
  if (total <= 0.009 && !history.length) return null;
  const amount = formatMoney(total, currency);
  const cash = text(refunds?.latest?.channel).toLowerCase() === "cash";
  return {
    title: refunds?.isFullyRefunded ? "Refund issued" : "Partial refund issued",
    body: cash
      ? `Collect ${amount} cash from the shop or driver.`
      : `${amount} is on its way back to your card. It can take a few working days.`,
    reason: text(refunds?.latest?.reason),
    lines:
      history.length > 1
        ? history.slice(0, 3).map((h) => {
            const why = text(h?.reason);
            const money = formatMoney(num(h?.amount), currency);
            return why ? `${money}: ${why}` : money;
          })
        : [],
  };
}

/** Failed payment, or an order that still needs a card; null when there is nothing to do. */
export function paymentIssueView(order) {
  const issue = order?.paymentIssue;
  if (issue?.paymentFailed) {
    return {
      tone: "danger",
      title: "Payment failed",
      body: text(issue.paymentFailureReason) || "Your card was declined. Please update your payment method to continue.",
      canUpdate: issue.canUpdatePaymentMethod === true,
    };
  }
  if (issue?.canUpdatePaymentMethod && !order?.cardDetails) {
    return {
      tone: "info",
      title: "Payment method",
      body: "No card details available. Add or select a card to retry payment.",
      canUpdate: true,
    };
  }
  return null;
}

/** "Update card" beside the card used: card orders that are still open. */
export function canChangeCard(order) {
  if (text(order?.paymentType).toLowerCase() !== "card" || !order?.cardDetails) return false;
  return order?.paymentIssue?.canUpdatePaymentMethod === true || !CLOSED_STATUS.has(Number(order?.bookingStatusId));
}

/** Storage fee after a missed delivery (paymentSummary.storageFee); null when there is none. */
export function storageFeeView(fee, fallbackCurrency) {
  const state = text(fee?.state);
  if (!state || state === "none") return null;
  const currency = fee.currencySymbol || fee.currency ? currencyOf(fee.currency, fee.currencySymbol) : fallbackCurrency;
  const money = (v) => formatMoney(num(v), currency);
  const days = num(fee.chargeableDays);
  const withDays = (v) => (days > 0 ? `${money(v)} (${plural(days, "day")})` : money(v));
  const rate = `${money(fee.dailyFee)} a day${num(fee.maxFee) > 0.004 ? ` (at most ${money(fee.maxFee)})` : ""}`;
  const growth = !fee.accruing
    ? ""
    : fee.capped
      ? " It has reached the maximum and will not go up any more."
      : num(fee.dailyFee) > 0.004
        ? ` It goes up by ${money(fee.dailyFee)} a day until your order is delivered.`
        : "";
  const total = num(fee.totalSoFar);
  const or = (v) => (num(v) > 0.004 ? num(v) : total);

  switch (state) {
    case "free_period": {
      const until = fee.feeStartsAt ? new Date(fee.feeStartsAt) : null;
      const when =
        until && !Number.isNaN(until.getTime())
          ? until.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
          : "";
      return {
        tone: "info",
        title: "Your items are at the shop",
        body: when
          ? `Free storage until ${when}, then ${rate}. Book a delivery slot to avoid a fee.`
          : `Storage is free for ${plural(num(fee.freeDays), "day")}, then ${rate}. Book a delivery slot to avoid a fee.`,
      };
    }
    case "on_bill":
      return { tone: "warn", title: "Storage fee", body: `Storage fee so far ${withDays(or(fee.onThisBill))}, added to this order's bill.${growth}` };
    case "charge_card_when_released":
      return { tone: "warn", title: "Storage fee", body: `Storage fee so far ${withDays(total)}. It will be charged to your card when your order is delivered.${growth}` };
    case "paid":
      return { tone: "good", title: "Storage fee paid", body: `Storage fee of ${withDays(or(fee.paidWithThisOrder))} was paid with this order.` };
    case "unpaid_moved":
      return { tone: "warn", title: "Storage fee not paid", body: `Storage fee of ${withDays(or(fee.movedToNextOrder))} was not paid. It will be added to your next order's bill.` };
    case "waived": {
      const waived = typeof fee.waived === "boolean" ? 0 : num(fee.waived);
      return {
        tone: "good",
        title: "Storage fee waived",
        body: `The storage fee ${waived > 0.004 ? `of ${money(waived)}` : "for this order"} was waived. You do not need to pay it.`,
      };
    }
    default:
      return { tone: "warn", title: "Storage fee", body: total > 0.004 ? `Storage fee so far ${withDays(total)}.` : "Your items are at the shop." };
  }
}

const FEE_TITLE = { cancellation: "Cancellation fee", no_show: "No-show fee", reschedule: "Reschedule fee", storage: "Storage fee" };
const feeTitle = (f) => text(f?.feeTypeLabel) || FEE_TITLE[f?.feeType] || "Fee";

/**
 * Unpaid fees on an order: `earlier` came from older orders and are on this bill,
 * `own` came from this order. Either can be null.
 */
export function orderFeesView(order, currency) {
  const onBill = order?.paymentSummary?.outstandingFees;
  const earlier = (Array.isArray(onBill?.items) ? onBill.items : []).filter((f) => f && f.fromThisOrder !== true);
  const own = (Array.isArray(order?.unpaidFeesFromThisOrder) ? order.unpaidFeesFromThisOrder : []).filter(Boolean);
  return {
    earlier: earlier.length
      ? {
          paid: onBill.collected === true,
          note: onBill.collected === true ? "Paid with this order" : "Included in this bill",
          total: formatMoney(earlier.reduce((sum, f) => sum + num(f.amount), 0), currency),
          lines: earlier.map((f) => ({ title: text(f.reason) || feeTitle(f), amount: formatMoney(num(f.amount), currency) })),
        }
      : null,
    own: own.length
      ? own.map((f) => ({
          title: feeTitle(f),
          detail: text(f.reason),
          amount: formatMoney(num(f.amount), currency),
          status: text(f.statusLabel),
          tone: f.status === "collected" ? "good" : f.status === "waived" ? "muted" : "warn",
          struck: f.status === "waived",
        }))
      : null,
  };
}

/** On-hold button on the order; null when no item was held. */
export function onHoldLabel(onHold) {
  if (!onHold || !(num(onHold.total) > 0 || num(onHold.waitingItems) > 0)) return null;
  return onHold.waiting === true ? "On hold · your reply needed" : "On-hold items (resolved)";
}

/** Opens the customer's own mail app with a short receipt (as the app does); null without an address. */
export function receiptMailto(order, totalText) {
  const email = text(order?.customer?.email);
  if (!email) return null;
  const subject = `Laundry Receipt - Order #${order.orderTrackId}`;
  const body = [
    `Hi ${text(order?.customer?.firstName) || "Customer"},`,
    "",
    "Thank you for your order.",
    `Order ID: ${order.orderTrackId}`,
    `Total: ${totalText}`,
  ].join("\n");
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** Text sent with a cancellation: the chosen reason, and what the customer added. */
export function cancelReasonText(reason, details) {
  return [text(reason), text(details)].filter(Boolean).join(": ");
}

const photoPath = (img) => (typeof img === "string" ? img : text(img?.imageUrl));

/** Repairs and alterations asked for on a service's lines: garment, what to do, note and photos. */
export function repairRows(lines) {
  const rows = new Map();
  for (const line of Array.isArray(lines) ? lines : []) {
    for (const r of Array.isArray(line?.repairItems) ? line.repairItems : []) {
      rows.set(r.id ?? rows.size, {
        garment: text(r.garmentName) || "Garment",
        quantity: num(r.quantity) || 1,
        work: (Array.isArray(r.options) ? r.options : []).map((o) => text(o?.optionName)).filter(Boolean).join(", "),
        note: text(r.instruction),
        photos: (Array.isArray(r.images) ? r.images : []).map(photoPath).filter(Boolean),
      });
    }
  }
  return [...rows.values()];
}
