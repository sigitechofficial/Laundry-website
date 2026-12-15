"use client";

import { useCallback, useEffect, useState } from "react";
import Dialog from "../ds/Dialog";
import ProtoIcon from "../proto/ProtoIcon";
import { cx } from "../ds/cx";
import * as ui from "../booking/ui";
import { orderExtrasApi } from "../../utilities/orderExtrasApi";
import {
  isOrderCompleted,
  reasonsForRating,
  reasonsHeading,
  keepVisibleReasons,
  reviewDraftIssue,
  reviewRequestBody,
  REVIEW_ISSUES,
  EXTRA_TIP_PRESETS,
  EXTRA_TIP_DEFAULT,
  extraTipIssue,
  parseTipInput,
  money,
  buildIcs,
  googleCalendarUrl,
  upcomingEvents,
  calendarEmptyReason,
  eventWhen,
} from "../../utilities/orderExtras";

/*
 * Order detail actions the customer app has after (or around) delivery:
 *   - Add to calendar   (while pickup or delivery is still to come)
 *   - Rate your order   (completed orders; "View your rating" once sent)
 *   - Add extra tip     (completed orders, once; "Extra tip sent: £x" afterwards)
 * Wording and rules follow the app (rate_shop_bottom_sheet, extra_tip_bottom_sheet,
 * order_calendar_sheet).
 */

const SEC_BTN =
  "flex w-full cursor-pointer items-center justify-center gap-2 rounded-jdc-pill border border-jdc-line bg-white px-5 py-3 text-[15px] font-semibold text-jdc-navy transition-colors hover:bg-jdc-paper disabled:cursor-not-allowed disabled:opacity-60";
const CHIP = "cursor-pointer rounded-full border px-3.5 py-2 text-[14px] font-medium transition-colors";
const CHIP_ON = "border-jdc-blue bg-jdc-blue-tint text-jdc-blue";
const CHIP_OFF = "border-jdc-line bg-white text-jdc-navy hover:border-[#C4D3EA]";
const TEXTAREA =
  "w-full resize-y rounded-[12px] border border-jdc-line bg-white px-3.5 py-3 text-[15px] leading-[1.5] text-jdc-navy outline-none focus:border-jdc-blue";
const ERR = "m-0 text-[13px] font-medium text-[#C62828]";

function Head({ id, title, onClose, busy }) {
  return (
    <div className={ui.MODAL_HEAD}>
      <b id={id}>{title}</b>
      <button type="button" className={ui.MODAL_X} onClick={onClose} disabled={busy}>
        Close
      </button>
    </div>
  );
}

/* ---------------- Rate your order ---------------- */

function Stars({ value, onPick, size = 40 }) {
  return (
    <div className="flex justify-center gap-2" role="radiogroup" aria-label="Star rating">
      {[1, 2, 3, 4, 5].map((s) => (
        <button
          key={s}
          type="button"
          role="radio"
          aria-checked={value === s}
          aria-label={`${s} star${s > 1 ? "s" : ""}`}
          disabled={!onPick}
          onClick={() => onPick?.(s)}
          className={cx("border-0 bg-transparent p-0", onPick ? "cursor-pointer" : "cursor-default")}
          style={{ color: value >= s ? "#F5A623" : "#D5DAE3", width: size, height: size }}
        >
          <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
            <path d="M12 2.5l2.94 6.06 6.56.9-4.78 4.6 1.18 6.54L12 17.5l-5.9 3.1 1.18-6.54L2.5 9.46l6.56-.9L12 2.5z" />
          </svg>
        </button>
      ))}
    </div>
  );
}

