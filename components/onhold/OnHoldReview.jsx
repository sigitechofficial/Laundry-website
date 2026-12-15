"use client";

/*
 * "Review On-Hold Items" and "Confirm Response", the customer app's
 * on_hold_review_bottom_sheet.dart + confirmation_bottom_sheet.dart:
 * per item the photo, risk, shop's note, "Piece k of n"; clean it / don't clean it;
 * select several and answer together; for "don't clean": which line goes back,
 * partial add-ons to remove too, what comes off the bill, and why (Other needs a note).
 * Logic lives in utilities/onHold.js.
 */

import React, { useMemo, useState } from "react";
import ProtoIcon from "../proto/ProtoIcon";
import { cx } from "../ds/cx";
import {
  alsoRemoveText,
  billOff,
  canContinue,
  confirmSummary,
  formatMoney,
  heldPieceAddOnsText,
  linePicker,
  optionAddOnsText,
  optionRepairsText,
  OTHER_REASON,
  parseRiskText,
  RETURN_REASONS,
  reviewPieceOf,
  reviewPieceText,
  selectedLine,
} from "../../utilities/onHold";

export const CLEAN = 1;
export const DONT_CLEAN = 0;

const LEAD =
  "Our team found something on these items that cleaning could make worse. Please look at the photo and the shop's note for each item, then choose:";
const LEAD_CLEAN =
  "Clean it: we clean the item and you accept the risk. If the item is affected, Just Dry Cleans is not responsible.";
const LEAD_BACK =
  "Don't clean it: we take the item off your order, return it to you uncleaned and you are not charged for it.";

const TILE = "flex w-full cursor-pointer items-center gap-2.5 rounded-xl border p-3 text-left transition-colors";
const TILE_ON = "border-jdc-blue bg-jdc-blue-tint";
const TILE_OFF = "border-jdc-line bg-white hover:border-[#C5CEDD]";
const SMALL = "m-0 text-[12.5px] leading-[1.4]";
const BOX = "mt-2.5 rounded-xl border border-jdc-line bg-jdc-paper p-3";

function Radio({ on }) {
  return (
    <span
      aria-hidden="true"
      className={cx("size-[18px] flex-none rounded-full bg-white", on ? "border-[5px] border-jdc-blue" : "border-[1.5px] border-[#C5CEDD]")}
    />
  );
}

function Check({ checked, onChange, label, className }) {
  return (
    <label className={cx("flex min-w-0 cursor-pointer items-center gap-2.5", className)}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-[18px] flex-none cursor-pointer accent-jdc-blue"
      />
      <span className="min-w-0">{label}</span>
    </label>
  );
}

export function Photo({ src, alt, className }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) {
    return (
      <span className={cx("flex items-center justify-center bg-[#F1F3F7] text-jdc-muted", className)} aria-label="No photo">
        <ProtoIcon name="image" size={26} />
      </span>
    );
  }
  return (
    <a href={src} target="_blank" rel="noreferrer" className={cx("block overflow-hidden bg-[#F1F3F7]", className)} aria-label={`${alt} (opens full size)`}>
      <img src={src} alt={alt} className="size-full object-cover" onError={() => setBroken(true)} />
    </a>
  );
}

