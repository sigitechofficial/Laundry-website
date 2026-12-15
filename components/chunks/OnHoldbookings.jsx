"use client";

/*
 * Profile → On hold bookings, the same as the customer app's On-Hold Orders screen
 * (cust app lib/modules/profile_module/UI/on_hold_booking/):
 *  - tabs "On-Hold" and "Resolved" (getOnHoldBookingsForCustomer?include=resolved; the
 *    backend flags each order `resolved`);
 *  - an order card each; selecting it loads getOnHoldBookings/:id and opens
 *    "Review On-Hold Items" (components/onhold/OnHoldReview.jsx) or, on the Resolved tab,
 *    "Resolved On-Hold Items" (?include=all, components/onhold/OnHoldResolved.jsx);
 *  - Continue → "Confirm Response" → PATCH updateCustomerResponseForOnHoldBooking with
 *    the app's body (utilities/onHold.js buildRequest), then the list reloads.
 * Calls: utilities/onHoldApi.js. Logic and its tests: utilities/onHold.js, onHold.test.mjs.
 */

import React, { useCallback, useEffect, useState } from "react";
import { addToast } from "@heroui/react";
import ProtoIcon from "../proto/ProtoIcon";
import { cx } from "../ds/cx";
import { BASE_URL } from "../../utilities/URL";
import Dialog from "../ds/Dialog";
import { OrderCardSkeleton } from "../ds/Skeleton";
import { bookingReason, buildRequest, formatMoney, initialReview, parseBooking, parseDetail } from "../../utilities/onHold";
import { fetchOnHoldBookings, fetchOnHoldDetail, sendOnHoldAnswers } from "../../utilities/onHoldApi";
import { ConfirmBody, ReviewBody, reviewReady } from "../onhold/OnHoldReview";
import ResolvedBody from "../onhold/OnHoldResolved";

