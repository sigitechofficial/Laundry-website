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
  AGENT_ANDROID_CERT_SHA256,
  AGENT_ANDROID_PACKAGE,
  agentIntentUrl,
  AGENT_PLAY_STORE_URL,
  agentSchemeUrl,
  parseBagTagPath,
  parseOrderTrackId,
  parseReceiptPath,
  receiptDestination,
  receiptIntentUrl,
  receiptSchemeUrl,
  receiptUrl,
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
  // Upload key and Google Play's app signing key, both served.
  assert.deepEqual(entry.target.sha256_cert_fingerprints, [
    "0A:41:5E:1F:1D:24:1A:2F:5B:84:71:53:0C:81:15:A8:72:8F:D7:0B:59:38:2B:2D:5E:CE:7F:37:3E:81:FB:71",
    "18:E3:0D:E4:43:6D:FB:53:D6:76:5A:8F:AC:5F:C6:D0:B1:98:4C:10:BB:13:6D:13:DE:5B:A1:58:15:69:36:93",
  ]);
});

test("apple-app-site-association: /invite/ and /r/ (receipts) open the customer app", () => {
  const { applinks } = appleAppSiteAssociation();
  const [detail] = applinks.details;
  assert.equal(detail.appID, "DHFJ9Z7H5R.com.sigitechnologies.laundrycustomerappios");
  assert.deepEqual(detail.appIDs, [detail.appID]);
  assert.deepEqual(detail.paths, ["/invite/*", "/r/*"]);
  assert.deepEqual(
    detail.components.map((c) => c["/"]),
    ["/invite/*", "/r/*"],
  );
});

test("assetlinks.json: the shop app is listed too", () => {
  const links = assetLinks();
  assert.equal(links.length, 2);
  const agent = links.find((l) => l.target.package_name === AGENT_ANDROID_PACKAGE);
  assert.ok(agent);
  assert.deepEqual(agent.target.sha256_cert_fingerprints, [...AGENT_ANDROID_CERT_SHA256]);
  for (const fp of AGENT_ANDROID_CERT_SHA256) assert.match(fp, /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
  // Upload key and Google Play's app signing key, both served.
  assert.deepEqual(agent.target.sha256_cert_fingerprints, [
    "38:A1:8F:9B:77:94:4F:90:ED:C0:77:E3:61:8F:03:98:B7:ED:F2:AB:F0:32:65:8E:60:C4:9D:DE:A9:CA:CC:8C",
    "09:38:D4:78:9B:BA:45:89:E4:93:AD:EC:84:51:39:B7:57:FF:A2:7C:53:BF:DA:91:44:F2:D0:66:53:7B:8E:2E",
  ]);
});

test("apple-app-site-association: /t/ (bag tags) opens the shop app only", () => {
  const { applinks } = appleAppSiteAssociation();
  assert.equal(applinks.details.length, 2);
  const agent = applinks.details[1];
  assert.equal(agent.appID, "3T4CFCQ562.com.sigitechnologies.justlaundryagentios");
  assert.deepEqual(agent.paths, ["/t/*"]);
  assert.deepEqual(agent.components.map((c) => c["/"]), ["/t/*"]);
  assert.ok(!applinks.details[0].paths.includes("/t/*"));
  // Receipts belong to the customer app only.
  assert.ok(!agent.paths.includes("/r/*"));
});

test("bag tag paths", () => {
  assert.deepEqual(parseBagTagPath(["2277-123456", "2"]), { orderTrackId: "2277-123456", bag: 2 });
  assert.deepEqual(parseBagTagPath(["2277-123456"]), { orderTrackId: "2277-123456", bag: null });
  for (const bad of [[], ["hello"], ["2277"], ["0-123456"], ["2277-123456", "0"], ["2277-123456", "x"], ["2277-123456", "1000"], ["2277-123456", "1", "2"]]) {
    assert.equal(parseBagTagPath(bad), null, JSON.stringify(bad));
  }
  assert.equal(agentSchemeUrl("2277-123456", 2), "justdrycleansagent://t/2277-123456/2");
  const intent = agentIntentUrl("2277-123456", 2);
  assert.match(intent, /^intent:\/\/t\/2277-123456\/2#Intent;scheme=justdrycleansagent;package=com\.sigitechnologies\.laundryagentapp;/);
  assert.ok(intent.includes(`S.browser_fallback_url=${encodeURIComponent("https://www.justdrycleans.com/t/2277-123456/2?app=not-opened")};end`));
  assert.ok(agentIntentUrl("2277-123456", null, "https://x.test/").includes(encodeURIComponent("https://x.test/t/2277-123456?app=not-opened")));
  assert.equal(AGENT_PLAY_STORE_URL, "https://play.google.com/store/apps/details?id=com.sigitechnologies.laundryagentapp");
});

test("order numbers", () => {
  assert.deepEqual(parseOrderTrackId("2277-123456"), { orderTrackId: "2277-123456", bookingId: 2277 });
  assert.deepEqual(parseOrderTrackId(" 7-0001 "), { orderTrackId: "7-0001", bookingId: 7 });
  for (const bad of [undefined, null, "", "2277", "0-123456", "2277-123", "2277-12345678901", "12345678901-123456", "a-123456", "2277_123456", "2277-123456-1", " - "]) {
    assert.equal(parseOrderTrackId(bad), null, JSON.stringify(bad));
  }
});

test("receipt paths", () => {
  assert.deepEqual(parseReceiptPath(["2277-123456"]), { orderTrackId: "2277-123456", bookingId: 2277 });
  assert.deepEqual(parseReceiptPath(["2277-123456", ""]), { orderTrackId: "2277-123456", bookingId: 2277 });
  assert.deepEqual(parseReceiptPath("2277-123456"), { orderTrackId: "2277-123456", bookingId: 2277 });
  for (const bad of [[], [""], ["hello"], ["2277"], ["0-123456"], ["2277-123456", "2"], ["2277-123456", "x"], [undefined]]) {
    assert.equal(parseReceiptPath(bad), null, JSON.stringify(bad));
  }
});

test("receipt QR text, app links and where the website takes it", () => {
  assert.equal(receiptUrl("2277-123456"), "https://www.justdrycleans.com/r/2277-123456");
  assert.equal(receiptUrl(" 2277-123456 ", "http://localhost:3000/"), "http://localhost:3000/r/2277-123456");
  assert.equal(receiptUrl("nope"), null);
  assert.equal(receiptUrl(undefined), null);
  assert.equal(receiptSchemeUrl("2277-123456"), "justdrycleans://r/2277-123456");

  const intent = receiptIntentUrl("2277-123456");
  assert.match(intent, /^intent:\/\/r\/2277-123456#Intent;scheme=justdrycleans;package=com\.sigitechnologies\.laundarycustomer;/);
  const fallback = decodeURIComponent(intent.match(/S\.browser_fallback_url=([^;]+);/)[1]);
  assert.equal(fallback, "https://www.justdrycleans.com/r/2277-123456");
  assert.ok(intent.endsWith(";end"));
  // Never the shop app.
  assert.ok(!intent.includes(AGENT_ANDROID_PACKAGE));

  assert.equal(receiptDestination("2277-123456", { signedIn: true }), "/profile?tab=order-history&bookingId=2277");
  assert.equal(receiptDestination("2277-123456", { signedIn: false }), "/track-order?order=2277-123456");
  assert.equal(receiptDestination("2277-123456"), "/track-order?order=2277-123456");
  assert.equal(receiptDestination("bad", { signedIn: true }), null);
});
