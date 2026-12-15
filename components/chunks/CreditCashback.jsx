"use client";

import { useCallback, useEffect, useState } from "react";
import ProtoIcon from "../proto/ProtoIcon";
import EmptyState from "../ds/EmptyState";
import { Bone } from "../ds/Skeleton";
import { cx } from "../ds/cx";
import * as ui from "../booking/ui";
import { getCredit } from "../../utilities/accountApi";
import { expiryLine, formatMoney, mergeEntries, otherBalanceLine, parseCredit } from "../../utilities/accountFormat";

/*
 * Profile -> Credit & cashback (the app's CreditScreen).
 * Balance in the customer's currency, what expires and when, credit held in other
 * currencies (pays only invoices in that currency), then the history newest first:
 * cashback earned, credit returned, used on an order, expired, taken back, adjustments.
 *
 * API: GET customer/credit?page=&limit= (20 a page; "Show more" loads the next page).
 */

const WRAP = "grid w-full gap-3.5 xl:max-w-[859px]";
const PAGE_SIZE = 20;

const ENTRY_ICON = {
  EARN: "wallet",
  RESTORE: "repeat",
  SPEND: "receipt",
  EXPIRE: "clock",
  REVERSE: "xCircle",
};

const TONE = { plus: "text-[#1E8E5A]", minus: "text-[#C0392B]", muted: "text-jdc-muted" };

export default function CreditCashback() {
  const [credit, setCredit] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [page, setPage] = useState(1);
  const [more, setMore] = useState("idle"); // idle | loading | error

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const { data } = await getCredit({ page: 1, limit: PAGE_SIZE });
      setCredit(parseCredit(data));
      setPage(1);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const loadMore = async () => {
    setMore("loading");
    try {
      const { data } = await getCredit({ page: page + 1, limit: PAGE_SIZE });
      const next = parseCredit(data);
      setCredit((c) => ({ ...c, total: next.total, entries: mergeEntries(c.entries, next.entries) }));
      setPage((p) => p + 1);
      setMore("idle");
    } catch {
      setMore("error");
    }
  };

  if (status === "loading" && !credit) {
    return (
      <div className={WRAP}>
        <span className="sr-only" role="status">Loading your credit…</span>
        <Bone className="h-[170px] w-full rounded-[20px]" />
        <Bone className="h-[260px] w-full rounded-[20px]" />
      </div>
    );
  }

  if (!credit) {
    return (
      <EmptyState
        className="w-full xl:max-w-[859px]"
        icon="wallet"
        title="Could not load your credit."
        text="Please check your connection and try again."
        actions={[{ label: "Try again", onClick: () => load() }]}
      />
    );
  }

  const s = credit.spendable;
  const expiry = expiryLine(credit);
  const heroP = "m-0 mt-2 text-[14px] leading-[1.55] text-white/[0.82]";

  return (
    <div className={WRAP}>
      {/* balance (navy card, as in the app) */}
      <section
        className="rounded-[20px] bg-[linear-gradient(135deg,var(--jdc-navy)_0%,var(--jdc-navy-deep)_100%)] px-6 py-6 text-white max-[720px]:px-[18px] max-[720px]:py-[22px]"
        aria-labelledby="crBalance"
      >
        <p id="crBalance" className="m-0 text-[12.5px] font-bold uppercase tracking-[0.08em] text-white/70">
          Your credit
        </p>
        <p className="m-0 mt-1 break-words font-display text-[34px] font-bold leading-[1.25]">{formatMoney(s.balance, s.currency)}</p>
        {s.held > 0.004 ? (
          <p className={heroP}>{formatMoney(s.held, s.currency)} is being used on an order that is not paid yet</p>
        ) : null}
        {expiry ? <p className={heroP}>{expiry}</p> : null}
        {credit.others.map((b) => (
          <p key={b.currency.code || "other"} className={heroP}>
            {otherBalanceLine(b)}
          </p>
        ))}
        <p className={heroP}>{credit.howItWorks}</p>
      </section>

      {/* history */}
      <section className="overflow-hidden rounded-[20px] border border-jdc-line bg-white" aria-labelledby="crHistory">
        <h2 id="crHistory" className="m-0 border-b border-jdc-line px-5 py-4 font-display text-[17px] font-bold text-jdc-navy max-[720px]:px-4">
          History
        </h2>
        {credit.entries.length === 0 ? (
          <p className="m-0 px-7 py-12 text-center text-[14px] leading-[1.45] text-jdc-muted">
            No credit yet. Cashback from offers shows up here after delivery.
          </p>
        ) : (
          <ul className="m-0 list-none p-0">
            {credit.entries.map((e) => (
              <li key={e.id} className="flex items-center gap-3.5 border-t border-jdc-line px-5 py-3.5 first:border-t-0 max-[720px]:px-4">
                <span className="flex size-[42px] flex-none items-center justify-center rounded-xl border border-jdc-line bg-[#F1F3F7] text-jdc-navy">
                  <ProtoIcon name={ENTRY_ICON[e.type] || "scales"} size={20} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="m-0 text-[15px] font-semibold text-jdc-navy">{e.title}</p>
                  {e.description ? <p className="m-0 break-words text-[13px] text-jdc-muted">{e.description}</p> : null}
                  {e.date ? <p className="m-0 text-[13px] text-jdc-muted">{e.date}</p> : null}
                </div>
                <span className={cx("flex-none whitespace-nowrap text-[14.5px] font-bold", TONE[e.tone])}>{e.amountText}</span>
              </li>
            ))}
          </ul>
        )}
        {credit.entries.length < credit.total ? (
          <div className="border-t border-jdc-line px-5 py-3 text-center max-[720px]:px-4">
            <button
              type="button"
              className={cx(ui.BTN, ui.BTN_GHOST, "h-11 px-5 text-[14.5px]")}
              disabled={more === "loading"}
              onClick={loadMore}
            >
              {more === "loading" ? <span className={ui.SPIN} aria-hidden="true" /> : null}
              {more === "error" ? "Couldn't load more. Try again" : "Show more"}
            </button>
          </div>
        ) : null}
      </section>
    </div>
  );
}
