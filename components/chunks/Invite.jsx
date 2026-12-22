"use client";

import { useCallback, useEffect, useState } from "react";
import { addToast } from "@heroui/react";
import ProtoIcon from "../proto/ProtoIcon";
import EmptyState from "../ds/EmptyState";
import { Bone } from "../ds/Skeleton";
import { cx } from "../ds/cx";
import { applyReferralCode, getReferral } from "../../utilities/accountApi";
import { formatDate } from "../../utilities/accountFormat";
import {
  clearStoredReferralCode,
  friendStatusLabel,
  friendStatusTone,
  invitedByStatus,
  normaliseReferralCode,
  offerForThem,
  readStoredReferralCode,
  referralMoney,
} from "../../utilities/referral";

/*
 * Profile -> Invite friends (look from the prototype account-invite.html, .rf-*).
 *
 * API: GET customer/referral -> the customer's own code + link, the friend's offer, the
 * reward, terms, stats and the friends who joined with the code; POST customer/referral/apply
 * adds a friend's code (only while `canAddCode`). When referrals are switched off the code
 * and offer are null: a calm "not running" card, but stats and friends still show.
 * Helpers: utilities/referral.js.
 */

const LABEL = "m-0 mb-2.5 text-[12px] font-bold uppercase tracking-[0.12em] text-jdc-muted";
const CARD = "rounded-[20px] border border-jdc-line bg-white max-[720px]:rounded-[18px]";
const SHARE_BTN =
  "flex h-16 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[14px] border border-jdc-line bg-white text-[13px] font-semibold text-jdc-navy no-underline transition-colors hover:border-[#C5CEDD] hover:bg-jdc-mist max-[720px]:h-[62px] max-[720px]:text-[12.5px] [&_svg]:text-jdc-navy";
const PERK = "flex items-start gap-3.5 rounded-2xl border border-jdc-line bg-white p-4";
const PERK_IC = "flex size-[42px] flex-none items-center justify-center rounded-xl bg-[#F1F3F7] text-jdc-navy";
const PILL_BTN =
  "inline-flex cursor-pointer items-center gap-[7px] rounded-jdc-pill border-0 bg-jdc-blue-tint px-3.5 py-[7px] text-[13.5px] font-bold text-jdc-blue hover:bg-[#DCE9FF]";

const TONE = {
  success: "bg-[#E7F6EE] text-[#1E8E5A]",
  info: "bg-jdc-blue-tint text-jdc-blue",
  warning: "bg-[#FFF4DB] text-[#8A5A00]",
  danger: "bg-[#FDECEA] text-[#C0392B]",
  muted: "bg-[#F1F3F7] text-[#5B6478]",
};

async function copyText(text, message) {
  try {
    await navigator.clipboard.writeText(text);
    addToast({ title: message, color: "success" });
  } catch {
    addToast({ title: "Could not copy. Please copy it manually.", color: "warning" });
  }
}

function Badge({ tone = "muted", children, className }) {
  return (
    <span
      className={cx(
        "inline-flex items-center rounded-jdc-pill px-2.5 py-[3px] text-[12.5px] font-semibold leading-[1.35]",
        TONE[tone] || TONE.muted,
        className
      )}
    >
      {children}
    </span>
  );
}

function Stat({ value, label, sub }) {
  return (
    <div className="min-w-0 rounded-2xl border border-jdc-line bg-white px-4 py-3.5 text-center max-[720px]:px-3 max-[720px]:py-3">
      <p className="m-0 break-words font-display text-[24px] font-bold leading-[1.15] text-jdc-navy max-[720px]:text-[21px]">{value}</p>
      <p className="m-0 mt-1 text-[13px] leading-[1.35] text-jdc-muted">{label}</p>
      {sub ? <p className="m-0 mt-0.5 text-[12px] font-semibold leading-[1.35] text-jdc-blue">{sub}</p> : null}
    </div>
  );
}

/** "Invited by Amina: £10 off your first order …" and where that code stands. */
function InvitedBy({ invitedBy }) {
  const st = invitedByStatus(invitedBy.status);
  return (
    <div className={cx(CARD, "flex items-start gap-3.5 px-5 py-4 max-[720px]:px-4")}>
      <span className={PERK_IC}>
        <ProtoIcon name="ntGift" size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="m-0 text-[15px] font-semibold leading-[1.4] text-jdc-navy">
          Invited by {invitedBy.name || "a friend"}
          {invitedBy.offerLabel ? <span className="font-normal text-jdc-text">: {invitedBy.offerLabel}</span> : null}
        </p>
        {st.label ? (
          <Badge tone={st.tone} className="mt-2">
            {st.label}
          </Badge>
        ) : null}
        {invitedBy.status === "ready" && invitedBy.expiresAt ? (
          <p className="m-0 mt-1.5 text-[13px] text-jdc-muted">Use it by {formatDate(invitedBy.expiresAt)}</p>
        ) : null}
      </div>
    </div>
  );
}

