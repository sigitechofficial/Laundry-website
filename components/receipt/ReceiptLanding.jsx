"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { buttonClass } from "../ds/Button";
import PageHero from "../ds/PageHero";
import PageShell from "../ds/PageShell";
import { Container } from "../ds/Layout";
import { ROUTES } from "../ds/siteConfig";
import { detectPlatform, receiptDestination, receiptIntentUrl, receiptSchemeUrl } from "../../utilities/appLinks";
import { isSignedInFromStorage } from "../../utilities/referral";

const PANEL =
  "rounded-jdc-lg border border-jdc-line bg-jdc-white p-8 max-[720px]:rounded-[20px] max-[720px]:px-[18px] max-[720px]:py-[22px]";
const MUTED = "m-0 text-[15px] leading-[1.55] text-jdc-muted";

/*
 * https://www.justdrycleans.com/r/<orderTrackId>: the QR on a receipt.
 *
 * Phones with the customer app open it there (App Links / Universal Links) and never load this
 * page, so it is reached without the app or on a computer. It goes straight on to the order:
 *  - signed in on this browser → the order in the account's order history (the server only
 *    shows the customer's own orders);
 *  - otherwise → the public tracking page for that order number (postcode or email unlocks the
 *    details there).
 * While it moves on (and without JavaScript) it shows the order number with the same links, plus
 * "Open in the app" on phones for anyone whose phone did not hand the link to the app.
 */
export default function ReceiptLanding({ receipt }) {
  const router = useRouter();
  const [platform, setPlatform] = useState(null);
  const orderTrackId = receipt?.orderTrackId || null;

  useEffect(() => {
    if (!orderTrackId) return;
    setPlatform(detectPlatform(navigator.userAgent, navigator.maxTouchPoints || 0));
    const to = receiptDestination(orderTrackId, { signedIn: isSignedInFromStorage() });
    if (to) router.replace(to);
  }, [orderTrackId, router]);

  if (!orderTrackId) {
    return (
      <PageShell header="overlay">
        <PageHero size="sm" title={<>Receipt link <span>not recognised.</span></>} lead="This doesn't look like a Just Dry Cleans receipt." />
        <section className="px-0 pb-20 pt-10 max-[720px]:pb-12 max-[720px]:pt-6">
          <Container>
            <div className="mx-auto grid max-w-[640px] gap-5 [&>*]:min-w-0">
              <div className={PANEL} role="status">
                <p className={MUTED}>Check the order number printed on the receipt, or track an order with its number.</p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <Link href={ROUTES.trackOrder} className={buttonClass({ variant: "primary" })}>
                    Track an order
                  </Link>
                </div>
              </div>
            </div>
          </Container>
        </section>
      </PageShell>
    );
  }

  const trackHref = receiptDestination(orderTrackId, { signedIn: false });
  const appHref = platform === "android" ? receiptIntentUrl(orderTrackId, window.location.origin) : receiptSchemeUrl(orderTrackId);

  return (
    <PageShell header="overlay">
      <PageHero size="sm" title={<>Order {orderTrackId}</>} lead="Opening your order…" />
      <section className="px-0 pb-20 pt-10 max-[720px]:pb-12 max-[720px]:pt-6">
        <Container>
          <div className="mx-auto grid max-w-[640px] gap-5 [&>*]:min-w-0">
            <div className={PANEL} role="status">
              <p className={MUTED}>
                Order number <strong className="text-jdc-navy">{orderTrackId}</strong>. If nothing happens, use one of
                these.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link href={trackHref} className={buttonClass({ variant: "primary" })}>
                  View your order
                </Link>
                {platform === "android" || platform === "ios" ? (
                  <a href={appHref} className={buttonClass({ variant: "ghost" })}>
                    Open in the app
                  </a>
                ) : null}
              </div>
            </div>
          </div>
        </Container>
      </section>
    </PageShell>
  );
}
