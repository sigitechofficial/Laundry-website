"use client";

/*
 * "Resolved On-Hold Items": each item that was held, the shop's note and what was
 * decided (the customer app's on_hold_resolved_bottom_sheet.dart).
 */

import React from "react";
import ProtoIcon from "../proto/ProtoIcon";
import { cx } from "../ds/cx";
import { heldPieceAddOnsText, outcomeOf, parseRiskText, resolvedPieceLabel } from "../../utilities/onHold";
import { Photo } from "./OnHoldReview";

const TONE = {
  ok: { cls: "bg-[#E7F6EE] text-[#1E8E5A]", icon: "check" },
  back: { cls: "bg-[#FEF3C7] text-[#B45309]", icon: "back" },
  shop: { cls: "bg-[#F1F5F9] text-[#475569]", icon: "close" },
};

export default function ResolvedBody({ details, imgUrl }) {
  return (
    <div className="grid gap-3">
      <p className="m-0 text-center text-[13.5px] text-jdc-muted">What the shop found on these items and what was decided.</p>
      {details.map((d) => {
        const info = parseRiskText(d.description);
        const piece = resolvedPieceLabel(d, details);
        const out = outcomeOf(d);
        const tone = TONE[out.tone];
        const addOns = d.line?.heldPiece ? heldPieceAddOnsText(d.line.heldPiece) : "";
        return (
          <article key={d.id} className="rounded-[18px] border border-jdc-line bg-white p-3">
            <div className="flex items-start gap-3">
              <Photo src={imgUrl(d.onHoldImg)} alt={d.subCategory.name || "Item"} className="size-[84px] flex-none rounded-xl" />
              <div className="grid min-w-0 gap-0.5">
                <strong className="truncate text-[15px] text-jdc-navy">{d.service.name}</strong>
                <span className="text-[12.5px] text-jdc-muted">
                  {d.noOfItems > 1 ? `${d.subCategory.name} · ${d.noOfItems} pieces` : d.subCategory.name}
                </span>
                {piece ? <span className="text-[12.5px] font-bold text-jdc-blue">{piece}</span> : null}
                {addOns ? <span className="text-[12.5px] font-semibold text-jdc-navy">Add-ons on this piece: {addOns}</span> : null}
                {info.risk ? <span className="mt-1 text-[12.5px] font-bold text-jdc-navy">Risk: {info.risk}</span> : null}
                {info.note ? <span className="text-[12.5px] text-jdc-muted">Shop&apos;s note: {info.note}</span> : null}
              </div>
            </div>
            <p className={cx("m-0 mt-2.5 flex items-center gap-2 rounded-[10px] px-2.5 py-2 text-[13px] font-bold", tone.cls)}>
              <ProtoIcon name={tone.icon} size={16} />
              {out.label}
            </p>
            {d.customerNote.trim() ? (
              <p className="m-0 mt-2 text-[12.5px] text-jdc-muted">Your note: {d.customerNote.trim()}</p>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
