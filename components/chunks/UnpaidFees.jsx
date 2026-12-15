"use client";

import { useCallback, useEffect, useState } from "react";
import ProtoIcon from "../proto/ProtoIcon";
import EmptyState from "../ds/EmptyState";
import { Bone } from "../ds/Skeleton";
import { getOutstandingFees } from "../../utilities/accountApi";
import { feesSummary, parseFees } from "../../utilities/accountFormat";

/*
 * Profile -> Unpaid fees (the app's UnpaidFeesScreen).
 * Cancellation / no-show / reschedule / storage fees that could not be charged at the
 * time (e.g. on a cash order). There is no pay button: they are added to the next
 * order's bill. From `blockThreshold` orders with unpaid fees, cash is not offered.
 *
 * API: GET customer/outstandingFees.
 */

const WRAP = "grid w-full gap-3.5 xl:max-w-[859px]";

const FEE_ICON = {
  cancellation: "xCircle",
  no_show: "person",
  reschedule: "calendar",
  storage: "bag",
};

export default function UnpaidFees() {
  const [fees, setFees] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | ready | error

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const { data } = await getOutstandingFees();
      setFees(parseFees(data));
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (status === "loading" && !fees) {
    return (
      <div className={WRAP}>
        <span className="sr-only" role="status">Loading your unpaid fees…</span>
        <Bone className="h-[150px] w-full rounded-[20px]" />
        <Bone className="h-[140px] w-full rounded-[20px]" />
      </div>
    );
  }

  if (!fees) {
    return (
      <EmptyState
        className="w-full xl:max-w-[859px]"
        icon="receipt"
        title="Could not load your unpaid fees."
        text="Please check your connection and try again."
        actions={[{ label: "Try again", onClick: () => load() }]}
      />
    );
  }

  const heroP = "m-0 mt-2 text-[14px] leading-[1.55] text-white/[0.82]";

  return (
    <div className={WRAP}>
      {/* total (navy card, like the credit balance) */}
      <section
        className="rounded-[20px] bg-[linear-gradient(135deg,var(--jdc-navy)_0%,var(--jdc-navy-deep)_100%)] px-6 py-6 text-white max-[720px]:px-[18px] max-[720px]:py-[22px]"
        aria-labelledby="ufTotal"
      >
        <p id="ufTotal" className="m-0 text-[12.5px] font-bold uppercase tracking-[0.08em] text-white/70">
          Unpaid fees
        </p>
        <p className="m-0 mt-1 break-words font-display text-[34px] font-bold leading-[1.25]">{fees.totalText}</p>
        <p className={heroP}>{feesSummary(fees)}</p>
        {fees.owed && fees.cashBlocked ? (
          <p className={heroP}>Cash is not available until these fees are paid. Please book your next order with a card.</p>
        ) : null}
      </section>

      {/* the fees */}
      <section className="overflow-hidden rounded-[20px] border border-jdc-line bg-white" aria-labelledby="ufList">
        <h2 id="ufList" className="m-0 border-b border-jdc-line px-5 py-4 font-display text-[17px] font-bold text-jdc-navy max-[720px]:px-4">
          Fees
        </h2>
        {fees.items.length === 0 ? (
          <p className="m-0 px-7 py-12 text-center text-[14px] leading-[1.45] text-jdc-muted">You have no unpaid fees.</p>
        ) : (
          <ul className="m-0 list-none p-0">
            {fees.items.map((f) => (
              <li key={f.id} className="flex items-start gap-3.5 border-t border-jdc-line px-5 py-3.5 first:border-t-0 max-[720px]:px-4">
                <span className="flex size-[42px] flex-none items-center justify-center rounded-xl border border-jdc-line bg-[#F1F3F7] text-jdc-navy">
                  <ProtoIcon name={FEE_ICON[f.feeType] || "receipt"} size={20} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="m-0 text-[15px] font-semibold text-jdc-navy">{f.title}</p>
                  {f.reason ? <p className="m-0 mt-0.5 break-words text-[13px] leading-[1.4] text-jdc-muted">{f.reason}</p> : null}
                  {f.details ? <p className="m-0 mt-0.5 break-words text-[13px] text-jdc-muted">{f.details}</p> : null}
                </div>
                <span className="flex-none whitespace-nowrap text-[14.5px] font-bold text-[#C0392B]">{f.amountText}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* how it works */}
      <section className="rounded-[20px] border border-jdc-line bg-jdc-paper px-5 py-4 max-[720px]:px-4" aria-labelledby="ufHow">
        <h2 id="ufHow" className="m-0 font-display text-[16px] font-bold text-jdc-navy">
          How it works
        </h2>
        <div className="mt-2 grid gap-1.5 text-[14px] leading-[1.5] text-jdc-muted [&>p]:m-0">
          <p>
            A cancellation, no-show, reschedule or storage fee we could not charge at the time (for example on a cash order) stays as an
            unpaid fee.
          </p>
          <p>It is added to your next order&apos;s bill. You pay it with that order.</p>
          {fees.blockThreshold ? (
            <p>If you have unpaid fees from {fees.blockThreshold} or more orders, you can only pay by card until they are paid.</p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
