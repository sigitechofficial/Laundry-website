"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { buttonClass } from "../ds/Button";
import PageHero from "../ds/PageHero";
import PageShell from "../ds/PageShell";
import { Container } from "../ds/Layout";
import { ROUTES } from "../ds/siteConfig";
import { agentIntentUrl, agentSchemeUrl, detectPlatform } from "../../utilities/appLinks";

const PANEL =
  "rounded-jdc-lg border border-jdc-line bg-jdc-white p-8 max-[720px]:rounded-[20px] max-[720px]:px-[18px] max-[720px]:py-[22px]";
const H2 = "m-0 font-display text-[22px] font-bold tracking-[-0.01em] text-jdc-navy max-[720px]:text-[19px]";
const MUTED = "m-0 text-[15px] leading-[1.55] text-jdc-muted";

/*
 * https://www.justdrycleans.com/t/<orderTrackId>/<bag>: the QR on a laundry bag tag.
 * Shop phones with the shop app open it there (App Links / Universal Links) and never see this
 * page. Anyone else gets: which order and bag this is (no customer details), how shop staff open
 * it, and a link for the customer to track the order.
 */
export default function BagTagLanding({ tag }) {
  const [platform, setPlatform] = useState(null);
  useEffect(() => {
    setPlatform(detectPlatform(navigator.userAgent, navigator.maxTouchPoints || 0));
  }, []);

  if (!tag) {
    return (
      <PageShell header="overlay">
        <PageHero size="sm" title={<>Bag tag <span>not recognised.</span></>} lead="This doesn't look like a Just Dry Cleans bag tag." />
        <section className="px-0 pb-20 pt-10 max-[720px]:pb-12 max-[720px]:pt-6">
          <Container>
            <div className="mx-auto grid max-w-[640px] gap-5 [&>*]:min-w-0">
              <div className={PANEL} role="status">
                <p className={MUTED}>Check the order number printed on the tag, or track an order with its number.</p>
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

  const { orderTrackId, bag } = tag;
  const openHref = platform === "android" ? agentIntentUrl(orderTrackId, bag, window.location.origin) : agentSchemeUrl(orderTrackId, bag);

  return (
    <PageShell header="overlay">
      <PageHero
        size="sm"
        title={
          <>
            Order {orderTrackId}
            {bag ? <span> · bag {bag}</span> : null}
          </>
        }
        lead="This tag belongs to a Just Dry Cleans laundry bag."
      />
      <section className="px-0 pb-20 pt-10 max-[720px]:pb-12 max-[720px]:pt-6">
        <Container>
          <div className="mx-auto grid max-w-[640px] gap-5 [&>*]:min-w-0">
            <div className={PANEL}>
              <h2 className={H2}>Shop staff</h2>
              <p className={`${MUTED} mt-2`}>
                Open this tag in the Just Dry Cleans shop app to receive the bags and add the services. You can also scan
                it from the app: Orders, then the scan button.
              </p>
              {platform === "android" || platform === "ios" ? (
                <div className="mt-5 flex flex-wrap gap-3">
                  <a href={openHref} className={buttonClass({ variant: "primary" })}>
                    Open in the shop app
                  </a>
                </div>
              ) : null}
            </div>
            <div className={PANEL}>
              <h2 className={H2}>Is this your order?</h2>
              <p className={`${MUTED} mt-2`}>
                Track it with order number <strong className="text-jdc-navy">{orderTrackId}</strong>.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link
                  href={`${ROUTES.trackOrder}?order=${encodeURIComponent(orderTrackId)}`}
                  className={buttonClass({ variant: "ghost" })}
                >
                  Track your order
                </Link>
              </div>
            </div>
          </div>
        </Container>
      </section>
    </PageShell>
  );
}
