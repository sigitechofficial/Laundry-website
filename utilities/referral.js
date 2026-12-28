/*
 * Refer a friend: helpers for the ?ref= link, the sign-up code and Profile -> Invite friends
 * (components/chunks/Invite.jsx, components/ReferralCapture.jsx, the sign-in page).
 * Pure functions, tested in referral.test.mjs. API calls: utilities/accountApi.js.
 *
 * A friend's code from a ?ref= link is kept in localStorage for 30 days, so it is still
 * there when the visitor signs up later. It is cleared after sign-up, and when the
 * Invite page shows a code can no longer be added.
 */

export const REFERRAL_STORAGE_KEY = "jdcReferral";
export const REFERRAL_KEEP_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/** "jdc-k7m 2qx" -> "JDCK7M2QX": capitals and digits only, as the backend compares them. */
export function normaliseReferralCode(value) {
  return String(value ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 32);
}

function storageOf(storage) {
  if (storage) return storage;
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** Keeps a friend's code (from a ?ref= link) with the time it was seen. */
export function storeReferralCode(code, { storage, now = Date.now() } = {}) {
  const clean = normaliseReferralCode(code);
  const s = storageOf(storage);
  if (!clean || !s) return "";
  try {
    s.setItem(REFERRAL_STORAGE_KEY, JSON.stringify({ code: clean, savedAt: now }));
  } catch {
    // storage full or blocked: the code is simply not kept
  }
  return clean;
}

/** The kept code, or "" when there is none or it is older than 30 days (then it is removed). */
export function readStoredReferralCode({ storage, now = Date.now() } = {}) {
  const s = storageOf(storage);
  if (!s) return "";
  try {
    const raw = s.getItem(REFERRAL_STORAGE_KEY);
    if (!raw) return "";
    const saved = JSON.parse(raw);
    const code = normaliseReferralCode(saved?.code);
    const savedAt = Number(saved?.savedAt);
    if (!code || !Number.isFinite(savedAt) || now - savedAt > REFERRAL_KEEP_DAYS * DAY_MS || savedAt > now + DAY_MS) {
      s.removeItem(REFERRAL_STORAGE_KEY);
      return "";
    }
    return code;
  } catch {
    try {
      s.removeItem(REFERRAL_STORAGE_KEY);
    } catch {
      // nothing to clean
    }
    return "";
  }
}

export function clearStoredReferralCode({ storage } = {}) {
  const s = storageOf(storage);
  try {
    s?.removeItem(REFERRAL_STORAGE_KEY);
  } catch {
    // nothing to clean
  }
}

/** The ?ref= code of a URL search string ("?ref=JDC…&x=1"), normalised; "" when absent. */
export function referralCodeFromSearch(search) {
  try {
    return normaliseReferralCode(new URLSearchParams(search || "").get("ref"));
  } catch {
    return "";
  }
}

/** Signed in = the loginStatus flag, or a customer (non-guest) access token. Same rule as useAccountSession. */
export function isSignedInFromStorage({ storage } = {}) {
  const s = storageOf(storage);
  if (!s) return false;
  try {
    if (s.getItem("loginStatus")) return true;
    const part = String(s.getItem("accessToken") || "").split(".")[1];
    if (!part) return false;
    const json = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/")));
    return Boolean(json && !json.guest && json.id);
  } catch {
    return false;
  }
}

/** "£5" for whole amounts, "£2.50" otherwise. */
export function referralMoney(amount, symbol = "£") {
  const n = Number(amount);
  const value = Number.isFinite(n) ? n : 0;
  const text = Number.isInteger(value) ? String(value) : value.toFixed(2);
  return `${symbol || ""}${text}`;
}

/**
 * The friend's offer told to the person sharing it: the API words it for the friend
 * ("£10 off your first order …"), the Invite page says "their first order".
 */
export function offerForThem(friendOffer) {
  const text = String(friendOffer || "").trim();
  return text.replace(/\byour\b/g, "their").replace(/\bYour\b/g, "Their");
}

/** Badge colour of a friend's status. */
export function friendStatusTone(status) {
  if (status === "rewarded") return "success";
  if (status === "ordered" || status === "completed") return "info";
  if (status === "review") return "warning";
  if (status === "rejected") return "danger";
  return "muted"; // joined, expired, capped, reversed, refunded
}

const FRIEND_STATUS_FALLBACK = {
  joined: "Joined, no order yet",
  expired: "Offer expired",
  ordered: "First order placed",
  completed: "Completed",
  capped: "Completed (reward limit reached)",
  rewarded: "Reward earned",
  reversed: "Order refunded",
  refunded: "Order refunded",
  review: "Being checked",
  rejected: "Not eligible",
};

export function friendStatusLabel(friend) {
  return String(friend?.statusLabel || "").trim() || FRIEND_STATUS_FALLBACK[friend?.status] || "Joined";
}

/** What the code someone gave this customer is doing now: label + tone. */
export function invitedByStatus(status) {
  switch (status) {
    case "ready":
      return { label: "Ready at checkout \u2014 applies automatically to your first order", tone: "success" };
    case "used":
    case "ordered":
      return { label: "Used on your first order", tone: "info" };
    case "expired":
      return { label: "Expired", tone: "muted" };
    case "review":
      return { label: "Being checked", tone: "warning" };
    case "rejected":
      return { label: "Not available", tone: "danger" };
    default:
      return { label: "", tone: "muted" };
  }
}

/* Reasons after which "add a friend's code later" (Profile -> Invite friends) can still work. */
const ADD_LATER_REASONS = new Set(["REFERRAL_INVALID", "REFERRAL_NOT_ADDED", "REFERRAL_EXISTING_ACCOUNT"]);

/**
 * A Google / Apple sign-in that carried a friend's code answers with data.referral
 * (signInCodeResult, backend services/referrals/referralService.js): added, being checked, or
 * not added and why. The code is optional, so the sign-in went ahead either way.
 * @returns {null | { title, description, color, timeout, keepStoredCode }}
 */
export function referralSignInNotice(referral) {
  if (!referral || typeof referral !== "object") return null;
  const message = String(referral.message || "").trim();
  if (!message) return null;
  const code = String(referral.code || "").trim();
  if (referral.status === "review") {
    return {
      title: "Referral code being checked",
      description: "Thanks! We are checking this referral. Your offer will be ready at checkout once it is approved.",
      color: "primary",
      timeout: 9000,
      keepStoredCode: false,
    };
  }
  if (referral.added) {
    return { title: "Referral code added", description: message.replace(/^Referral code added\.\s*/, "") || message, color: "success", timeout: 7000, keepStoredCode: false };
  }
  const reason = String(referral.reason || "").trim() || "This referral code could not be added.";
  const later = ADD_LATER_REASONS.has(referral.reasonCode);
  return {
    title: code ? `Referral code ${code} not added` : "Referral code not added",
    description: `${reason} You're signed in. The code is optional${
      later ? ": you can add a friend's code in Profile \u2192 Invite friends before your first order." : ", so nothing else is needed."
    }`,
    color: "warning",
    timeout: 12000,
    // An existing account can still add it in Profile (the box is filled from the stored code).
    keepStoredCode: referral.reasonCode === "REFERRAL_EXISTING_ACCOUNT",
  };
}

/*
 * After a Google / Apple / Facebook sign-in that made a new account with no friend's code
 * yet, the backend answers data.referralPrompt (services/referrals/referralService.js
 * signInPrompt). The site then shows the optional "Got a friend's code?" step
 * (src/app/(auth)/friend-code) before going on to book.
 */
const PROMPT_KEY = "jdcReferralPrompt";

/** Where to go after a social sign-in: the code step when the server asks for it, else booking. */
export function afterSocialSignInPath(data) {
  const prompt = data && typeof data === "object" ? data.referralPrompt : null;
  if (!prompt || typeof prompt !== "object") return "/place-order";
  const offer = typeof prompt.friendOffer === "string" ? prompt.friendOffer.trim() : "";
  try {
    sessionStorage.setItem(PROMPT_KEY, JSON.stringify({ friendOffer: offer || null }));
  } catch {
    return "/place-order"; // no storage: the step could not tell it was asked for
  }
  return "/friend-code";
}

/** The stored prompt, or null when the code step was not asked for (opened by hand, used up). */
export function readReferralPrompt() {
  try {
    const raw = sessionStorage.getItem(PROMPT_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw);
    return value && typeof value === "object" ? { friendOffer: typeof value.friendOffer === "string" ? value.friendOffer : null } : null;
  } catch {
    return null;
  }
}

export function clearReferralPrompt() {
  try {
    sessionStorage.removeItem(PROMPT_KEY);
  } catch {
    // nothing stored
  }
}

/** The line under "Got a friend's code?". */
export function friendCodeIntro(friendOffer) {
  const offer = typeof friendOffer === "string" ? friendOffer.trim() : "";
  return offer
    ? `If a friend invited you, enter their code to get ${offer}.`
    : "If a friend invited you, enter their code to get money off your first order.";
}