function ItemCard({ detail, index, total, many, checked, onCheck, review, setReview, currency, pieceOf, imgUrl }) {
  const id = detail.id;
  const choice = review.choice[id];
  const info = parseRiskText(detail.description);
  const piece = reviewPieceText(detail, pieceOf);
  const held = detail.line?.heldPiece;
  const target = detail.line?.target;
  const ticked = review.removeAddOns[id] || new Set();
  const option = selectedLine(detail, review.lineOption[id]);
  const picker = linePicker(detail, review.lineOption[id], ticked);
  const off = billOff(detail, { option, ticked });
  const reason = review.reason[id];
  const note = review.note[id] || "";

  const set = (fn) => setReview((r) => fn({ ...r }));
  const choose = (v) => set((r) => ({ ...r, choice: { ...r.choice, [id]: v } }));
  const pickLine = (o) =>
    set((r) => {
      if (!o.canHold || r.lineOption[id] === o.optionId) return r;
      const removeAddOns = { ...r.removeAddOns };
      delete removeAddOns[id];
      return { ...r, lineOption: { ...r.lineOption, [id]: o.optionId }, removeAddOns };
    });
  const tick = (addOnId, on) =>
    set((r) => {
      const next = new Set(r.removeAddOns[id] || []);
      if (on) next.add(addOnId);
      else next.delete(addOnId);
      return { ...r, removeAddOns: { ...r.removeAddOns, [id]: next } };
    });

  return (
    <article className="overflow-hidden rounded-[18px] border border-jdc-line bg-white">
      {many ? (
        <div className="px-3 py-2">
          <Check
            checked={checked}
            onChange={onCheck}
            label={<span className="text-[12.5px] font-semibold text-jdc-muted">Item {index + 1} of {total}</span>}
          />
        </div>
      ) : null}
      <div className="flex min-h-[120px]">
        <Photo src={imgUrl(detail.onHoldImg)} alt={detail.subCategory.name || "Item"} className="w-[110px] flex-none self-stretch" />
        <div className="grid min-w-0 flex-1 content-center gap-0.5 p-3.5">
          <strong className="truncate text-[15px] text-jdc-navy">{detail.service.name}</strong>
          <span className="truncate text-[12.5px] text-jdc-muted">{detail.subCategory.name}</span>
          {piece ? <span className="text-[12.5px] font-bold text-jdc-blue">{piece}</span> : null}
          {held ? (
            <span className="text-[12.5px] font-semibold text-jdc-navy">
              {heldPieceAddOnsText(held) ? `Add-ons on this piece: ${heldPieceAddOnsText(held)}` : "No add-ons on this piece"}
            </span>
          ) : target?.label ? (
            <span className="text-[12.5px] font-semibold text-jdc-navy">
              {detail.noOfItems} of {target.items} · {target.label}
            </span>
          ) : null}
          {info.risk ? <span className="mt-0.5 text-[12.5px] font-bold text-jdc-navy">Risk: {info.risk}</span> : null}
          {info.note ? <span className="text-[12.5px] text-jdc-muted">Shop&apos;s note: {info.note}</span> : null}
          <span className="mt-1 text-[14.5px] font-bold text-jdc-navy">
            {detail.noOfItems > 1
              ? `${detail.noOfItems} × ${formatMoney(currency, detail.subCategory.price)}`
              : formatMoney(currency, detail.subCategory.price)}
          </span>
        </div>
      </div>

      <div className="border-t border-jdc-line p-3.5">
        <p className="m-0 mb-2 text-[13.5px] font-bold text-jdc-navy">Do you want us to clean this item?</p>
        <div className="grid gap-2" role="radiogroup" aria-label="Do you want us to clean this item?">
          {[
            [DONT_CLEAN, "Don't clean it. Return it to me uncleaned and take it off my bill."],
            [CLEAN, "Clean it. I accept the risk and take responsibility if the item is affected."],
          ].map(([v, text]) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={choice === v}
              className={cx(TILE, choice === v ? TILE_ON : TILE_OFF)}
              onClick={() => choose(v)}
            >
              <Radio on={choice === v} />
              <span className="text-[14px] font-semibold leading-[1.4] text-jdc-navy">{text}</span>
            </button>
          ))}
        </div>

        {choice === DONT_CLEAN ? (
          <>
            {picker.show ? (
              <div className="mt-2.5">
                {picker.hasChoice ? (
                  <>
                    <p className="m-0 mb-2 text-[13px] font-bold text-jdc-navy">Which one should we send back?</p>
                    <div className="grid gap-2" role="radiogroup" aria-label="Which one should we send back?">
                      {picker.options.map((o) => {
                        const on = picker.selectedId === o.optionId;
                        const addOns = optionAddOnsText(o);
                        const repairs = optionRepairsText(o);
                        return (
                          <button
                            key={o.optionId}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            aria-disabled={!o.canHold}
                            className={cx(TILE, on ? TILE_ON : TILE_OFF, !o.canHold && "cursor-not-allowed opacity-50")}
                            onClick={() => pickLine(o)}
                          >
                            <Radio on={on} />
                            <span className="grid min-w-0">
                              <span className="text-[14px] font-semibold text-jdc-navy">{o.label}</span>
                              {addOns ? <span className="text-[12.5px] text-jdc-muted">Add-ons: {addOns}</span> : null}
                              {repairs ? <span className="text-[12.5px] text-jdc-muted">Repair: {repairs}</span> : null}
                              {!o.canHold ? <span className="text-[12.5px] text-jdc-muted">Fewer pieces than are on hold</span> : null}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                ) : null}
                {picker.removable.map((a) => (
                  <Check
                    key={a.addOnServiceId}
                    className="mt-2 text-[13.5px] font-semibold text-jdc-navy"
                    checked={ticked.has(a.addOnServiceId)}
                    onChange={(on) => tick(a.addOnServiceId, on)}
                    label={alsoRemoveText(a, detail.noOfItems, currency)}
                  />
                ))}
                {picker.automatic.map((a) => (
                  <p key={a.addOnServiceId} className={cx(SMALL, "mt-1 text-[12px] text-jdc-muted")}>
                    {a.name} comes off with this piece
                  </p>
                ))}
              </div>
            ) : null}

            <div className={BOX}>
              <p className="m-0 mb-1.5 text-[13px] font-bold text-jdc-navy">Comes off your bill</p>
              {off.rows.map((r, i) => (
                <div key={i} className="mb-1 flex justify-between gap-3 text-[13px] font-semibold text-jdc-navy">
                  <span className="min-w-0">{r.label}</span>
                  <span className="whitespace-nowrap">−{formatMoney(currency, r.amount)}</span>
                </div>
              ))}
              <div className="mt-1.5 flex justify-between gap-3 border-t border-jdc-line pt-1.5 text-[13.5px] font-bold text-jdc-navy">
                <span>Total off</span>
                <span className="whitespace-nowrap">−{formatMoney(currency, off.total)}</span>
              </div>
              {off.staying.length ? (
                <p className={cx(SMALL, "mt-1.5 text-jdc-muted")}>
                  Stays on your bill (other pieces): {off.staying.map((a) => a.name).filter(Boolean).join(", ")}
                </p>
              ) : null}
            </div>

            <div className="mt-2.5">
              <p className="m-0 mb-2 text-[13px] font-bold text-jdc-navy">Why should we return it uncleaned?</p>
              <div className="flex flex-wrap gap-1.5">
                {RETURN_REASONS.map((r) => (
                  <button
                    key={r.code}
                    type="button"
                    aria-pressed={reason === r.code}
                    className={cx(
                      "cursor-pointer rounded-full border px-3 py-1.5 text-[12.5px] font-semibold",
                      reason === r.code ? "border-jdc-blue bg-jdc-blue text-white" : "border-jdc-line bg-white text-jdc-navy hover:border-[#C5CEDD]"
                    )}
                    onClick={() => set((s) => ({ ...s, reason: { ...s.reason, [id]: r.code } }))}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                maxLength={500}
                value={note}
                aria-label="Note for the shop"
                placeholder={reason === OTHER_REASON ? "Tell the shop why (required)" : "Note for the shop (optional)"}
                onChange={(e) => {
                  const v = e.target.value;
                  set((s) => ({ ...s, note: { ...s.note, [id]: v } }));
                }}
                className="mt-2 block w-full resize-y rounded-xl border border-jdc-line px-3 py-2 text-[14px] text-jdc-navy outline-none placeholder:text-[#9AA3B2] focus:border-jdc-blue"
              />
              {!reason ? <p className={cx(SMALL, "mt-1.5 text-[12px] text-[#C0392B]")}>Choose a reason to continue</p> : null}
            </div>
          </>
        ) : null}
      </div>
    </article>
  );
}

/** Body of the review popup (header and pinned footer are the caller's). */
export function ReviewBody({ details, currency, review, setReview, imgUrl }) {
  const [checked, setChecked] = useState(() => new Set());
  const many = details.length > 1;
  const pieceOf = useMemo(() => reviewPieceOf(details), [details]);
  const ids = details.map((d) => d.id);
  const allTicked = ids.length > 0 && ids.every((x) => checked.has(x));
  const n = checked.size;

  const apply = (v) => {
    setReview((r) => {
      const choice = { ...r.choice };
      for (const x of checked) choice[x] = v;
      return { ...r, choice };
    });
    setChecked(new Set());
  };

  return (
    <div className="grid gap-3">
      {many ? (
        <p className="m-0 text-center text-[13px] font-semibold text-jdc-muted">
          {details.length} items · answer each one, or select several
        </p>
      ) : null}
      <div className="text-[13.5px] leading-normal text-jdc-muted">
        <p className="m-0">{LEAD}</p>
        <ul className="m-0 mt-2 grid list-disc gap-1 pl-5">
          <li>{LEAD_CLEAN}</li>
          <li>{LEAD_BACK}</li>
        </ul>
      </div>
      {many ? (
        <div className="rounded-xl border border-jdc-line bg-jdc-paper px-3 py-2.5">
          <Check
            checked={allTicked}
            onChange={(on) => setChecked(on ? new Set(ids) : new Set())}
            label={<span className="text-[13.5px] font-semibold text-jdc-navy">{n === 0 ? "Select items to answer them together" : `${n} selected`}</span>}
          />
          {n > 0 ? (
            <div className="mt-2 flex flex-wrap gap-2 pl-7">
              <button
                type="button"
                className="h-[34px] cursor-pointer rounded-full border border-jdc-blue-line bg-jdc-blue-tint px-3.5 text-[13px] font-bold text-jdc-blue-dark"
                onClick={() => apply(CLEAN)}
              >
                Clean selected ({n})
              </button>
              <button
                type="button"
                className="h-[34px] cursor-pointer rounded-full border border-[#F3C7C3] bg-[#FDECEA] px-3.5 text-[13px] font-bold text-[#C0392B]"
                onClick={() => apply(DONT_CLEAN)}
              >
                Don&apos;t clean selected ({n})
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      {details.map((d, i) => (
        <ItemCard
          key={d.id}
          detail={d}
          index={i}
          total={details.length}
          many={many}
          checked={checked.has(d.id)}
          onCheck={(on) =>
            setChecked((s) => {
              const next = new Set(s);
              if (on) next.add(d.id);
              else next.delete(d.id);
              return next;
            })
          }
          review={review}
          setReview={setReview}
          currency={currency}
          pieceOf={pieceOf}
          imgUrl={imgUrl}
        />
      ))}
    </div>
  );
}

export const reviewReady = (details, review) => canContinue(details, review);

/** Body of "Confirm Response". */
export function ConfirmBody({ details, review, comment, setComment }) {
  return (
    <div className="grid gap-3">
      <div className="rounded-xl bg-jdc-paper p-3 text-[14px] font-bold text-jdc-navy">{confirmSummary(details, review.choice)}</div>
      <p className="m-0 text-[13.5px] leading-normal text-jdc-muted">
        By submitting, you confirm your choice for each item. Items you chose to clean are cleaned at your own risk. You can add a note
        for the shop below (optional).
      </p>
      <textarea
        rows={4}
        value={comment}
        aria-label="Optional comments"
        placeholder="Optional comments"
        onChange={(e) => setComment(e.target.value)}
        className="block w-full resize-y rounded-xl border border-jdc-line px-3.5 py-3 text-[14.5px] text-jdc-navy outline-none placeholder:text-[#9AA3B2] focus:border-jdc-blue"
      />
    </div>
  );
}
