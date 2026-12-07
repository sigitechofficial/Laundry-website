"use client";

import Link from "next/link";
import Icon from "../ds/Icon";
import { StatusBadge, fmtDateTime } from "./ui";

const ROW =
  "flex w-full min-w-0 cursor-pointer items-center gap-3.5 rounded-[16px] border border-jdc-line bg-jdc-white px-4 py-3.5 text-left no-underline [transition:border-color_0.2s] hover:border-jdc-line-strong";

/** Ticket summaries as rows: links (hrefFor) or buttons (onOpen). */
export default function TicketRows({ tickets, onOpen, hrefFor, showOrder = true }) {
  return (
    <ul className="m-0 grid list-none gap-2.5 p-0">
      {tickets.map((t) => {
        const inner = (
          <>
            <span className="min-w-0 flex-1">
              <span className="mb-1 flex items-center justify-between gap-3">
                <span className="text-[12.5px] font-bold tracking-[0.02em] text-jdc-muted">{t.ticketNumber}</span>
                <StatusBadge status={t.status} label={t.statusLabel} />
              </span>
              <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <strong className="text-[15.5px] font-bold leading-snug text-jdc-navy">{t.subject}</strong>
                {t.unread ? (
                  <span className="rounded-jdc-pill bg-jdc-blue px-2 py-0.5 text-[11.5px] font-bold text-white">
                    {t.unread} new
                  </span>
                ) : null}
              </span>
              <small className="mt-0.5 block text-[13.5px] text-jdc-muted">
                {[showOrder && t.orderTrackId ? `Order ${t.orderTrackId}` : null, `Updated ${fmtDateTime(t.lastMessageAt || t.createdAt)}`]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </span>
            <Icon name="caretRightThin" size={16} className="flex-none text-[#C7CEDA]" />
          </>
        );
        return (
          <li key={t.id}>
            {hrefFor ? (
              <Link href={hrefFor(t)} className={ROW}>
                {inner}
              </Link>
            ) : (
              <button type="button" className={ROW} onClick={() => onOpen(t)}>
                {inner}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