function RateDialog({ open, onClose, bookingId, orderTrackId, eligibility, onSent }) {
  const [codes, setCodes] = useState([]);
  const [codesState, setCodesState] = useState("idle"); // idle | loading | error | ready
  const [rating, setRating] = useState(0);
  const [picked, setPicked] = useState([]);
  const [otherTexts, setOtherTexts] = useState({});
  const [comment, setComment] = useState("");
  const [showIssues, setShowIssues] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");

  const loadCodes = useCallback(() => {
    setCodesState("loading");
    orderExtrasApi
      .reviewReasonCodes()
      .then((list) => {
        setCodes(Array.isArray(list) ? list : []);
        setCodesState("ready");
      })
      .catch(() => setCodesState("error"));
  }, []);

  useEffect(() => {
    if (open && codesState === "idle") loadCodes();
  }, [open, codesState, loadCodes]);

  useEffect(() => {
    if (!open) {
      setRating(0);
      setPicked([]);
      setOtherTexts({});
      setComment("");
      setShowIssues(false);
      setSendError("");
    }
  }, [open]);

  const pickRating = (r) => {
    setRating(r);
    setPicked((p) => keepVisibleReasons(p, r, codes));
  };
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const visible = reasonsForRating(rating, codes);
  const issue = showIssues ? reviewDraftIssue({ rating, reasonIds: picked, codes, otherTexts }) : null;
  const label = orderTrackId || `#${bookingId}`;
  const done = eligibility?.alreadyReviewed && eligibility?.review;

  const submit = async () => {
    const problem = reviewDraftIssue({ rating, reasonIds: picked, codes, otherTexts });
    if (problem) {
      setShowIssues(true);
      return;
    }
    setSending(true);
    setSendError("");
    try {
      await orderExtrasApi.submitReview(reviewRequestBody({ bookingId, rating, reasonIds: picked, comment, otherTexts }));
      onSent?.();
      onClose();
    } catch (e) {
      setSendError(e?.message || "Could not send your review. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onClose={sending ? undefined : onClose} dismissible={!sending} labelledBy="rateTitle" width="md">
      <Head id="rateTitle" title={done ? "Your rating" : "Rate your order"} onClose={onClose} busy={sending} />
      {done ? (
        <div className={cx(ui.MODAL_BODY, "gap-4")}>
          <Stars value={Number(eligibility.review.rating) || 0} />
          {Array.isArray(eligibility.review.reasons) && eligibility.review.reasons.length ? (
            <div className="flex flex-wrap justify-center gap-2">
              {eligibility.review.reasons.map((r) => (
                <span key={r.id || r.code || r.label} className={cx(CHIP, CHIP_ON, "cursor-default")}>
                  {r.label || r.code}
                </span>
              ))}
            </div>
          ) : null}
          {eligibility.review.comment ? (
            <p className="m-0 text-center text-[15px] leading-[1.55] text-jdc-text">“{eligibility.review.comment}”</p>
          ) : null}
          <p className="m-0 text-center text-[13px] text-jdc-muted">Thanks for your feedback.</p>
        </div>
      ) : (
        <>
          <div className={cx(ui.MODAL_BODY, "gap-4")}>
            <p className="m-0 text-center text-[14px] text-jdc-muted">How was Just Dry Cleans for order {label}?</p>
            <Stars value={rating} onPick={pickRating} size={44} />
            {rating > 0 ? (
              <>
                <div className="grid gap-2">
                  <p className="m-0 text-[14px] font-semibold text-jdc-navy">
                    {reasonsHeading(rating)} <span className="font-normal text-jdc-muted">(choose at least one)</span>
                  </p>
                  {codesState === "loading" ? <p className="m-0 text-[14px] text-jdc-muted">Loading…</p> : null}
                  {codesState === "error" || (codesState === "ready" && !visible.length) ? (
                    <p className="m-0 text-[14px] text-jdc-muted">
                      Could not load the reasons.{" "}
                      <button type="button" className="cursor-pointer border-0 bg-transparent p-0 font-semibold text-jdc-blue underline" onClick={loadCodes}>
                        Retry
                      </button>
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    {visible.map((c) => (
                      <button key={c.id} type="button" aria-pressed={picked.includes(c.id)} className={cx(CHIP, picked.includes(c.id) ? CHIP_ON : CHIP_OFF)} onClick={() => toggle(c.id)}>
                        {c.label}
                      </button>
                    ))}
                  </div>
                  {issue === "noReason" ? <p className={ERR}>{REVIEW_ISSUES.noReason}</p> : null}
                  {picked
                    .filter((id) => codes.find((c) => c.id === id)?.isOther)
                    .map((id) => (
                      <div key={id} className="grid gap-1">
                        <textarea
                          rows={2}
                          maxLength={500}
                          className={TEXTAREA}
                          placeholder="Tell us more…"
                          value={otherTexts[id] || ""}
                          onChange={(e) => setOtherTexts((t) => ({ ...t, [id]: e.target.value }))}
                        />
                        {issue === "otherTextMissing" && !String(otherTexts[id] || "").trim() ? <p className={ERR}>{REVIEW_ISSUES.otherTextMissing}</p> : null}
                      </div>
                    ))}
                </div>
                <div className="grid gap-2">
                  <p className="m-0 text-[14px] font-semibold text-jdc-navy">Comment (optional)</p>
                  <textarea
                    rows={3}
                    maxLength={500}
                    className={TEXTAREA}
                    placeholder="Share more details about your experience"
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                  />
                </div>
              </>
            ) : (
              <p className="m-0 text-center font-display text-[17px] text-jdc-navy">Select a star rating to continue</p>
            )}
            {sendError ? <p className={ERR}>{sendError}</p> : null}
          </div>
          <div className={ui.MODAL_FOOT}>
            <button type="button" className={cx(ui.BTN, ui.BTN_BLOCK)} disabled={!rating || sending} onClick={submit}>
              {sending ? "Sending…" : "Submit review"}
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}

/* ---------------- Extra tip ---------------- */

function ExtraTipDialog({ open, onClose, bookingId, orderTrackId, symbol, onSent }) {
  const [preset, setPreset] = useState(EXTRA_TIP_DEFAULT);
  const [custom, setCustom] = useState(null); // number when "Custom" is chosen
  const [customText, setCustomText] = useState("");
  const [editingCustom, setEditingCustom] = useState(false);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!open) {
      setPreset(EXTRA_TIP_DEFAULT);
      setCustom(null);
      setCustomText("");
      setEditingCustom(false);
      setError("");
    }
  }, [open]);

  const amount = custom != null ? custom : preset;
  const label = orderTrackId ? `Order #${orderTrackId}` : "this order";

  const useCustom = () => {
    const n = parseTipInput(customText);
    const problem = Number.isNaN(n) ? extraTipIssue(NaN, symbol) : extraTipIssue(n, symbol);
    if (problem) {
      setError(problem);
      return;
    }
    setCustom(n);
    setEditingCustom(false);
    setError("");
  };

  const send = async () => {
    const problem = extraTipIssue(amount, symbol);
    if (problem) {
      setError(problem);
      return;
    }
    setSending(true);
    setError("");
    try {
      await orderExtrasApi.addExtraTip(bookingId, amount);
      onSent?.(amount);
      onClose();
    } catch (e) {
      setError(e?.message || "Unable to add extra tip");
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onClose={sending ? undefined : onClose} dismissible={!sending} labelledBy="xtipTitle" width="md">
      <Head id="xtipTitle" title="Add an extra tip" onClose={onClose} busy={sending} />
      <div className={cx(ui.MODAL_BODY, "gap-4")}>
        <p className="m-0 text-[14.5px] leading-[1.55] text-jdc-muted">
          Say thanks after delivery for {label}. 100% goes to the shop. Charged to your saved card.
        </p>
        <div className="grid grid-cols-4 gap-2">
          {EXTRA_TIP_PRESETS.map((p) => {
            const on = custom == null && !editingCustom && preset === p;
            return (
              <button
                key={p}
                type="button"
                aria-pressed={on}
                className={cx("h-[42px] cursor-pointer rounded-[12px] text-[15px] font-semibold", on ? "border-2 border-jdc-blue bg-jdc-blue-tint text-jdc-blue" : "border border-jdc-line bg-white text-jdc-navy")}
                onClick={() => {
                  setPreset(p);
                  setCustom(null);
                  setEditingCustom(false);
                  setError("");
                }}
              >
                {symbol}
                {p}
              </button>
            );
          })}
          <button
            type="button"
            aria-pressed={custom != null || editingCustom}
            className={cx(
              "h-[42px] cursor-pointer truncate rounded-[12px] px-1 text-[15px] font-semibold",
              custom != null || editingCustom ? "border-2 border-jdc-blue bg-jdc-blue-tint text-jdc-blue" : "border border-jdc-line bg-white text-jdc-navy"
            )}
            onClick={() => {
              setEditingCustom(true);
              setCustomText(custom != null ? custom.toFixed(2) : "");
              setError("");
            }}
          >
            {custom != null ? money(symbol, custom) : "Custom"}
          </button>
        </div>
        {editingCustom ? (
          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="xtipCustom">
              Tip amount
            </label>
            <div className="flex h-12 min-w-0 flex-1 items-center gap-1 rounded-[12px] border border-jdc-line bg-white px-3 focus-within:border-jdc-blue">
              <span className="text-jdc-muted">{symbol}</span>
              <input
                id="xtipCustom"
                inputMode="decimal"
                autoFocus
                className="min-w-0 flex-1 border-0 bg-transparent text-[15px] text-jdc-navy outline-none"
                placeholder="Tip amount"
                value={customText}
                onChange={(e) => setCustomText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && useCustom()}
              />
            </div>
            <button type="button" className={cx(ui.BTN, "h-12 px-4 text-[15px]")} onClick={useCustom}>
              Use this amount
            </button>
          </div>
        ) : null}
        {error ? <p className={ERR}>{error}</p> : null}
      </div>
      <div className={ui.MODAL_FOOT}>
        <button type="button" className={cx(ui.BTN, ui.BTN_BLOCK)} disabled={sending || editingCustom} onClick={send}>
          {sending ? "Sending…" : `Send ${money(symbol, amount)}`}
        </button>
      </div>
    </Dialog>
  );
}

/* ---------------- Add to calendar ---------------- */

function downloadIcs(events, name) {
  const blob = new Blob([buildIcs(events)], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function CalendarDialog({ open, onClose, bookingId }) {
  const [cal, setCal] = useState(null);
  const [state, setState] = useState("idle"); // idle | loading | error | ready

  const load = useCallback(() => {
    setState("loading");
    orderExtrasApi
      .calendar(bookingId)
      .then((d) => {
        setCal(d);
        setState("ready");
      })
      .catch(() => setState("error"));
  }, [bookingId]);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  const events = upcomingEvents(cal);
  const empty = state === "ready" ? calendarEmptyReason(cal) : null;
  const fileName = `just-dry-cleans-order-${cal?.orderNumber || bookingId}`;

  return (
    <Dialog open={open} onClose={onClose} labelledBy="calTitle" width="md">
      <Head id="calTitle" title="Add to calendar" onClose={onClose} />
      <div className={cx(ui.MODAL_BODY, "gap-3.5")}>
        {state === "loading" || state === "idle" ? <p className="m-0 text-[14px] text-jdc-muted">Loading…</p> : null}
        {state === "error" ? (
          <p className="m-0 text-[14px] text-jdc-muted">
            Could not load the order times. Please try again.{" "}
            <button type="button" className="cursor-pointer border-0 bg-transparent p-0 font-semibold text-jdc-blue underline" onClick={load}>
              Retry
            </button>
          </p>
        ) : null}
        {empty ? <p className="m-0 text-[15px] text-jdc-text">{empty}</p> : null}
        {state === "ready" && !empty ? (
          <>
            <p className="m-0 text-[14.5px] leading-[1.55] text-jdc-muted">
              Order #{cal.orderNumber}. Your calendar will remind you before each one.
            </p>
            {events.map((e) => (
              <div key={e.id} className="grid gap-2.5 rounded-[14px] border border-jdc-line px-4 py-3.5">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex size-10 flex-none items-center justify-center rounded-xl bg-[#F1F3F7] text-jdc-navy">
                    <ProtoIcon name={e.leg === "pickup" ? "basket" : "truck"} size={20} />
                  </span>
                  <div className="min-w-0">
                    <p className="m-0 font-display text-[16px] text-jdc-navy">{e.leg === "pickup" ? "Pickup" : "Delivery"}</p>
                    <p className="m-0 text-[13.5px] text-jdc-muted">{eventWhen(e, cal.timeZone)}</p>
                    {cal.zoneLabel ? <p className="m-0 text-[12.5px] text-jdc-muted">Times in {cal.zoneLabel}</p> : null}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <a href={googleCalendarUrl(e)} target="_blank" rel="noopener noreferrer" className={cx(SEC_BTN, "px-3 py-2.5 text-[14px] no-underline")}>
                    Google Calendar
                  </a>
                  <button type="button" className={cx(SEC_BTN, "px-3 py-2.5 text-[14px]")} onClick={() => downloadIcs([e], `${fileName}-${e.leg}.ics`)}>
                    Apple / Outlook
                  </button>
                </div>
              </div>
            ))}
            <p className="m-0 text-[12.5px] leading-[1.5] text-jdc-muted">
              If a time changes, we will tell you here and email you an updated calendar invite.
            </p>
          </>
        ) : null}
      </div>
      {state === "ready" && !empty && events.length > 1 ? (
        <div className={ui.MODAL_FOOT}>
          <button type="button" className={cx(ui.BTN, ui.BTN_BLOCK)} onClick={() => downloadIcs(events, `${fileName}.ics`)}>
            Add both (.ics file)
          </button>
        </div>
      ) : null}
    </Dialog>
  );
}

/* ---------------- The action buttons ---------------- */

/**
 * @param {object} order  bookingDetailsById data
 * @param {string} currencySymbol  the order's currency symbol
 * @param {() => void} [onChanged]  refetch the order after a tip or review
 */
export default function OrderAfterActions({ order, currencySymbol = "£", onChanged }) {
  const bookingId = order?.id;
  const completed = isOrderCompleted(order);
  const cancelled = Number(order?.bookingStatusId) === 19 || /cancel/i.test(order?.bookingStatus?.title || "");
  const [eligibility, setEligibility] = useState(null);
  const [open, setOpen] = useState(null); // "rate" | "tip" | "cal"
  const [tipSent, setTipSent] = useState(0);

  const loadEligibility = useCallback(() => {
    if (!bookingId || !completed) return;
    orderExtrasApi
      .reviewEligibility(bookingId)
      .then(setEligibility)
      .catch(() => setEligibility(null));
  }, [bookingId, completed]);

  useEffect(() => {
    setEligibility(null);
    setTipSent(0);
    loadEligibility();
  }, [loadEligibility]);

  if (!bookingId) return null;

  const extraTip = order?.extraTip;
  const extraTipAmount = tipSent || Number(extraTip?.extraTipAmount) || 0;
  const canTip = completed && !tipSent && extraTip?.canAdd === true;
  const canRate = completed && eligibility && (eligibility.canReview || eligibility.alreadyReviewed);
  const showCalendar = !completed && !cancelled;

  if (!canTip && !canRate && !showCalendar && !(completed && extraTipAmount > 0)) return null;

  return (
    <div className="grid gap-2.5">
      {showCalendar ? (
        <button type="button" className={SEC_BTN} onClick={() => setOpen("cal")}>
          <ProtoIcon name="calendar" size={18} /> Add to calendar
        </button>
      ) : null}
      {canRate ? (
        <button type="button" className={SEC_BTN} onClick={() => setOpen("rate")}>
          <ProtoIcon name="star" size={18} /> {eligibility.alreadyReviewed ? "View your rating" : "Rate your order"}
        </button>
      ) : null}
      {canTip ? (
        <button type="button" className={SEC_BTN} onClick={() => setOpen("tip")}>
          <ProtoIcon name="cash" size={18} /> Add extra tip
        </button>
      ) : completed && extraTipAmount > 0 ? (
        <div className="rounded-[14px] border border-[#BFE6CF] bg-[#ECF8F1] px-3.5 py-3 text-[14.5px] font-bold text-[#16784B]">
          Extra tip sent: {money(currencySymbol, extraTipAmount)}
        </div>
      ) : null}

      <RateDialog
        open={open === "rate"}
        onClose={() => setOpen(null)}
        bookingId={bookingId}
        orderTrackId={order?.orderTrackId}
        eligibility={eligibility}
        onSent={() => {
          loadEligibility();
          onChanged?.();
        }}
      />
      <ExtraTipDialog
        open={open === "tip"}
        onClose={() => setOpen(null)}
        bookingId={bookingId}
        orderTrackId={order?.orderTrackId}
        symbol={currencySymbol}
        onSent={(amt) => {
          setTipSent(amt);
          onChanged?.();
        }}
      />
      {showCalendar ? <CalendarDialog open={open === "cal"} onClose={() => setOpen(null)} bookingId={bookingId} /> : null}
    </div>
  );
}
