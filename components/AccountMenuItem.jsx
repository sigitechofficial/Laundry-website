"use client";

import Icon from "./ds/Icon";
import ProtoIcon from "./proto/ProtoIcon";

/*
 * Account menu row for entries whose icon is in the ProtoIcon set (card, wallet,
 * receipt…), with an optional value before the arrow (e.g. the unpaid fees total in
 * red). Looks the same as DrawerItem.
 */
export default function AccountMenuItem({ icon, text, onClick, trailing, trailingClassName = "text-jdc-navy" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-full items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-left font-body text-[15px] font-semibold text-jdc-navy transition-colors hover:bg-jdc-mist"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-[#F1F3F7] text-[#6B7385]">
        <ProtoIcon name={icon} size={19} />
      </span>
      <span className="min-w-0 flex-1">{text}</span>
      {trailing ? <span className={`shrink-0 text-[14px] font-bold ${trailingClassName}`}>{trailing}</span> : null}
      <Icon name="caretRightThin" size={16} className="shrink-0 text-[#C7CEDA] transition-colors group-hover:text-[#6B7385]" />
    </button>
  );
}
