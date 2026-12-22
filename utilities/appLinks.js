/*
 * The customer app in the stores, and friend invite links that open it.
 *
 * An invite link is https://www.justdrycleans.com/invite/<code>. (Receipt links /r/<order> for the
 * customer app and bag tag links for the shop app: below.)
 * - App installed: the phone opens the app (Android App Links, iOS Universal Links). The website
 *   proves it owns the app with /.well-known/assetlinks.json and
 *   /.well-known/apple-app-site-association (src/app/.well-known/...).
 * - Not installed: the website's invite page (src/app/invite/[code]) sends Android to Google Play
 *   with referrer "ref=<code>" (the app reads it after install), iPhone to the App Store with the
 *   code on screen, and computers to sign-up on the website.
 */

export const ANDROID_PACKAGE = "com.sigitechnologies.laundarycustomer";
export const IOS_TEAM_ID = "DHFJ9Z7H5R";
export const IOS_BUNDLE_ID = "com.sigitechnologies.laundrycustomerappios";

export const APP_STORE_URL = "https://apps.apple.com/gb/app/just-drycleans/id6761721424";
export const PLAY_STORE_URL = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`;

/** The app's own link scheme: justdrycleans://invite/<code>. */
export const APP_SCHEME = "justdrycleans";

/** Path the app claims on www.justdrycleans.com (also RECEIPT_PATH, below). */
export const INVITE_PATH = "/invite/";

/*
 * SHA-256 fingerprints of the certificates the Android app is signed with. Android opens invite
 * and receipt links in the app only for these. Two keys sign the app:
 *  - the upload key (APKs built by the team, laundry-customer.jks);
 *  - Google Play's app signing key (apps installed from Google Play). Play Console → the app →
 *    Test and release → App integrity → App signing → "App signing key certificate" SHA-256.
 */
export const ANDROID_CERT_SHA256 = Object.freeze([
  // Upload key.
  "0A:41:5E:1F:1D:24:1A:2F:5B:84:71:53:0C:81:15:A8:72:8F:D7:0B:59:38:2B:2D:5E:CE:7F:37:3E:81:FB:71",
  // Google Play app signing key.
  "18:E3:0D:E4:43:6D:FB:53:D6:76:5A:8F:AC:5F:C6:D0:B1:98:4C:10:BB:13:6D:13:DE:5B:A1:58:15:69:36:93",
]);

/** Google Play link that hands the friend's code to the app after install. */
export function playStoreUrl(code) {
  if (!code) return PLAY_STORE_URL;
  const referrer = `utm_source=referral&utm_medium=invite&ref=${code}`;
  return `${PLAY_STORE_URL}&referrer=${encodeURIComponent(referrer)}`;
}

export function appSchemeUrl(code) {
  return `${APP_SCHEME}://invite/${encodeURIComponent(code)}`;
}

/*
 * Android Chrome (and Samsung Internet): opens the app when installed, otherwise goes to the
 * fallback URL (Google Play with the code).
 */
export function androidIntentUrl(code) {
  return (
    `intent://invite/${encodeURIComponent(code)}#Intent;scheme=${APP_SCHEME};package=${ANDROID_PACKAGE};` +
    `S.browser_fallback_url=${encodeURIComponent(playStoreUrl(code))};end`
  );
}

/**
 * "android" | "ios" | "other". iPadOS reports itself as a Mac, so a Mac with a touch screen
 * counts as iOS.
 */
export function detectPlatform(userAgent = "", maxTouchPoints = 0) {
  const ua = String(userAgent);
  if (/android/i.test(ua)) return "android";
  if (/iphone|ipad|ipod/i.test(ua)) return "ios";
  if (/macintosh/i.test(ua) && maxTouchPoints > 1) return "ios";
  return "other";
}

export function inviteUrl(code, origin = "https://www.justdrycleans.com") {
  return `${String(origin).replace(/\/+$/, "")}${INVITE_PATH}${code}`;
}

