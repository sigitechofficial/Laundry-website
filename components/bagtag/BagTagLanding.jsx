"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { buttonClass } from "../ds/Button";
import PageHero from "../ds/PageHero";
import PageShell from "../ds/PageShell";
import { Container } from "../ds/Layout";
import { ROUTES } from "../ds/siteConfig";
import {
  AGENT_PLAY_STORE_URL,
  APP_NOT_OPENED_PARAM,
  APP_NOT_OPENED_VALUE,
  agentIntentUrl,
  agentSchemeUrl,
  detectPlatform,
} from "../../utilities/appLinks";

/* After tapping "Open in the shop app", how long the page waits before saying the app didn't open. */
const APP_OPEN_WAIT_MS = 1800;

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
  const [notOpened, setNotOpened] = useState(false);
  const timer = useRef(null);
  useEffect(() => {
    setPlatform(detectPlatform(navigator.userAgent, navigator.maxTouchPoints || 0));
    // Android Chrome comes back here with ?app=not-opened when the shop app is missing or too old.
    const url = new URL(window.location.href);
    if (url.searchParams.get(APP_NOT_OPENED_PARAM) === APP_NOT_OPENED_VALUE) {
      setNotOpened(true);
      url.searchParams.delete(APP_NOT_OPENED_PARAM);
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    }
    // The app opened: the page went to the background, so cancel the "didn't open" message.
    const onHide = () => {
      if (document.visibilityState === "hidden" && timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  // Browsers that ignore the app link (in-app browsers, iPhone without the app) stay on this page.
  const onOpenApp = useCallback(() => {
    setNotOpened(false);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      if (document.visibilityState === "visible") setNotOpened(true);
    }, APP_OPEN_WAIT_MS);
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
                  <a href={openHref} onClick={onOpenApp} className={buttonClass({ variant: "primary" })}>
                    Open in the shop app
                  </a>
                </div>
              ) : null}
              {notOpened ? (
                <div
                  role="alert"
                  className="mt-5 rounded-jdc-md border border-[#f3c77a] bg-[#fff8eb] p-4 text-[15px] leading-[1.55] text-jdc-navy"
                >
                  <p className="m-0 font-semibold">The shop app didn&apos;t open.</p>
                  <p className="m-0 mt-1 text-jdc-muted">
                    Install or update the Just Dry Cleans shop app on this phone, sign in, then scan the tag again. If
                    this page opened inside the camera or a scanner app, open it in Chrome or Safari instead.
                  </p>
                  {platform === "android" ? (
                    <div className="mt-4 flex flex-wrap gap-3">
                      <a href={AGENT_PLAY_STORE_URL} className={buttonClass({ variant: "ghost" })}>
                        Get the shop app
                      </a>
                    </div>
                  ) : null}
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
