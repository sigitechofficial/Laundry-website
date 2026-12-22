"use client";

import { useEffect, useMemo, useState } from "react";
import Button, { buttonClass } from "../ds/Button";
import PageHero from "../ds/PageHero";
import PageShell from "../ds/PageShell";
import { Container } from "../ds/Layout";
import { StoreBadges } from "../ds/StoreBadges";
import ProtoIcon from "../proto/ProtoIcon";
import { checkReferralCode } from "../../utilities/accountApi";
import {
  APP_STORE_URL,
  androidIntentUrl,
  appSchemeUrl,
  detectPlatform,
  playStoreUrl,
} from "../../utilities/appLinks";
import {
  clearStoredReferralCode,
  isSignedInFromStorage,
  normaliseReferralCode,
  storeReferralCode,
} from "../../utilities/referral";

const PANEL =
  "rounded-jdc-lg border border-jdc-line bg-jdc-white p-8 max-[720px]:rounded-[20px] max-[720px]:px-[18px] max-[720px]:py-[22px]";
const H2 = "m-0 font-display text-[22px] font-bold tracking-[-0.01em] text-jdc-navy max-[720px]:text-[19px]";
const MUTED = "m-0 text-[15px] leading-[1.55] text-jdc-muted";

/*
 * https://www.justdrycleans.com/invite/<code>: a friend's invite, when the app did not open it.
 *
 * Phones with the app installed never see this page (App Links / Universal Links open the app).
 * Here:
 *  - Android: tries the app once (intent link), which falls back to Google Play with the code as
 *    the install referrer; the app fills the code in at sign-up after install.
 *  - iPhone/iPad: App Store button (copies the code first) and "Open in the app".
 *  - Computer: sign up on the website (the code is kept for 30 days and fills the form).
 * The code is checked with GET customer/referral/check; a code that does not work says so.
 */