/* ---------- formatting (the app's card: "Tue 18 Jan", "10:00 - 11:00") ---------- */
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmtDay = (v) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ""));
  const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  return d ? `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}` : "-";
};
const fmtRange = (from, to) => {
  const clean = (t) => (t ? String(t).replace(/:00$/, "") : "");
  if (!from && !to) return "-";
  return `${clean(from)} - ${clean(to)}`;
};
const imgUrl = (p) => (!p ? null : /^https?:|^data:/.test(p) ? p : BASE_URL + String(p).replace(/^\//, ""));

/* ---------- order card (`.ocard.hc`) ---------- */
function Leg({ up, label, date, time, noteLabel, note }) {
  return (
    <div className="py-2.5">
      <div className="flex items-center gap-2.5">
        <span
          className={cx(
            "flex size-[34px] flex-none items-center justify-center rounded-full border-[1.5px]",
            up ? "border-[#C9DAF8] bg-[#EEF4FF] text-jdc-blue" : "border-[#BFE6CF] bg-[#ECF8F1] text-[#1E8E5A]"
          )}
        >
          <span className={cx("flex", up ? "rotate-90" : "-rotate-90")}>
            <ProtoIcon name="back" size={16} />
          </span>
        </span>
        <div className="min-w-0 leading-[1.25]">
          <p className="m-0 flex flex-wrap items-baseline gap-x-2">
            <span className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-jdc-muted">{label}</span>
            <span className="text-[12px] text-jdc-muted">{time}</span>
          </p>
          <p className="m-0 text-[14.5px] font-bold text-jdc-navy">{date}</p>
        </div>
      </div>
      <div className="mt-2.5 rounded-xl border border-jdc-line bg-[#F7F8FA] px-3.5 py-3">
        <p className="m-0 text-[12px] font-semibold text-jdc-muted">{noteLabel}</p>
        <p className="m-0 mt-1.5 text-[14px] leading-normal text-jdc-navy">{note || "-"}</p>
      </div>
    </div>
  );
}

function HoldCard({ b, resolved, busy, onOpen }) {
  const count = b.confirmations.length;
  return (
    <button
      type="button"
      onClick={() => onOpen(b)}
      disabled={busy}
      aria-busy={busy}
      className="block w-full cursor-pointer overflow-hidden rounded-[18px] border border-jdc-line bg-white p-0 text-left transition-colors hover:border-[#C5CEDD] focus-visible:outline focus-visible:outline-2 focus-visible:outline-jdc-blue disabled:cursor-wait"
    >
      <div className="flex items-center gap-2 border-b border-jdc-line px-3.5 py-3">
        <span className="min-w-0 flex-1 truncate text-[14.5px] font-bold text-jdc-navy">Order ID: {b.orderTrackId || "N/A"}</span>
        <span
          className={cx(
            "inline-flex h-6 flex-none items-center rounded-full px-2.5 text-[11px] font-bold uppercase tracking-[0.06em]",
            resolved ? "bg-[#E7F6EE] text-[#1E8E5A]" : "bg-jdc-blue-tint text-jdc-blue"
          )}
        >
          {resolved ? "Resolved" : "On-Hold"}
        </span>
      </div>
      <div className="px-3.5 pb-1 pt-3.5">
        <div className="flex items-center gap-3">
          <span className="flex size-10 flex-none items-center justify-center rounded-xl border border-jdc-line bg-[#F1F3F7] text-jdc-navy">
            <ProtoIcon name="ntWarn" size={18} />
          </span>
          <span className="line-clamp-3 min-w-0 flex-1 text-[14.5px] font-bold text-jdc-navy">{bookingReason(b)}</span>
          <span className="flex-none whitespace-nowrap text-[14.5px] font-bold text-jdc-navy">Est {formatMoney(b.currency, b.orderAmount)}</span>
        </div>
        <div className="mt-1">
          <Leg
            up
            label="Pick up"
            date={fmtDay(b.collectionDate)}
            time={fmtRange(b.collectionTimeFrom, b.collectionTimeTo)}
            noteLabel="Pickup instructions"
            note={b.driverInstructionOptions}
          />
          <div className="h-px bg-jdc-line" />
          <Leg
            label="Drop off"
            date={fmtDay(b.deliveryDate)}
            time={fmtRange(b.deliveryTimeFrom, b.deliveryTimeTo)}
            noteLabel="Drop-off instructions"
            note={b.driverInstructionOptions1}
          />
        </div>
      </div>
      {count > 0 ? (
        <div className="flex items-start gap-2 border-t border-jdc-line bg-[#F7F8FA] px-3.5 py-[11px]">
          <span className="mt-px flex flex-none text-jdc-muted">
            <ProtoIcon name="note" size={16} />
          </span>
          <span className="grid gap-0.5">
            <span className="text-[13px] font-semibold text-jdc-navy">
              {resolved
                ? `${count} ${count === 1 ? "item" : "items"} on hold · resolved`
                : `${count} ${count === 1 ? "item needs" : "items need"} your reply`}
            </span>
            <span className="text-[12.5px] text-jdc-muted">
              {busy
                ? "Loading…"
                : resolved
                  ? "Select to see what was decided for each item."
                  : "Select to choose clean it or don't clean it for each item."}
            </span>
          </span>
        </div>
      ) : null}
    </button>
  );
}

function Empty({ text }) {
  return (
    <div className="grid justify-items-center gap-2.5 rounded-[18px] border border-dashed border-jdc-line bg-white px-4 py-9 text-center">
      <span className="flex size-[52px] items-center justify-center rounded-[14px] bg-[#F1F3F7] text-jdc-navy">
        <ProtoIcon name="check" size={24} />
      </span>
      <p className="m-0 font-display text-[17px] font-bold text-jdc-navy">{text}</p>
    </div>
  );
}

/* ---------- popup chrome ---------- */
function SheetHead({ id, title, onClose }) {
  return (
    <header className="relative flex flex-none items-center justify-center border-b border-jdc-line px-14 py-4 max-[720px]:pt-2">
      <h2 id={id} className="m-0 text-center font-display text-[18px] font-bold text-jdc-navy">
        {title}
      </h2>
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute right-4 top-1/2 flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-0 bg-jdc-paper text-jdc-navy"
      >
        <ProtoIcon name="close" size={16} />
      </button>
    </header>
  );
}
const SCROLL = "thin-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4 pt-3 max-[720px]:px-4";
const FOOT = "flex-none border-t border-jdc-line bg-white px-5 py-3 max-[720px]:px-4 max-[720px]:pb-[calc(12px+env(safe-area-inset-bottom))]";
const PRIMARY =
  "h-12 w-full cursor-pointer rounded-xl border-0 bg-jdc-blue text-[15px] font-bold text-white hover:bg-jdc-blue-dark disabled:cursor-not-allowed disabled:opacity-50";

/* ---------- page ---------- */
export default function OnHoldbookings() {
  const [bookings, setBookings] = useState(null); // null = loading
  const [tab, setTab] = useState(0); // 0 On-Hold, 1 Resolved
  const [opening, setOpening] = useState(null); // booking id being loaded
  const [sheet, setSheet] = useState(null); // { kind: review|confirm|resolved, booking, details, currency }
  const [review, setReview] = useState(null);
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    try {
      setBookings((await fetchOnHoldBookings()).map(parseBooking));
    } catch (e) {
      setBookings((b) => b || []);
      addToast({ title: e.message, color: "danger" });
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const open = async (b) => {
    if (opening) return;
    const resolved = tab === 1;
    setOpening(b.id);
    try {
      const { onHoldBookings, currency } = await fetchOnHoldDetail(b.id, { resolved });
      const details = onHoldBookings.map(parseDetail);
      if (!details.length) return;
      if (resolved) {
        setSheet({ kind: "resolved", booking: b, details, currency });
      } else {
        setReview(initialReview(details));
        setSheet({ kind: "review", booking: b, details, currency });
      }
    } catch (e) {
      addToast({ title: e.message, color: "danger" });
    } finally {
      setOpening(null);
    }
  };

  const close = () => {
    if (!sending) setSheet(null);
  };

  const toConfirm = () => {
    if (!sheet || !reviewReady(sheet.details, review)) return;
    setComment("");
    setSheet({ ...sheet, kind: "confirm" });
  };

  const submit = async () => {
    if (!sheet || sending) return;
    setSending(true);
    const timeZone = typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : undefined;
    try {
      await sendOnHoldAnswers(buildRequest({ bookingId: sheet.booking.id, details: sheet.details, review, comment, timeZone }));
      addToast({ title: "Response submitted successfully", color: "success" });
      setSheet(null);
      load();
    } catch (e) {
      // keep the popup open so the customer can try again
      addToast({ title: e.message, color: "danger" });
    } finally {
      setSending(false);
    }
  };

  const onHold = (bookings || []).filter((b) => !b.resolved);
  const resolvedList = (bookings || []).filter((b) => b.resolved);
  const list = tab === 0 ? onHold : resolvedList;

  return (
    <div className="grid max-w-[680px] gap-3">
      <div role="tablist" aria-label="On-hold orders" className="grid grid-cols-2 gap-1.5 rounded-full bg-[#F1F3F7] p-1">
        {["On-Hold", "Resolved"].map((label, i) => (
          <button
            key={label}
            type="button"
            role="tab"
            aria-selected={tab === i}
            onClick={() => setTab(i)}
            className={cx(
              "h-9 cursor-pointer truncate rounded-full border-0 text-[13.5px] font-bold transition-colors",
              tab === i ? "bg-white text-jdc-navy shadow-[0_1px_3px_rgba(15,20,28,0.1)]" : "bg-transparent text-jdc-muted hover:text-jdc-navy"
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {bookings == null ? (
        <>
          <span className="sr-only" role="status">Loading on-hold orders…</span>
          <OrderCardSkeleton />
          <OrderCardSkeleton />
        </>
      ) : list.length ? (
        list.map((b) => <HoldCard key={b.id} b={b} resolved={tab === 1} busy={opening === b.id} onOpen={open} />)
      ) : (
        <Empty text={tab === 0 ? "No on-hold orders yet" : "No resolved orders yet"} />
      )}

      <Dialog
        open={Boolean(sheet)}
        onClose={close}
        dismissible={!sending}
        labelledBy="holdSheetTitle"
        width="lg"
        className={sheet?.kind === "confirm" ? undefined : "h-[80vh] max-[720px]:h-[88vh]"}
      >
        {sheet?.kind === "review" ? (
          <>
            <SheetHead id="holdSheetTitle" title="Review On-Hold Items" onClose={close} />
            <div className={SCROLL}>
              <ReviewBody details={sheet.details} currency={sheet.currency} review={review} setReview={setReview} imgUrl={imgUrl} />
            </div>
            <div className={FOOT}>
              <button type="button" className={PRIMARY} disabled={!reviewReady(sheet.details, review)} onClick={toConfirm}>
                Continue
              </button>
            </div>
          </>
        ) : sheet?.kind === "confirm" ? (
          <>
            <SheetHead id="holdSheetTitle" title="Confirm Response" onClose={close} />
            <div className={SCROLL}>
              <ConfirmBody details={sheet.details} review={review} comment={comment} setComment={setComment} />
            </div>
            <div className={FOOT}>
              <button type="button" className={PRIMARY} disabled={sending} onClick={submit}>
                {sending ? "Submitting…" : "Submit response"}
              </button>
            </div>
          </>
        ) : sheet?.kind === "resolved" ? (
          <>
            <SheetHead id="holdSheetTitle" title="Resolved On-Hold Items" onClose={close} />
            <div className={SCROLL}>
              <ResolvedBody details={sheet.details} imgUrl={imgUrl} />
            </div>
          </>
        ) : null}
      </Dialog>
    </div>
  );
}