/*
 * The shop app (agent app): bag tags printed at pickup carry a QR with
 * https://www.justdrycleans.com/t/<orderTrackId>/<bag>. With the shop app installed the phone opens
 * it there (receive the bags / add services); otherwise src/app/t/[...tag] explains the tag.
 */
export const AGENT_ANDROID_PACKAGE = "com.sigitechnologies.laundryagentapp";
export const AGENT_IOS_TEAM_ID = "3T4CFCQ562";
export const AGENT_IOS_BUNDLE_ID = "com.sigitechnologies.justlaundryagentios";
export const AGENT_APP_SCHEME = "justdrycleansagent";
export const BAG_TAG_PATH = "/t/";
export const AGENT_PLAY_STORE_URL = `https://play.google.com/store/apps/details?id=${AGENT_ANDROID_PACKAGE}`;
/* Added to the bag tag page's address when the shop app could not open the tag. */
export const APP_NOT_OPENED_PARAM = "app";
export const APP_NOT_OPENED_VALUE = "not-opened";
/* The shop app's upload key (APKs built by the team) and Google Play's app signing key. */
export const AGENT_ANDROID_CERT_SHA256 = Object.freeze([
  // Upload key.
  "38:A1:8F:9B:77:94:4F:90:ED:C0:77:E3:61:8F:03:98:B7:ED:F2:AB:F0:32:65:8E:60:C4:9D:DE:A9:CA:CC:8C",
  // Google Play app signing key.
  "09:38:D4:78:9B:BA:45:89:E4:93:AD:EC:84:51:39:B7:57:FF:A2:7C:53:BF:DA:91:44:F2:D0:66:53:7B:8E:2E",
]);

const TRACK_RE = /^(\d{1,10})-\d{4,10}$/;

/*
 * Receipts (shop and admin prints) carry a QR with https://www.justdrycleans.com/r/<orderTrackId>
 * (same text as the backend's receiptUrl). With the customer app installed the phone opens that
 * order there; otherwise src/app/r/[...track] opens it on the website: the customer's order
 * history when signed in, else the public tracking page.
 */
export const RECEIPT_PATH = "/r/";

/** "2277-123456" → { orderTrackId, bookingId } (bookingId = the part before the dash), or null. */
export function parseOrderTrackId(value) {
  if (value === undefined || value === null) return null;
  const track = String(value).trim();
  const m = TRACK_RE.exec(track);
  if (!m) return null;
  const bookingId = Number(m[1]);
  if (!Number.isSafeInteger(bookingId) || bookingId <= 0) return null;
  return { orderTrackId: track, bookingId };
}

/** "/r/2277-123456" parts → { orderTrackId, bookingId } or null (one part only; a trailing "/" is fine). */
export function parseReceiptPath(parts) {
  const list = (Array.isArray(parts) ? parts : [parts]).filter((p) => p !== undefined && p !== null && p !== "");
  if (list.length !== 1) return null;
  return parseOrderTrackId(list[0]);
}

/** The text in a receipt's QR; null for anything that is not an order number. */
export function receiptUrl(orderTrackId, origin = "https://www.justdrycleans.com") {
  const parsed = parseOrderTrackId(orderTrackId);
  if (!parsed) return null;
  return `${String(origin).replace(/\/+$/, "")}${RECEIPT_PATH}${parsed.orderTrackId}`;
}

/** justdrycleans://r/<orderTrackId>: opens the order in the customer app. */
export function receiptSchemeUrl(orderTrackId) {
  return `${APP_SCHEME}://r/${orderTrackId}`;
}

/** Android Chrome: opens the order in the customer app if installed, else this receipt page. */
export function receiptIntentUrl(orderTrackId, origin = "https://www.justdrycleans.com") {
  const page = receiptUrl(orderTrackId, origin) || `${String(origin).replace(/\/+$/, "")}/track-order`;
  return (
    `intent://r/${orderTrackId}#Intent;scheme=${APP_SCHEME};package=${ANDROID_PACKAGE};` +
    `S.browser_fallback_url=${encodeURIComponent(page)};end`
  );
}

