"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import PageShell from "../ds/PageShell";
import ProtoIcon from "../proto/ProtoIcon";
import { cx } from "../ds/cx";
import { BACK_LABEL, BACK_ROUND, TITLE_ROW } from "../booking/ui";

const BACK_BTN =
  "inline-flex items-center gap-2 mb-3 py-[6px] px-0 border-0 bg-transparent text-[15px] font-semibold text-jdc-navy cursor-pointer no-underline hover:text-jdc-blue";

/**
 * Page frame for /support pages, the same as the account pages (profile):
 * solid header, back + heading, short lead, then the content in a centred column.
 * backHref: a link; otherwise onBack, otherwise browser back.
 */
export default function SupportFrame({ title, lead, aside, backHref, onBack, children }) {
  const router = useRouter();
  return (
    <PageShell header="solid" clientOnly>
      <div className="px-jdc-gutter pb-20 pt-10 max-[720px]:pb-12 max-[720px]:pt-5">
        <div className="mx-auto my-0 max-w-[820px]">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <div className={cx(TITLE_ROW, "min-w-0")}>
              {backHref ? (
                <Link href={backHref} className={cx(BACK_BTN, BACK_ROUND)}>
                  <ProtoIcon name="back" size={16} />
                  <span className={BACK_LABEL}>Back</span>
                </Link>
              ) : (
                <button type="button" className={cx(BACK_BTN, BACK_ROUND)} onClick={onBack || (() => router.back())}>
                  <ProtoIcon name="back" size={16} />
                  <span className={BACK_LABEL}>Back</span>
                </button>
              )}
              <h1 className="m-0 mt-1 font-display text-[32px] font-bold leading-[1.15] tracking-[-0.02em] text-jdc-navy max-[720px]:mt-0 max-[720px]:text-[28px]">
                {title}
              </h1>
            </div>
            {aside ? <div className="flex-none max-[720px]:hidden">{aside}</div> : null}
          </div>
          {lead ? (
            <p className="m-[8px_0_24px] max-w-[600px] text-[16px] text-jdc-muted max-[720px]:mb-5 max-[720px]:text-[15px]">{lead}</p>
          ) : (
            <div className="h-6 max-[720px]:h-5" />
          )}
          {aside ? <div className="-mt-1 mb-5 hidden max-[720px]:block">{aside}</div> : null}
          {children}
        </div>
      </div>
    </PageShell>
  );
}