/** "Have a friend's code?" box, shown while the customer can still add one. */
function AddCode({ onApplied }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // a code from a friend's ?ref= link is filled in for them
    const stored = readStoredReferralCode();
    if (stored) setCode(stored);
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    const clean = normaliseReferralCode(code);
    if (!clean) {
      setError("Enter your friend's code.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { data, message } = await applyReferralCode(clean);
      clearStoredReferralCode();
      setCode("");
      addToast({ title: message || "Code added", color: "success" });
      onApplied(data);
    } catch (err) {
      setError(err?.message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className={cx(CARD, "px-5 py-4 max-[720px]:px-4")} onSubmit={submit} noValidate>
      <label htmlFor="rfFriendCode" className="m-0 block text-[15px] font-semibold text-jdc-navy">
        Have a friend&rsquo;s code?
      </label>
      <p className="m-0 mt-0.5 text-[13px] text-jdc-muted">Add it before your first order to get their offer.</p>
      <div className="mt-3 flex gap-2.5">
        <input
          id="rfFriendCode"
          value={code}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase());
            if (error) setError("");
          }}
          placeholder="e.g. JDCK7M2QX"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={40}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={error ? "rfFriendCodeError" : undefined}
          className={cx(
            "h-12 min-w-0 flex-1 rounded-xl border-[1.5px] bg-white px-4 text-[16px] font-semibold uppercase tracking-[0.04em] text-jdc-text outline-none transition-[border-color,box-shadow] placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-[#8a93a8] focus:border-jdc-blue focus:shadow-[0_0_0_4px_rgba(2,120,254,0.14)]",
            error ? "border-jdc-danger" : "border-jdc-line hover:border-jdc-line-strong"
          )}
        />
        <button
          type="submit"
          disabled={busy}
          className="inline-flex h-12 flex-none cursor-pointer items-center justify-center gap-2 rounded-jdc-pill border-0 bg-jdc-blue px-5 text-[15px] font-bold text-white transition-colors hover:bg-jdc-blue-dark disabled:cursor-not-allowed disabled:bg-[#B9C3D8]"
        >
          {busy ? <span className="inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true" /> : null}
          Apply
        </button>
      </div>
      {error ? (
        <p id="rfFriendCodeError" role="alert" className="m-0 mt-2 text-[13px] font-semibold text-jdc-danger">
          {error}
        </p>
      ) : null}
    </form>
  );
}

