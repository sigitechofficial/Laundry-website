"use client";

import { useEffect, useId, useState } from "react";
import Dialog from "../ds/Dialog";
import { cx } from "../ds/cx";
import * as ui from "../booking/ui";
import { itemQty, newLine, pickAddOn, resizeLine, toggleAll, togglePiece } from "../../utilities/estimateAddons";

/*
 * "Add-ons & Lines" of one estimate item, as in the customer app: per line the number of
 * pieces, the add-ons, and which pieces each add-on is on. `edit` is { name, lines, lineId },
 * where `lineId` shows only that line. Nothing changes until "Apply & save".
 */

const ROUND =
  "flex size-8 flex-none cursor-pointer items-center justify-center rounded-full border-0 bg-white text-[18px] leading-none text-jdc-navy hover:bg-jdc-blue-tint disabled:cursor-not-allowed disabled:opacity-40";
const CHIP =
  "cursor-pointer rounded-jdc-pill border border-jdc-line bg-white px-3 py-[6px] text-[13px] font-semibold leading-[1.4] text-jdc-navy hover:border-jdc-blue";
const CHIP_ON = "border-jdc-blue bg-jdc-blue text-white";

function Count({ value, label, min = 0, onChange }) {
  return (
    <span className="inline-flex flex-none items-center gap-1 rounded-jdc-pill border border-jdc-line p-[3px]" role="group" aria-label={label}>
      <button type="button" className={ROUND} disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={`${label}: one less`}>−</button>
      <output className="min-w-[22px] text-center text-[15px] font-bold text-jdc-navy">{value}</output>
      <button type="button" className={ROUND} onClick={() => onChange(value + 1)} aria-label={`${label}: one more`}>+</button>
    </span>
  );
}

function AddOnRow({ addOn, picked, qty, price, onPick, onChange }) {
  const several = qty > 1;
  const count = picked?.pieces ? picked.pieces.length : picked?.qty ?? 0;
  const setPieces = (pieces) => onChange({ ...picked, pieces, qty: pieces.length });
  return (
    <li className="border-t border-jdc-line py-3 first:border-t-0">
      <div className="flex items-center gap-3">
        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
          <input type="checkbox" className="size-[20px] flex-none cursor-pointer accent-jdc-blue" checked={Boolean(picked)} onChange={onPick} />
          <span className="min-w-0 text-[15px] font-semibold leading-[1.35] text-jdc-navy">
            {addOn.name}
            <small className="block text-[13px] font-medium text-jdc-muted">{price(addOn.price)} each</small>
          </span>
        </label>
        {picked && !several ? (
          <Count value={picked.qty} min={1} label={addOn.name} onChange={(n) => onChange({ ...picked, qty: n })} />
        ) : null}
      </div>
      {picked && several ? (
        <div className="mt-[10px]" role="group" aria-label={`Pieces with ${addOn.name}`}>
          <span className="block text-[13px] text-jdc-muted">Which pieces?</span>
          <div className="mt-[6px] flex flex-wrap gap-[6px]">
            {Array.from({ length: qty }, (_, i) => i + 1).map((p) => {
              const on = picked.pieces.includes(p);
              return (
                <button key={p} type="button" aria-pressed={on} className={cx(CHIP, on && CHIP_ON)} onClick={() => setPieces(togglePiece(picked.pieces, p))}>
                  Piece {p}
                </button>
              );
            })}
            <button type="button" aria-pressed={count === qty} className={cx(CHIP, count === qty && CHIP_ON)} onClick={() => setPieces(toggleAll(picked.pieces, qty))}>
              All
            </button>
          </div>
          <span className="mt-[6px] block text-[13px] font-semibold text-jdc-navy" aria-live="polite">
            {count ? `${count} of ${qty} pieces · ${price(count * addOn.price)}` : "Tap the pieces it is for"}
          </span>
        </div>
      ) : null}
    </li>
  );
}

export default function EstimateAddOns({ edit, addOns, price, onSave, onClose }) {
  const titleId = useId();
  const [draft, setDraft] = useState([]);
  useEffect(() => {
    if (edit) setDraft(edit.lines.length ? edit.lines : [newLine()]);
  }, [edit]);

  const change = (id, next) => setDraft((prev) => prev.map((l) => (l.id === id ? next(l) : l)));
  const shown = edit?.lineId ? draft.filter((l) => l.id === edit.lineId) : draft;
  const pieces = itemQty(shown);
  const units = shown.flatMap((l) => l.addOns).reduce((n, a) => n + (a.pieces ? a.pieces.length : a.qty), 0);

  return (
    <Dialog open={Boolean(edit)} onClose={onClose} labelledBy={titleId} width="lg">
      <div className={ui.MODAL_HEAD}>
        <span className="min-w-0">
          <b id={titleId} className="block">{edit?.lineId ? "Line add-ons" : "Add-ons & lines"}</b>
          <small className="block text-[14px] font-medium text-jdc-muted">{edit?.name}</small>
        </span>
        <button type="button" className={ui.MODAL_X} onClick={onClose}>Close</button>
      </div>
      <div className="modal-scroll grid max-h-[58vh] gap-3 overflow-y-auto px-6 py-4 max-[720px]:px-4">
        {shown.map((l) => (
          <section key={l.id} className="rounded-[16px] border border-jdc-line px-[14px] pt-3" aria-label={`Line ${draft.indexOf(l) + 1}`}>
            <div className="flex items-center gap-[10px] border-b border-jdc-line pb-3">
              <span className="flex-none rounded-[8px] bg-jdc-blue-tint px-[10px] py-1 text-[13px] font-bold text-jdc-blue">Line {draft.indexOf(l) + 1}</span>
              <Count value={l.qty} label="Pieces" onChange={(n) => change(l.id, (x) => resizeLine(x, n, true))} />
            </div>
            <ul className="m-0 list-none p-0">
              {addOns.map((a) => (
                <AddOnRow
                  key={a.id}
                  addOn={a}
                  qty={l.qty}
                  price={price}
                  picked={l.addOns.find((x) => x.id === a.id)}
                  onPick={() =>
                    change(l.id, (x) => ({
                      ...x,
                      addOns: x.addOns.some((y) => y.id === a.id) ? x.addOns.filter((y) => y.id !== a.id) : [...x.addOns, pickAddOn(a, x.qty)],
                    }))
                  }
                  onChange={(next) => change(l.id, (x) => ({ ...x, addOns: x.addOns.map((y) => (y.id === a.id ? next : y)) }))}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className={ui.MODAL_FOOT}>
        <p className="m-0 mb-3 text-[13px] text-jdc-muted" aria-live="polite">
          {pieces} item{pieces === 1 ? "" : "s"}{units ? ` · ${units} add-on${units === 1 ? "" : "s"}` : ""}
        </p>
        <button type="button" className={cx(ui.BTN, ui.BTN_BLOCK, "h-12 rounded-xl text-[15px]")} onClick={() => onSave(draft)}>Apply & save</button>
      </div>
    </Dialog>
  );
}
