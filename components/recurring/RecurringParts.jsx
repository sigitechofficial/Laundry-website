"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Dialog from "../ds/Dialog";
import ProtoIcon from "../proto/ProtoIcon";
import { cx } from "../ds/cx";
import * as ui from "../booking/ui";
import { recurringApi } from "../../utilities/orderExtrasApi";
import {
  RECURRING_TIP_PRESETS,
  recurringTipIssue,
  recurringTipNote,
  recurringTipThisOrderHint,
  planActions,
  money,
} from "../../utilities/orderExtras";

/*
 * Recurring service pieces the customer app has and the website lacked:
 *   - "Tip on each order" line with Change / Remove, and the tip popup (£0–£100)
 *   - "All orders" in the recurring series (GET bookings/:id/recurringSeries)
 *   - the recurring card on an order (pause / resume / switch to card / turn off)
 */

const CHIP = "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-jdc-line bg-white px-3 py-1.5 text-[13.5px] font-semibold text-jdc-navy hover:bg-jdc-paper disabled:cursor-not-allowed disabled:opacity-60";

function fmtDay(iso) {
  if (!iso) return "";
  const d = new Date(String(iso).length <= 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d);
}
const hm = (t) => (t ? String(t).slice(0, 5) : "");
const windowText = (o) => `${fmtDay(o.collectionDate)}${o.collectionTimeFrom ? `, ${hm(o.collectionTimeFrom)}–${hm(o.collectionTimeTo)}` : ""}`;

/* ---------- tip popup ---------- */

export function RecurringTipDialog({ open, onClose, current = 0, symbol = "£", note, onSave }) {
  const [selected, setSelected] = useState(null);
  const [other, setOther] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      const c = Number(current) || 0;
      setSelected(RECURRING_TIP_PRESETS.includes(c) ? c : null);
      setOther(RECURRING_TIP_PRESETS.includes(c) ? "" : c.toFixed(2));
      setError("");
    }
  }, [open, current]);

  const amount = selected != null ? selected : other.trim() === "" ? null : Number(other);

  const save = async () => {
    const problem = recurringTipIssue(amount, symbol);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSave(Math.round(amount * 100) / 100);
      onClose();
    } catch (e) {
      setError(e?.message || "Could not update the tip. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} dismissible={!saving} labelledBy="rtipTitle" width="md">
      <div className={ui.MODAL_HEAD}>
        <b id="rtipTitle">Tip on each order</b>
        <button type="button" className={ui.MODAL_X} onClick={onClose} disabled={saving}>
          Close
        </button>
      </div>
      <div className={cx(ui.MODAL_BODY, "gap-4")}>
        <p className="m-0 text-[14.5px] leading-[1.55] text-jdc-muted">{note || recurringTipNote()}</p>
        <div className="flex flex-wrap gap-2">
          {RECURRING_TIP_PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={selected === p}
              className={cx(
                "h-10 cursor-pointer rounded-full border px-4 text-[14px] font-semibold",
                selected === p ? "border-jdc-blue bg-jdc-blue text-white" : "border-jdc-line bg-white text-jdc-navy"
              )}
              onClick={() => {
                setSelected(p);
                setOther("");
                setError("");
              }}
            >
              {p === 0 ? "No tip" : money(symbol, p, 0)}
            </button>
          ))}
        </div>
        <label className="grid gap-1.5">
          <span className="text-[13.5px] font-medium text-jdc-muted">Other amount</span>
          <span className="flex h-12 items-center gap-1 rounded-[12px] border border-jdc-line bg-white px-3 focus-within:border-jdc-blue">
            <span className="text-jdc-muted">{symbol}</span>
            <input
              inputMode="decimal"
              className="min-w-0 flex-1 border-0 bg-transparent text-[15px] text-jdc-navy outline-none"
              value={other}
              onChange={(e) => {
                const v = e.target.value;
                if (/^\d{0,3}(\.\d{0,2})?$/.test(v)) {
                  setOther(v);
                  setSelected(null);
                  setError("");
                }
              }}
            />
          </span>
        </label>
        {error ? <p className="m-0 text-[13px] font-medium text-[#C62828]">{error}</p> : null}
      </div>
      <div className={ui.MODAL_FOOT}>
        <button type="button" className={cx(ui.BTN, ui.BTN_BLOCK)} disabled={amount == null || saving} onClick={save}>
          {saving ? "Saving…" : "Save tip"}
        </button>
      </div>
    </Dialog>
  );
}

