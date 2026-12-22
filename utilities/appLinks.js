/*
 * The customer app in the stores, and friend invite links that open it.
 *
 * An invite link is https://www.justdrycleans.com/invite/<code>.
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

/** Path the app claims on www.justdrycleans.com. */
export const INVITE_PATH = "/invite/";

/*
 * SHA-256 fingerprints of the certificates the Android app is signed with. Android opens invite
 * links in the app only for these. Two keys sign the app:
 *  - the upload key (APKs built by the team, laundry-customer.jks);
 *  - Google Play's app signing key (apps installed from Google Play). Play Console → the app →
 *    Test and release → App integrity → App signing → "App signing key certificate" SHA-256.
 *    Add it below as soon as it is known.
 */
export const ANDROID_CERT_SHA256 = Object.freeze([
  "0A:41:5E:1F:1D:24:1A:2F:5B:84:71:53:0C:81:15:A8:72:8F:D7:0B:59:38:2B:2D:5E:CE:7F:37:3E:81:FB:71",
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
  ];
}

/** /.well-known/apple-app-site-association (new "components" and older "paths" forms). */
export function appleAppSiteAssociation() {
  const appID = `${IOS_TEAM_ID}.${IOS_BUNDLE_ID}`;
  return {
    applinks: {
      apps: [],
      details: [
        {
          appID,
          appIDs: [appID],
          paths: [`${INVITE_PATH}*`],
          components: [{ "/": `${INVITE_PATH}*`, comment: "Friend invite links" }],
        },
      ],
    },
  };
}