/** Where the website shows an order from a receipt: the account's order (signed in) or public tracking. */
export function receiptDestination(orderTrackId, { signedIn = false } = {}) {
  const parsed = parseOrderTrackId(orderTrackId);
  if (!parsed) return null;
  return signedIn
    ? `/profile?tab=order-history&bookingId=${parsed.bookingId}`
    : `/track-order?order=${encodeURIComponent(parsed.orderTrackId)}`;
}

/** "/t/2277-123456/2" parts → { orderTrackId, bag } or null (bag null when not given). */
export function parseBagTagPath(parts) {
  const list = (Array.isArray(parts) ? parts : [parts]).filter((p) => p !== undefined && p !== "");
  if (list.length < 1 || list.length > 2) return null;
  const track = String(list[0]).trim();
  if (!TRACK_RE.test(track) || Number(track.split("-")[0]) <= 0) return null;
  if (list.length === 1) return { orderTrackId: track, bag: null };
  if (!/^\d{1,3}$/.test(String(list[1]))) return null;
  const bag = Number(list[1]);
  return bag >= 1 ? { orderTrackId: track, bag } : null;
}

export function agentSchemeUrl(orderTrackId, bag) {
  return `${AGENT_APP_SCHEME}://t/${orderTrackId}${bag ? `/${bag}` : ""}`;
}

/**
 * Android Chrome: opens the shop app if it is installed and new enough to read tags. Otherwise
 * Chrome loads the fallback, this page with ?app=not-opened, which says to install or update it.
 */
export function agentIntentUrl(orderTrackId, bag, origin = "https://www.justdrycleans.com") {
  const page =
    `${String(origin).replace(/\/+$/, "")}${BAG_TAG_PATH}${orderTrackId}${bag ? `/${bag}` : ""}` +
    `?${APP_NOT_OPENED_PARAM}=${APP_NOT_OPENED_VALUE}`;
  return (
    `intent://t/${orderTrackId}${bag ? `/${bag}` : ""}#Intent;scheme=${AGENT_APP_SCHEME};package=${AGENT_ANDROID_PACKAGE};` +
    `S.browser_fallback_url=${encodeURIComponent(page)};end`
  );
}

/** /.well-known/assetlinks.json */
export function assetLinks() {
  return [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: ANDROID_PACKAGE,
        sha256_cert_fingerprints: [...ANDROID_CERT_SHA256],
      },
    },
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: AGENT_ANDROID_PACKAGE,
        sha256_cert_fingerprints: [...AGENT_ANDROID_CERT_SHA256],
      },
    },
  ];
}

/** /.well-known/apple-app-site-association (new "components" and older "paths" forms). */
export function appleAppSiteAssociation() {
  const appID = `${IOS_TEAM_ID}.${IOS_BUNDLE_ID}`;
  const agentAppID = `${AGENT_IOS_TEAM_ID}.${AGENT_IOS_BUNDLE_ID}`;
  return {
    applinks: {
      apps: [],
      details: [
        {
          appID,
          appIDs: [appID],
          paths: [`${INVITE_PATH}*`, `${RECEIPT_PATH}*`],
          components: [
            { "/": `${INVITE_PATH}*`, comment: "Friend invite links" },
            { "/": `${RECEIPT_PATH}*`, comment: "Receipt QR codes (opens the order)" },
          ],
        },
        {
          appID: agentAppID,
          appIDs: [agentAppID],
          paths: [`${BAG_TAG_PATH}*`],
          components: [{ "/": `${BAG_TAG_PATH}*`, comment: "Bag tag QR codes (shop app)" }],
        },
      ],
    },
  };
}
