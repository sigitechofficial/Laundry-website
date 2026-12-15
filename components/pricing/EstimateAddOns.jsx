"use client";

import { useId } from "react";
import Dialog from "../ds/Dialog";
import { cx } from "../ds/cx";
import * as ui from "../booking/ui";

/*
 * Add-ons of one estimate line: for each add-on, on how many of the pieces it goes.
 * `line` is the estimate line, `addOns` what its item offers (utilities/estimateAddons.js).
 */

const STEP =
  "flex size-9 flex-none cursor-pointer items-center justify-center rounded-[10px] border border-jdc-line bg-white text-[18px] font-semibold leading-none text-jdc-navy hover:border-jdc-blue disabled:cursor-not-allowed disabled:opacity-40";

export default function EstimateAddOns({ line, addOns, price, onSet, onClose }) {
  const titleId = useId();
  return (
    <Dialog open={Boolean(line)} onClose={onClose} labelledBy={titleId} width="md">
      <div className={ui.MODAL_HEAD}>
        <b id={titleId}>{line ? `Add-ons for ${line.name}` : "Add-ons"}</b>
        <button type="button" className={ui.MODAL_X} onClick={onClose}>Close</button>
      </div>
      <ul className="modal-scroll m-0 max-h-[55vh] list-none overflow-y-auto px-6 py-2">
        {addOns.map((a) => {
          const qty = line?.addOns?.[a.id]?.qty ?? 0;
          return (
            <li key={a.id} className="flex items-center gap-3 border-t border-jdc-line py-3 first:border-t-0">
              <span className="min-w-0 flex-1 text-[15px] font-semibold text-jdc-navy">
                {a.name}
                <small className="block text-[13px] font-medium text-jdc-muted">
                  {price(a.price)} a piece{qty > 0 && line.qty > 1 ? ` · on ${qty} of ${line.qty} pieces` : ""}
                </small>
              </span>
              <button type="button" className={STEP} disabled={qty === 0} onClick={() => onSet(a, qty - 1)} aria-label={`Remove ${a.name}`}>−</button>
              <output className="min-w-[18px] text-center font-bold text-jdc-navy">{qty}</output>
              <button type="button" className={STEP} disabled={!line || qty >= line.qty} onClick={() => onSet(a, qty + 1)} aria-label={`Add ${a.name}`}>+</button>
            </li>
          );
        })}
      </ul>
      <div className={ui.MODAL_FOOT}>
        <button type="button" className={cx(ui.BTN, ui.BTN_BLOCK, "h-12 rounded-xl text-[15px]")} onClick={onClose}>Done</button>
      </div>
    </Dialog>
  );
}
