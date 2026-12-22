"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import ProtoIcon from "./proto/ProtoIcon";
import { checkReferralCode } from "../utilities/accountApi";
import { isSignedInFromStorage, referralCodeFromSearch, storeReferralCode } from "../utilities/referral";

/*
 * Friend's ?ref= link (mounted once in src/app/layout.js).
 *
 * On a page opened with ?ref=CODE the code is kept for 30 days (utilities/referral.js), so the
 * sign-up form can fill it in later. A visitor who is not signed in also sees a small note,
 * "Amina invited you — £10 off …", once the backend says the code works
 * (GET customer/referral/check). Codes that do not work, and any error, show nothing.
 * Runs only in the browser, after the page has loaded.
 */
export default function ReferralCapture() {
  const [invite, setInvite] = useState(null);

  useEffect(() => {
    const code = storeReferralCode(referralCodeFromSearch(window.location.search));
    if (!code || isSignedInFromStorage()) return undefined;
    if (window.location.pathname.startsWith("/sign-in")) return undefined; // the form shows the code there
    let live = true;
    checkReferralCode(code)
      .then(({ data }) => {
        if (live && data?.valid) setInvite(data);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  if (!invite) return null;

  const who = invite.inviterFirstName ? `${invite.inviterFirstName} invited you` : "A friend invited you";

  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-[calc(16px+env(safe-area-inset-bottom))] z-jdc-dropdown mx-auto flex max-w-[440px] items-start gap-3 rounded-[18px] border border-jdc-line bg-white p-4 shadow-[0_12px_32px_rgba(16,24,40,0.16)] max-[720px]:p-3.5"
    >
      <span className="flex size-10 flex-none items-center justify-center rounded-xl bg-[#F1F3F7] text-jdc-navy">
        <ProtoIcon name="ntGift" size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="m-0 text-[15px] font-bold leading-[1.35] text-jdc-navy">{who}</p>
        <p className="m-0 mt-0.5 text-[13.5px] leading-[1.45] text-jdc-muted">
          {invite.offerLabel ? `${invite.offerLabel}. ` : ""}Sign up to get it.
        </p>
        <Link
          href="/sign-in?signup=1"
          className="mt-2.5 inline-flex h-9 items-center rounded-jdc-pill bg-jdc-blue px-4 text-[14px] font-bold text-white no-underline transition-colors hover:bg-jdc-blue-dark"
          onClick={() => setInvite(null)}
        >
          Sign up
        </Link>
      </div>
      <button
        type="button"
        aria-label="Close"
        className="-mr-1 -mt-1 flex size-8 flex-none cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-jdc-muted hover:bg-jdc-paper hover:text-jdc-navy"
        onClick={() => setInvite(null)}
      >
        <ProtoIcon name="close" size={16} />
      </button>
    </div>
  );
}
