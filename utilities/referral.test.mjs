// node --test utilities/referral.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  REFERRAL_STORAGE_KEY,
  clearStoredReferralCode,
  friendStatusLabel,
  friendStatusTone,
  invitedByStatus,
  isSignedInFromStorage,
  normaliseReferralCode,
  offerForThem,
  readStoredReferralCode,
  referralCodeFromSearch,
  referralMoney,
  storeReferralCode,
} from "./referral.js";

function memoryStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}

const DAY = 24 * 60 * 60 * 1000;

test("normaliseReferralCode keeps capitals and digits only", () => {
  assert.equal(normaliseReferralCode(" jdc-k7m 2qx "), "JDCK7M2QX");
  assert.equal(normaliseReferralCode(null), "");
  assert.equal(normaliseReferralCode("x".repeat(40)).length, 32);
});

test("referralCodeFromSearch reads ?ref=", () => {
  assert.equal(referralCodeFromSearch("?ref=jdc-abc12&utm=x"), "JDCABC12");
  assert.equal(referralCodeFromSearch("?utm=x"), "");
  assert.equal(referralCodeFromSearch(""), "");
});

test("stored code is kept for 30 days, then dropped", () => {
  const storage = memoryStorage();
  const now = Date.UTC(2026, 11, 22);
  assert.equal(storeReferralCode("jdc abc", { storage, now }), "JDCABC");
  assert.equal(readStoredReferralCode({ storage, now: now + 29 * DAY }), "JDCABC");
  assert.equal(readStoredReferralCode({ storage, now: now + 31 * DAY }), "");
  assert.equal(storage.getItem(REFERRAL_STORAGE_KEY), null);
});

test("bad stored values are cleaned, clear removes the code", () => {
  const storage = memoryStorage();
  storage.setItem(REFERRAL_STORAGE_KEY, "{not json");
  assert.equal(readStoredReferralCode({ storage }), "");
  assert.equal(storage.getItem(REFERRAL_STORAGE_KEY), null);
  storeReferralCode("JDC1", { storage });
  clearStoredReferralCode({ storage });
  assert.equal(readStoredReferralCode({ storage }), "");
  assert.equal(storeReferralCode("--", { storage }), "");
});

test("isSignedInFromStorage: flag or customer token, not a guest token", () => {
  const storage = memoryStorage();
  assert.equal(isSignedInFromStorage({ storage }), false);
  const tok = (payload) => `x.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.y`;
  storage.setItem("accessToken", tok({ guest: true }));
  assert.equal(isSignedInFromStorage({ storage }), false);
  storage.setItem("accessToken", tok({ id: 7 }));
  assert.equal(isSignedInFromStorage({ storage }), true);
  storage.removeItem("accessToken");
  storage.setItem("loginStatus", "true");
  assert.equal(isSignedInFromStorage({ storage }), true);
});

test("money, offer wording and statuses", () => {
  assert.equal(referralMoney(5, "£"), "£5");
  assert.equal(referralMoney(2.5, "£"), "£2.50");
  assert.equal(referralMoney("x", "£"), "£0");
  assert.equal(offerForThem("£10 off your first order of £20 or more"), "£10 off their first order of £20 or more");
  assert.equal(friendStatusTone("rewarded"), "success");
  assert.equal(friendStatusTone("joined"), "muted");
  assert.equal(friendStatusLabel({ status: "joined", statusLabel: "" }), "Joined, no order yet");
  assert.equal(friendStatusLabel({ status: "ordered", statusLabel: "First order placed" }), "First order placed");
  assert.match(invitedByStatus("ready").label, /^Ready at checkout/);
  assert.equal(invitedByStatus("review").label, "Being checked");
  assert.equal(invitedByStatus("rejected").label, "Not available");
});