export default function Invite() {
  const [ref, setRef] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [canShare, setCanShare] = useState(false);

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const { data } = await getReferral();
      setRef(data || {});
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    load();
    setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
  }, [load]);

  // A kept ?ref= code is of no more use once a code is linked or can no longer be added.
  useEffect(() => {
    if (ref && (ref.invitedBy || ref.canAddCode === false)) clearStoredReferralCode();
  }, [ref]);

  if (status === "loading" && !ref) {
    return (
      <div className="grid gap-[22px] max-[720px]:gap-[18px]">
        <span className="sr-only" role="status">
          Loading your invite code…
        </span>
        <Bone className="h-[190px] w-full rounded-[20px]" />
        <Bone className="h-16 w-full rounded-[14px]" />
        <Bone className="h-[200px] w-full rounded-[20px]" />
      </div>
    );
  }

  if (!ref) {
    return (
      <EmptyState
        icon="ntGift"
        title="Could not load your invite code."
        text="Please check your connection and try again."
        actions={[{ label: "Try again", onClick: () => load() }]}
      />
    );
  }

  const sym = ref.currencySymbol || "£";
  const enabled = Boolean(ref.enabled && ref.code);
  const stats = ref.stats || {};
  const friends = Array.isArray(ref.friends) ? ref.friends : [];
  const terms = Array.isArray(ref.terms) ? ref.terms.filter(Boolean) : [];
  const link = ref.link || "";
  const message = ref.shareMessage || (link ? `${ref.code}: ${link}` : ref.code || "");
  const theirOffer = offerForThem(ref.friendOffer);
  const showStats = enabled || friends.length > 0 || Number(stats.friends) > 0;

  const title = ref.reward ? `Give money off, get ${ref.reward}` : "Give your friends money off";
  const lead = [
    theirOffer ? `Share your code. Your friend gets ${theirOffer}.` : "Share your code with friends.",
    ref.reward ? `You get ${ref.reward} once their first order is delivered and paid.` : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="grid gap-[22px] max-[720px]:gap-[18px]">
      {ref.invitedBy ? <InvitedBy invitedBy={ref.invitedBy} /> : null}

      {enabled ? (
        <>
          {/* Offer + code ticket */}
          <section className="grid grid-cols-[minmax(0,1fr)_320px] items-center gap-7 rounded-[20px] border border-jdc-line bg-white p-7 max-[860px]:grid-cols-1 max-[860px]:gap-[18px] max-[860px]:rounded-[18px] max-[860px]:px-[18px] max-[860px]:py-[22px] max-[860px]:text-center">
            <div className="min-w-0">
              <span className="inline-flex h-7 items-center gap-2 rounded-jdc-pill bg-[#F1F3F7] pl-[11px] pr-3.5 text-[11.5px] font-bold uppercase tracking-[0.08em] text-jdc-navy">
                <ProtoIcon name="ntGift" size={15} />
                Refer a friend
              </span>
              <h2 className="m-0 mt-3 font-display text-[28px] font-bold leading-[1.15] tracking-[-0.01em] text-jdc-navy max-[720px]:text-[24px]">
                {title}
              </h2>
              <p className="m-0 mt-2 max-w-[400px] text-[15px] leading-[1.55] text-jdc-muted max-[860px]:mx-auto">{lead}</p>
            </div>
            <div className="min-w-0 rounded-2xl border border-dashed border-[#C5CEDD] bg-jdc-mist px-[18px] pb-5 pt-[18px] text-center">
              <p className="m-0 text-[11.5px] font-bold uppercase tracking-[0.12em] text-jdc-muted">Your code</p>
              <p className="m-0 mb-2.5 mt-1.5 break-all font-display text-[26px] font-extrabold leading-[1.1] tracking-[0.06em] text-jdc-navy max-[720px]:text-[24px]">
                {ref.code}
              </p>
              <button type="button" className={PILL_BTN} onClick={() => copyText(ref.code, "Code copied")}>
                <ProtoIcon name="rfCopy" size={16} />
                <span>Copy code</span>
              </button>
            </div>
          </section>

          {/* Share */}
          <div>
            <p className={LABEL}>Share it your way</p>
            <div className={`grid gap-2.5 max-[720px]:gap-2 ${canShare ? "grid-cols-4" : "grid-cols-3"}`}>
              <a className={SHARE_BTN} href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
                <ProtoIcon name="rfWhatsapp" size={20} />
                WhatsApp
              </a>
              <a
                className={SHARE_BTN}
                href={`mailto:?subject=${encodeURIComponent("Money off your first Just Dry Cleans order")}&body=${encodeURIComponent(message)}`}
              >
                <ProtoIcon name="rfMail" size={20} />
                Email
              </a>
              <button type="button" className={SHARE_BTN} onClick={() => copyText(link || ref.code, "Invite link copied")}>
                <ProtoIcon name="rfLink" size={20} />
                Copy link
              </button>
              {canShare ? (
                <button
                  type="button"
                  className={SHARE_BTN}
                  onClick={() => navigator.share({ title: "Just Dry Cleans", text: message, url: link || undefined }).catch(() => {})}
                >
                  <ProtoIcon name="rfShare" size={20} />
                  More
                </button>
              ) : null}
            </div>
            {/* the message that is shared, with the link in it */}
            <div className="mt-2.5 flex items-start gap-3 rounded-[14px] border border-jdc-line bg-white px-4 py-3">
              <p className="m-0 min-w-0 flex-1 break-words text-[13.5px] leading-[1.5] text-jdc-text">{message}</p>
              <button
                type="button"
                className="flex-none cursor-pointer border-0 bg-transparent p-0 text-[13.5px] font-bold text-jdc-blue hover:underline"
                onClick={() => copyText(message, "Message copied")}
              >
                Copy
              </button>
            </div>
          </div>

          {/* Perks */}
          <div className="grid grid-cols-2 gap-3 max-[860px]:grid-cols-1">
            {ref.reward ? (
              <div className={PERK}>
                <span className={PERK_IC}>
                  <ProtoIcon name="rfWallet" size={20} />
                </span>
                <div className="min-w-0">
                  <p className={`${LABEL} !mb-0.5`}>You get</p>
                  <p className="m-0 mb-1 font-display text-[20px] font-bold leading-[1.15] text-jdc-navy">{ref.reward}</p>
                  <small className="block text-[13.5px] leading-[1.45] text-jdc-muted">
                    For each friend whose first order is delivered and paid
                    {ref.maxRewards ? `, up to ${ref.maxRewards} friend${Number(ref.maxRewards) === 1 ? "" : "s"}` : ""}.
                  </small>
                </div>
              </div>
            ) : null}
            {theirOffer ? (
              <div className={cx(PERK, !ref.reward && "col-span-full")}>
                <span className={PERK_IC}>
                  <ProtoIcon name="rfTag" size={20} />
                </span>
                <div className="min-w-0">
                  <p className={`${LABEL} !mb-0.5`}>They get</p>
                  <p className="m-0 mb-1 font-display text-[17px] font-bold leading-[1.3] text-jdc-navy">{theirOffer}</p>
                  <small className="block text-[13.5px] leading-[1.45] text-jdc-muted">
                    When they sign up with your code <b className="text-jdc-navy">{ref.code}</b>
                    {ref.validDays ? ` and order within ${ref.validDays} day${Number(ref.validDays) === 1 ? "" : "s"}` : ""}.
                  </small>
                </div>
              </div>
            ) : null}
          </div>
        </>
      ) : (
        <section className={cx(CARD, "grid justify-items-center gap-2 px-6 py-9 text-center max-[720px]:px-5 max-[720px]:py-7")}>
          <span className="mb-1 flex size-[52px] items-center justify-center rounded-[14px] bg-[#F1F3F7] text-jdc-navy">
            <ProtoIcon name="ntGift" size={22} />
          </span>
          <h2 className="m-0 font-display text-[20px] font-bold text-jdc-navy">Referral rewards are not running right now</h2>
          <p className="m-0 max-w-[420px] text-[14.5px] leading-normal text-jdc-muted">
            {showStats
              ? "Your friends and any rewards you have earned are still shown below."
              : "When they start again, your code to share with friends will show here."}
          </p>
        </section>
      )}

      {showStats ? (
        <>
          {/* Stats */}
          <div className="grid grid-cols-4 gap-2.5 max-[720px]:grid-cols-2 max-[720px]:gap-2">
            <Stat value={Number(stats.friends) || 0} label="Friends joined" />
            <Stat value={Number(stats.ordered) || 0} label="Ordered" />
            <Stat
              value={Number(stats.rewarded) || 0}
              label="Rewards earned"
              sub={Number(stats.pendingRewards) > 0 ? `${stats.pendingRewards} on the way` : ""}
            />
            <Stat value={referralMoney(stats.earned, sym)} label="Credit earned" />
          </div>

          {/* Friends */}
          <section className={cx(CARD, "overflow-hidden")} aria-labelledby="rfFriends">
            <h2 id="rfFriends" className="m-0 border-b border-jdc-line px-5 py-4 font-display text-[17px] font-bold text-jdc-navy max-[720px]:px-4">
              Your friends
            </h2>
            {friends.length === 0 ? (
              <p className="m-0 px-7 py-10 text-center text-[14px] leading-[1.45] text-jdc-muted max-[720px]:px-5">
                No friends yet. When a friend signs up with your code, they show up here.
              </p>
            ) : (
              <ul className="m-0 list-none p-0">
                {friends.map((f, i) => {
                  const name = String(f.name || "Friend");
                  const reward = Number(f.reward) || 0;
                  return (
                    <li
                      key={`${name}-${f.joinedAt || ""}-${i}`}
                      className="flex items-center gap-3.5 border-t border-jdc-line px-5 py-3.5 first:border-t-0 max-[720px]:gap-3 max-[720px]:px-4"
                    >
                      <span
                        className="flex size-[42px] flex-none items-center justify-center rounded-full bg-[#F1F3F7] font-display text-[16px] font-bold text-jdc-navy"
                        aria-hidden="true"
                      >
                        {name.trim().charAt(0).toUpperCase() || "?"}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="m-0 truncate text-[15px] font-semibold text-jdc-navy">{name}</p>
                        {f.joinedAt ? <p className="m-0 text-[13px] text-jdc-muted">Joined {formatDate(f.joinedAt)}</p> : null}
                        <Badge tone={friendStatusTone(f.status)} className="mt-1.5">
                          {friendStatusLabel(f)}
                        </Badge>
                      </div>
                      {reward > 0 ? (
                        <span className="flex-none whitespace-nowrap text-[14.5px] font-bold text-[#1E8E5A]">+{referralMoney(reward, sym)}</span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      ) : null}

      {ref.canAddCode ? <AddCode onApplied={(data) => (data ? setRef(data) : load())} /> : null}

      {/* Terms */}
      {terms.length ? (
        <section className="px-0.5">
          <p className={LABEL}>How it works</p>
          <ul className="m-0 grid list-none gap-2 p-0">
            {terms.map((t) => (
              <li key={t} className="flex items-start gap-2.5 text-[13.5px] leading-[1.5] text-jdc-muted">
                <span className="mt-[3px] flex-none text-jdc-navy">
                  <ProtoIcon name="check" size={14} />
                </span>
                <span className="min-w-0">{t}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