export default function InviteLanding({ rawCode }) {
  const code = useMemo(() => normaliseReferralCode(rawCode), [rawCode]);
  const [platform, setPlatform] = useState(null);
  const [state, setState] = useState({ status: "checking" });
  const [signedIn, setSignedIn] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setPlatform(detectPlatform(navigator.userAgent, navigator.maxTouchPoints || 0));
    setSignedIn(isSignedInFromStorage());
  }, []);

  useEffect(() => {
    if (!code) {
      setState({ status: "invalid" });
      return undefined;
    }
    let live = true;
    storeReferralCode(code);
    checkReferralCode(code)
      .then(({ data }) => {
        if (!live) return;
        if (data?.valid) {
          setState({ status: "valid", invite: data });
        } else {
          clearStoredReferralCode();
          setState({ status: "invalid", reason: data?.reason });
        }
      })
      // Could not check (offline, rate limit): keep the code and still offer the app.
      .catch(() => live && setState({ status: "unchecked" }));
    return () => {
      live = false;
    };
  }, [code]);

  // Android: open the app if it is installed, else Google Play with the code. Once per visit,
  // so coming back from the store shows this page instead of bouncing again.
  useEffect(() => {
    if (platform !== "android" || state.status !== "valid") return;
    const key = `jdcInviteTried:${code}`;
    try {
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, "1");
    } catch {
      // Storage blocked: still try once for this page view.
    }
    window.location.href = androidIntentUrl(code);
  }, [platform, state.status, code]);

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard refused: the code stays on screen to type.
    }
  };

  const usable = state.status === "valid" || state.status === "unchecked";
  const invite = state.invite;
  const who = invite?.inviterFirstName ? `${invite.inviterFirstName} invited you` : "A friend invited you";
  const offer = invite?.offerLabel;

  return (
    <PageShell header="overlay">
      <PageHero
        size="sm"
        title={
          usable ? (
            <>
              {invite?.inviterFirstName || "A friend"} <span>invited you.</span>
            </>
          ) : (
            <>
              Laundry, <span>collected and delivered.</span>
            </>
          )
        }
        lead={
          usable
            ? offer
              ? `${offer} at Just Dry Cleans. Get the app or sign up to use it.`
              : "Join Just Dry Cleans with your friend's code."
            : "Dry cleaning and laundry, picked up from your door and back in 24 hours."
        }
      />
      <section className="px-0 pb-20 pt-10 max-[720px]:pb-12 max-[720px]:pt-6">
        <Container>
          <div className="mx-auto grid max-w-[640px] gap-5 [&>*]:min-w-0">
            {state.status === "checking" ? (
              <div className={PANEL} aria-busy="true">
                <p className={MUTED}>Checking your invite…</p>
              </div>
            ) : null}

            {state.status === "invalid" ? (
              <div className={PANEL} role="status">
                <h2 className={H2}>This invite link doesn&rsquo;t work</h2>
                <p className={`${MUTED} mt-2`}>
                  {state.reason || "The code in it is not valid."} You can still get the app or sign up, and ask
                  your friend for their code.
                </p>
              </div>
            ) : null}

            {usable ? (
              <div className={PANEL}>
                <div className="flex items-start gap-3">
                  <span className="flex size-11 flex-none items-center justify-center rounded-xl bg-[#F1F3F7] text-jdc-navy">
                    <ProtoIcon name="ntGift" size={22} />
                  </span>
                  <div className="min-w-0">
                    <h2 className={H2}>{who}</h2>
                    {offer ? <p className={`${MUTED} mt-1`}>{offer}.</p> : null}
                  </div>
                </div>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-jdc-line bg-[#F7F8FA] px-5 py-4">
                  <div className="min-w-0">
                    <p className="m-0 text-[12px] font-bold uppercase tracking-[0.08em] text-jdc-muted">Your friend&rsquo;s code</p>
                    <p className="m-0 font-display text-[26px] font-bold tracking-[0.12em] text-jdc-navy">{code}</p>
                  </div>
                  <button
                    type="button"
                    onClick={copyCode}
                    className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-jdc-pill border border-jdc-line bg-white px-4 text-[14px] font-bold text-jdc-blue"
                  >
                    <ProtoIcon name="rfCopy" size={16} />
                    {copied ? "Copied" : "Copy code"}
                  </button>
                </div>
                <p className={`${MUTED} mt-3 text-[14px]`}>
                  {platform === "ios"
                    ? "Enter this code when you create your account in the app."
                    : platform === "android"
                      ? "Install the app from this page and the code is added when you sign up."
                      : "We\u2019ll add it for you when you sign up on this website."}
                  {invite?.validDays ? ` Use the offer within ${invite.validDays} days of joining.` : ""}
                </p>
              </div>
            ) : null}

            {state.status !== "checking" ? (
              <div className={PANEL}>
                {platform === "android" ? (
                  <>
                    <h2 className={H2}>Get the app</h2>
                    <p className={`${MUTED} mt-1`}>Book a collection in a few taps and follow your order live.</p>
                    <div className="mt-5 grid gap-3">
                      <a href={usable ? androidIntentUrl(code) : playStoreUrl()} className={buttonClass({ block: true })}>
                        {usable ? "Open in the app" : "Get it on Google Play"}
                      </a>
                      {usable ? (
                        <a href={playStoreUrl(code)} className={buttonClass({ variant: "ghost", block: true })}>
                          Get it on Google Play
                        </a>
                      ) : null}
                    </div>
                  </>
                ) : platform === "ios" ? (
                  <>
                    <h2 className={H2}>Get the app</h2>
                    <p className={`${MUTED} mt-1`}>Book a collection in a few taps and follow your order live.</p>
                    <div className="mt-5 grid gap-3">
                      <a
                        href={APP_STORE_URL}
                        onClick={() => {
                          if (usable) navigator.clipboard?.writeText(code).catch(() => {});
                        }}
                        className={buttonClass({ block: true })}
                      >
                        Download on the App Store
                      </a>
                      {usable ? (
                        <a href={appSchemeUrl(code)} className={buttonClass({ variant: "ghost", block: true })}>
                          I have the app: open it
                        </a>
                      ) : null}
                    </div>
                  </>
                ) : platform === "other" ? (
                  <>
                    <h2 className={H2}>{signedIn ? "You\u2019re signed in" : "Sign up"}</h2>
                    <p className={`${MUTED} mt-1`}>
                      {signedIn
                        ? "Friend codes are for new accounts, before their first order. Share your own code from your account to give friends the offer."
                        : usable
                          ? "Create your account on the website. Your friend\u2019s code is filled in for you."
                          : "Create your account on the website or in the app."}
                    </p>
                    <div className="mt-5 flex flex-wrap gap-3">
                      {signedIn ? (
                        <Button href="/profile?tab=invite-friend">Invite friends</Button>
                      ) : (
                        <Button href="/sign-in?signup=1">Sign up</Button>
                      )}
                    </div>
                    <p className={`${MUTED} mt-6 text-[14px]`}>
                      On your phone? Open this link there to get the app with the code, or download it:
                    </p>
                    <StoreBadges className="mt-3" googlePlayHref={playStoreUrl(usable ? code : undefined)} />
                  </>
                ) : null}
              </div>
            ) : null}
          </div>
        </Container>
      </section>
    </PageShell>
  );
}
