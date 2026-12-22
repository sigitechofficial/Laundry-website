// node --test utilities/appLinks.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  ANDROID_CERT_SHA256,
  ANDROID_PACKAGE,
  APP_STORE_URL,
  androidIntentUrl,
  appSchemeUrl,
  appleAppSiteAssociation,
  assetLinks,
  detectPlatform,
  inviteUrl,
  playStoreUrl,
} from "./appLinks.js";

test("Google Play link carries the code as the install referrer", () => {
  const url = new URL(playStoreUrl("JDCK7M2QX"));
  assert.equal(url.hostname, "play.google.com");
  assert.equal(url.searchParams.get("id"), ANDROID_PACKAGE);
  const referrer = new URLSearchParams(url.searchParams.get("referrer"));
  assert.equal(referrer.get("ref"), "JDCK7M2QX");
  assert.equal(referrer.get("utm_source"), "referral");
  assert.equal(new URL(playStoreUrl()).searchParams.get("referrer"), null);
});

test("Android intent opens the app, else Google Play with the code", () => {
  const intent = androidIntentUrl("JDCK7M2QX");
  assert.match(intent, /^intent:\/\/invite\/JDCK7M2QX#Intent;/);
  assert.match(intent, /;scheme=justdrycleans;/);
  assert.match(intent, new RegExp(`;package=${ANDROID_PACKAGE.replace(/\./g, "\\.")};`));
  const fallback = decodeURIComponent(intent.match(/S\.browser_fallback_url=([^;]+);/)[1]);
  assert.equal(fallback, playStoreUrl("JDCK7M2QX"));
  assert.ok(intent.endsWith(";end"));
});

test("app scheme and invite links", () => {
  assert.equal(appSchemeUrl("JDCK7M2QX"), "justdrycleans://invite/JDCK7M2QX");
  assert.equal(inviteUrl("JDCK7M2QX"), "https://www.justdrycleans.com/invite/JDCK7M2QX");
  assert.equal(inviteUrl("JDCK7M2QX", "http://localhost:3000/"), "http://localhost:3000/invite/JDCK7M2QX");
  assert.match(APP_STORE_URL, /^https:\/\/apps\.apple\.com\//);
});

test("platform from the browser", () => {
  const android = "Mozilla/5.0 (Linux; Android 14; SM-A065F) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36";
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1";
  const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15";
  assert.equal(detectPlatform(android), "android");
  assert.equal(detectPlatform(iphone), "ios");
  assert.equal(detectPlatform(mac, 5), "ios"); // iPad asking for the desktop site
  assert.equal(detectPlatform(mac, 0), "other");
  assert.equal(detectPlatform(""), "other");
});

test("assetlinks.json: the Android app and its signing certificates", () => {
  const [entry] = assetLinks();
  assert.deepEqual(entry.relation, ["delegate_permission/common.handle_all_urls"]);
  assert.equal(entry.target.namespace, "android_app");
  assert.equal(entry.target.package_name, ANDROID_PACKAGE);
  assert.ok(entry.target.sha256_cert_fingerprints.length >= 1);
  for (const fp of ANDROID_CERT_SHA256) assert.match(fp, /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
});

test("apple-app-site-association: only /invite/ links open the app", () => {
  const { applinks } = appleAppSiteAssociation();
  const [detail] = applinks.details;
  assert.equal(detail.appID, "DHFJ9Z7H5R.com.sigitechnologies.laundrycustomerappios");
  assert.deepEqual(detail.appIDs, [detail.appID]);
  assert.deepEqual(detail.paths, ["/invite/*"]);
  assert.equal(detail.components[0]["/"], "/invite/*");
});