/* ---------- "Tip on each order" line ---------- */

/**
 * @param {object} plan  recurring plan (currentTipAmount / tipAmount, canChangeTip, tip scope fields)
 * @param {number} [bookingId]  the order on screen (order detail), else the plans list
 * @param {number} [bookingStatusId]
 */
export function RecurringTipLine({ plan, symbol = "£", bookingId, bookingStatusId, onSaved, onError }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const amount = Number(plan?.currentTipAmount ?? plan?.tipAmount) || 0;
  const onOrder = Boolean(bookingId);
  const futureOnly = onOrder && plan?.tipAppliesTo === "next";
  const hint = onOrder ? recurringTipThisOrderHint({ appliesTo: plan?.tipAppliesTo, bookingStatusId }) : null;
  const note = onOrder
    ? recurringTipNote({ appliesTo: plan?.tipAppliesTo, reason: plan?.tipScopeReason, canLowerTipForThisOrder: plan?.canLowerTipForThisOrder !== false, bookingStatusId })
    : recurringTipNote();

  const save = async (value) => {
    const res = await recurringApi.setTip({ planId: plan.id, bookingId: onOrder ? bookingId : undefined, amount: value });
    onSaved?.(res, value);
  };

  const remove = async () => {
    setBusy(true);
    try {
      await save(0);
    } catch (e) {
      onError?.(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-2">
      <p className="m-0 flex items-center gap-2 text-[14px] text-jdc-muted">
        <ProtoIcon name="cash" size={18} />
        <span>
          {futureOnly ? "Tip on future orders: " : "Tip on each order: "}
          <b className="text-jdc-navy">{amount > 0 ? money(symbol, amount) : "No tip"}</b>
        </span>
      </p>
      {hint ? <p className="m-0 text-[12.5px] text-jdc-muted">{hint}</p> : null}
      {plan?.canChangeTip ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={CHIP} disabled={busy} onClick={() => setOpen(true)}>
            {amount > 0 ? "Change tip" : "Add tip"}
          </button>
          {amount > 0 ? (
            <button type="button" className={CHIP} disabled={busy} onClick={remove}>
              {busy ? <span className={ui.SPIN} aria-hidden="true" /> : null}
              Remove tip
            </button>
          ) : null}
        </div>
      ) : null}
      <RecurringTipDialog open={open} onClose={() => setOpen(false)} current={amount} symbol={symbol} note={note} onSave={save} />
    </div>
  );
}

/* ---------- All orders in the series ---------- */

export function RecurringSeriesDialog({ open, onClose, bookingId, onOpenOrder }) {
  const [series, setSeries] = useState(null);
  const [state, setState] = useState("idle");

  const load = useCallback(() => {
    setState("loading");
    recurringApi
      .series(bookingId)
      .then((d) => {
        setSeries(d?.series || null);
        setState("ready");
      })
      .catch(() => setState("error"));
  }, [bookingId]);

  useEffect(() => {
    if (open && bookingId) load();
  }, [open, bookingId, load]);

  const start = series?.startedFrom;
  const plan = series?.plan;
  const orders = series?.orders || [];

  return (
    <Dialog open={open} onClose={onClose} labelledBy="seriesTitle" width="lg">
      <div className={ui.MODAL_HEAD}>
        <b id="seriesTitle">Recurring orders</b>
        <button type="button" className={ui.MODAL_X} onClick={onClose}>
          Close
        </button>
      </div>
      <div className={cx(ui.MODAL_BODY, "gap-4")}>
        {state === "loading" || state === "idle" ? <p className="m-0 text-[14px] text-jdc-muted">Loading…</p> : null}
        {state === "error" ? (
          <p className="m-0 text-[14px] text-jdc-muted">
            Could not load the recurring orders.{" "}
            <button type="button" className="cursor-pointer border-0 bg-transparent p-0 font-semibold text-jdc-blue underline" onClick={load}>
              Try again
            </button>
          </p>
        ) : null}
        {state === "ready" && !series ? <p className="m-0 text-[14px] text-jdc-muted">This order is not part of a recurring service.</p> : null}
        {state === "ready" && series ? (
          <>
            {start ? (
              <div className="rounded-[14px] bg-jdc-paper px-4 py-3">
                <p className="m-0 text-[12px] font-bold uppercase tracking-[0.04em] text-jdc-muted">Started from</p>
                <p className="m-0 mt-1 font-display text-[18px] text-jdc-navy">Order #{start.orderTrackId}</p>
                <p className="m-0 mt-0.5 text-[13.5px] text-jdc-muted">
                  {[start.placedAt ? `Placed ${fmtDay(start.placedAt)}` : null, `First pickup ${windowText(start)}`].filter(Boolean).join(" · ")}
                </p>
              </div>
            ) : null}
            <p className="m-0 text-[14px] font-bold text-jdc-navy">
              {plan?.frequency || "Recurring"}
              {plan?.status === "paused" ? <span className="font-medium text-[#C0392B]"> · Paused</span> : null}
              {plan?.status === "cancelled" ? <span className="font-medium text-[#C0392B]"> · Off</span> : null}
            </p>
            {series.services?.length ? (
              <div className="grid gap-1.5">
                <p className="m-0 text-[12.5px] text-jdc-muted">Services each time</p>
                <div className="flex flex-wrap gap-1.5">
                  {series.services.map((s) => (
                    <span key={s.id} className="rounded-full bg-jdc-blue-tint px-2.5 py-1 text-[12.5px] font-semibold text-jdc-blue">
                      {s.name}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
            <p className="m-0 text-[12px] font-bold uppercase tracking-[0.04em] text-jdc-muted">Orders ({orders.length})</p>
            <div className="grid gap-2">
              {orders.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  className="grid min-w-0 cursor-pointer gap-1 rounded-[14px] border border-jdc-line bg-white px-4 py-3 text-left hover:border-[#C4D3EA]"
                  onClick={() => onOpenOrder?.(o.id)}
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <b className="text-[15px] text-jdc-navy">#{o.orderTrackId}</b>
                    {o.isStart ? <span className="rounded-md bg-[#F1F3F7] px-1.5 py-0.5 text-[11px] font-bold text-jdc-muted">Start</span> : null}
                    {o.isCurrent ? <span className="rounded-md bg-[#F1F3F7] px-1.5 py-0.5 text-[11px] font-bold text-jdc-muted">This order</span> : null}
                  </span>
                  <span className="text-[13px] text-jdc-muted">Pickup {windowText(o)}</span>
                  {o.services?.length ? <span className="text-[13px] text-jdc-muted">{o.services.map((s) => s.name).join(", ")}</span> : null}
                  {o.bookingStatusName ? <span className="text-[12.5px] font-semibold text-jdc-blue">{o.bookingStatusName}</span> : null}
                </button>
              ))}
            </div>
          </>
        ) : null}
      </div>
    </Dialog>
  );
}

/* ---------- recurring card on an order ---------- */

/**
 * Shown on an order that belongs to a recurring service (bookingDetailsById
 * isRecurring + recurringPlan), like the app's order screen.
 */
export function RecurringOrderCard({ order, symbol = "£", onChanged, onOpenOrder }) {
  const plan = order?.recurringPlan;
  const [busy, setBusy] = useState(null);
  const [msg, setMsg] = useState(null); // {tone, text}
  const [confirmOff, setConfirmOff] = useState(false);
  const [seriesOpen, setSeriesOpen] = useState(false);
  if (!order?.isRecurring || !plan) return null;

  const acts = planActions(plan);
  const statusText = plan.status === "paused" ? " · Paused" : plan.status === "cancelled" ? " · Off" : "";

  const run = async (action, paymentType) => {
    setBusy(paymentType ? "card" : action);
    setMsg(null);
    try {
      await recurringApi.update({ planId: plan.id, action, paymentType });
      setMsg({ tone: "ok", text: "Recurring service updated" });
      onChanged?.();
    } catch (e) {
      setMsg({ tone: "err", text: e?.message || "Failed to update recurring service" });
    } finally {
      setBusy(null);
      setConfirmOff(false);
    }
  };

  return (
    <div className="grid gap-3 rounded-[16px] border border-jdc-line p-4">
      <div className="flex items-center gap-2.5">
        <span className={cx("flex size-9 flex-none items-center justify-center rounded-xl", plan.status === "active" ? "bg-jdc-blue-tint text-jdc-blue" : "bg-[#F1F3F7] text-[#8A93A6]")}>
          <ProtoIcon name="repeat" size={18} />
        </span>
        <p className={cx("m-0 font-display text-[16px] font-bold", plan.status === "paused" ? "text-[#B5660A]" : plan.status === "cancelled" ? "text-[#C0392B]" : "text-jdc-navy")}>
          {plan.frequency || order.frequency}
          {statusText}
        </p>
      </div>

      {plan.pausedForUnpaidFees ? (
        <p className="m-0 rounded-xl border border-[#F5DEAD] bg-[#FFF6E5] px-3.5 py-2.5 text-[13.5px] leading-[1.5] text-[#7A5200]">
          This repeat order is paused because you have unpaid fees from earlier orders. Switch it to card to carry on. The unpaid fees will be added to the next order&apos;s bill.
        </p>
      ) : null}

      <RecurringTipLine
        plan={plan}
        symbol={symbol}
        bookingId={order.id}
        bookingStatusId={order.bookingStatusId}
        onSaved={(res) => {
          setMsg({ tone: "ok", text: res?.message || "Tip updated." });
          onChanged?.();
        }}
        onError={(e) => setMsg({ tone: "err", text: e?.message || "Could not update the tip." })}
      />

      {acts.pause || acts.resume || acts.switchToCard || acts.cancel ? (
        <div className="flex flex-wrap gap-2">
          {acts.pause ? (
            <button type="button" className={CHIP} disabled={Boolean(busy)} onClick={() => run("pause")}>
              {busy === "pause" ? <span className={ui.SPIN} aria-hidden="true" /> : <ProtoIcon name="pause" size={14} />} Pause
            </button>
          ) : null}
          {acts.resume ? (
            <button type="button" className={CHIP} disabled={Boolean(busy)} onClick={() => run("resume")}>
              {busy === "resume" ? <span className={ui.SPIN} aria-hidden="true" /> : <ProtoIcon name="play" size={14} />} Resume
            </button>
          ) : null}
          {acts.switchToCard ? (
            <button type="button" className={CHIP} disabled={Boolean(busy)} onClick={() => run("resume", "card")}>
              {busy === "card" ? <span className={ui.SPIN} aria-hidden="true" /> : <ProtoIcon name="card" size={14} />} Switch to card and resume
            </button>
          ) : null}
          {acts.cancel ? (
            <button type="button" className={cx(CHIP, "border-[#F1C4BE] text-[#C0392B]")} disabled={Boolean(busy)} onClick={() => setConfirmOff(true)}>
              Turn off
            </button>
          ) : null}
        </div>
      ) : null}

      <button type="button" className="w-fit cursor-pointer border-0 bg-transparent p-0 text-[14px] font-semibold text-jdc-blue underline underline-offset-4" onClick={() => setSeriesOpen(true)}>
        All orders in this recurring service
      </button>
      <Link href="/profile?tab=recurring-service" className="w-fit text-[13px] text-jdc-muted underline underline-offset-4">
        Manage recurring service
      </Link>

      {msg ? <p className={cx("m-0 text-[13px] font-medium", msg.tone === "ok" ? "text-[#16784B]" : "text-[#C62828]")}>{msg.text}</p> : null}

      <Dialog open={confirmOff} onClose={() => setConfirmOff(false)} dismissible={!busy} labelledBy="roOffTitle" width="sm">
        <div className={ui.CONFIRM_BODY}>
          <span className={cx(ui.CONFIRM_ICON, "bg-[#FDECEA] text-[#C0392B]")}>
            <ProtoIcon name="xCircle" size={26} />
          </span>
          <h3 id="roOffTitle">Turn off recurring?</h3>
          <p>This permanently stops automatic future orders. Your current orders stay unchanged.</p>
          <div className="mt-[22px] grid gap-2.5">
            <button
              type="button"
              className="inline-flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-jdc-pill border-0 bg-[#C0392B] text-[16px] font-bold text-white hover:bg-[#A93226] disabled:opacity-60"
              disabled={Boolean(busy)}
              onClick={() => run("cancel")}
            >
              {busy ? <span className={ui.SPIN} aria-hidden="true" /> : null}
              Turn off
            </button>
            <button type="button" className="h-11 cursor-pointer border-0 bg-transparent text-[15px] font-semibold text-jdc-muted" onClick={() => setConfirmOff(false)}>
              Keep it
            </button>
          </div>
        </div>
      </Dialog>
      <RecurringSeriesDialog
        open={seriesOpen}
        onClose={() => setSeriesOpen(false)}
        bookingId={order.id}
        onOpenOrder={(id) => {
          setSeriesOpen(false);
          onOpenOrder?.(id);
        }}
      />
    </div>
  );
}
