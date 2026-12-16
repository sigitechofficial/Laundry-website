"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import Button from "../ds/Button";
import Icon from "../ds/Icon";
import PageHero from "../ds/PageHero";
import PageShell from "../ds/PageShell";
import { FormAlert, FormCard, TextField } from "../ds/Form";
import { Container } from "../ds/Layout";
import { ROUTES } from "../ds/siteConfig";
import { cx } from "../ds/cx";
import { useAccountSession } from "../../utilities/useAccountSession";
import { BASE_URL } from "../../utilities/URL";
import { cleanOrderNumber, groupByDay, isOrderNumber, money } from "../../utilities/trackOrder";

const REFRESH_MS = 60000;
const OFFLINE = "We could not reach our system. Please check your connection and try again.";
const PANEL =
  "rounded-jdc-lg border border-jdc-line bg-jdc-white p-8 max-[720px]:rounded-[20px] max-[720px]:px-[18px] max-[720px]:py-[22px]";
const H2 = "m-0 font-display text-[22px] font-bold tracking-[-0.01em] text-jdc-navy max-[720px]:text-[19px]";

async function lookUp(orderNumber, postcodeOrEmail) {
  let res;
  let json = null;
  try {
    res = await fetch(`${BASE_URL}track`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ orderNumber, postcodeOrEmail: postcodeOrEmail || undefined }),
      credentials: "omit",
    });
    json = await res.json();
  } catch {
    throw new Error(OFFLINE);
  }
  // A 4xx is written for the customer; anything else is the server's own trouble.
  if (res.status >= 400 && res.status < 500 && json?.message) throw new Error(json.message);
  if (!res.ok || !json?.data?.orderNumber) throw new Error(OFFLINE);
  return json.data;
}

/** Public page: order number → status, steps and every update; + postcode or email → the details. */
export default function TrackOrderView() {
  const [number, setNumber] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [order, setOrder] = useState(null);
  const proofRef = useRef("");
  const resultRef = useRef(null);

  const find = useCallback(async (value) => {
    const n = cleanOrderNumber(value);
    if (!isOrderNumber(n)) {
      setError("Enter the full order number, for example 2277-123456.");
      document.getElementById("track-number")?.focus();
      return;
    }
    setBusy(true);
    setError("");
    try {
      const data = await lookUp(n);
      proofRef.current = "";
      setOrder(data);
      setNumber(data.orderNumber);
      window.history.replaceState(null, "", `${window.location.pathname}?order=${encodeURIComponent(data.orderNumber)}`);
      requestAnimationFrame(() => resultRef.current?.focus({ preventScroll: true }));
    } catch (e) {
      setOrder(null);
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }, []);

  // A shared link (/track-order?order=2277-123456) opens the order at once.
  useEffect(() => {
    const preset = new URLSearchParams(window.location.search).get("order");
    if (!preset) return;
    setNumber(preset);
    find(preset);
  }, [find]);

  // Keep an order that is still moving up to date while the page is open.
  const current = order?.orderNumber;
  const finished = Boolean(order && (order.closed || order.steps?.every((s) => s.state === "done")));
  useEffect(() => {
    if (!current || finished) return undefined;
    let live = true;
    const t = setInterval(async () => {
      if (document.hidden) return;
      const proof = proofRef.current;
      try {
        const data = await lookUp(current, proof);
        if (live && proof === proofRef.current) setOrder(data);
      } catch {
        // keep what is on screen; the next round tries again
      }
    }, REFRESH_MS);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [current, finished]);

  const unlock = async (proof) => {
    const data = await lookUp(current, proof);
    proofRef.current = proof;
    setOrder(data);
  };

  return (
    <PageShell header="overlay">
      <PageHero
        size="sm"
        title={
          <>
            Track your <span>order.</span>
          </>
        }
        lead="Enter your order number to see where your laundry is right now."
      />
      <section className="px-0 pb-20 pt-10 max-[720px]:pb-12 max-[720px]:pt-6">
        <Container>
          <div className="grid gap-6 max-[720px]:gap-4 [&>*]:min-w-0">
            <FormCard>
              <form
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  find(number);
                }}
                className="flex items-start gap-4 max-[720px]:flex-col max-[720px]:gap-0"
              >
                <TextField
                  id="track-number"
                  label="Order number"
                  icon="package"
                  placeholder="e.g. 2277-123456"
                  hint="It is in your confirmation email and in the app, under your order."
                  autoComplete="off"
                  required
                  maxLength={30}
                  value={number}
                  onChange={(e) => {
                    setNumber(e.target.value);
                    if (error) setError("");
                  }}
                  error={error}
                  className="mb-0 w-full flex-1 max-[720px]:mb-4"
                />
                <Button
                  type="submit"
                  disabled={busy}
                  className="mt-[29px] h-[54px] flex-none max-[720px]:mt-0 max-[720px]:w-full"
                >
                  <Icon name="search" size={18} /> {busy ? "Searching…" : "Track order"}
                </Button>
              </form>
            </FormCard>

            <div ref={resultRef} tabIndex={-1} aria-live="polite" className="grid gap-6 focus:outline-none max-[720px]:gap-4 [&>*]:min-w-0">
              {order ? <Result key={order.orderNumber} order={order} onUnlock={unlock} /> : null}
            </div>
          </div>
        </Container>
      </section>
    </PageShell>
  );
}

function Result({ order, onUnlock }) {
  const { status } = order;
  const days = groupByDay(order.timeline, order.timeZone);
  return (
    <>
      <section className={PANEL} aria-labelledby="track-status">
        <p className="m-0 text-[14.5px] font-semibold text-jdc-muted">Order #{order.orderNumber}</p>
        <h2
          id="track-status"
          className={cx(
            "m-0 mt-1.5 font-display text-[34px] font-bold leading-[1.1] tracking-[-0.02em] max-[720px]:text-[27px]",
            status.attention ? "text-jdc-danger" : "text-jdc-navy"
          )}
        >
          {status.title}
        </h2>
        <p className="mb-0 mt-2 max-w-[640px] text-[17px] text-jdc-text max-[720px]:text-[16px]">{status.message}</p>
        {order.steps ? <Steps steps={order.steps} attention={status.attention} /> : null}
        {order.closed ? null : (
          <div className="mt-7 grid grid-cols-2 gap-4 max-[720px]:mt-6 max-[720px]:grid-cols-1 max-[720px]:gap-3">
            <Slot icon="calendarCheck" title="Collection" leg={order.collection} doneWord="Collected" />
            <Slot icon="truck" title="Delivery" leg={order.delivery} doneWord="Delivered" />
          </div>
        )}
        <AccountHint order={order} />
      </section>

      <div className="grid grid-cols-[1.15fr_1fr] items-start gap-6 max-[1080px]:grid-cols-1 max-[720px]:gap-4 [&>*]:min-w-0">
        <section className={PANEL} aria-labelledby="track-updates">
          <h2 id="track-updates" className={H2}>
            All updates
          </h2>
          {days.length ? (
            <Timeline days={days} />
          ) : (
            <p className="mb-0 mt-3 text-[15.5px] text-jdc-muted">Updates will appear here as your order moves along.</p>
          )}
        </section>

        <div className="grid gap-6 max-[720px]:gap-4">
          <section className={PANEL} aria-labelledby="track-details">
            <h2 id="track-details" className={H2}>
              Customer and order details
            </h2>
            {order.details ? <Details d={order.details} /> : <Unlock onUnlock={onUnlock} />}
          </section>
          <section className={PANEL}>
            <h2 className={H2}>Need help?</h2>
            <p className="mb-4 mt-1.5 text-[15.5px] text-jdc-muted">Something wrong with this order? Tell us and we will sort it out.</p>
            <div className="flex flex-wrap gap-2.5">
              <Button size="sm" variant="ghost" href={ROUTES.support}>
                Report a problem
              </Button>
              <Button size="sm" variant="ghost" href={ROUTES.contact}>
                Contact us
              </Button>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

/** What the customer can only do in their account: the live map, an on-hold answer, a new slot. */
function AccountHint({ order }) {
  const { mounted, isLoggedIn } = useAccountSession();
  const { id, attention } = order.status;
  let text = "";
  let tab = "order-history";
  if (order.driverOnTheWay) text = "to see your driver on the map.";
  else if (id === 18) {
    text = "to answer the question about your item.";
    tab = "on-hold-bookings";
  } else if (attention && (id === 15 || id === 3)) text = "to pick a new time.";
  if (!text || !mounted) return null;
  return (
    <p className="mb-0 mt-5 flex items-start gap-2 text-[15px] text-jdc-muted [&>svg]:mt-1 [&>svg]:flex-none">
      <Icon name="userBold" size={16} />
      <span>
        <Link href={isLoggedIn ? `/profile?tab=${tab}` : ROUTES.signIn} className="font-bold text-jdc-blue">
          {isLoggedIn ? "Open your account" : "Log in"}
        </Link>{" "}
        {text}
      </span>
    </p>
  );
}

function Steps({ steps, attention }) {
  return (
    <ol className="m-0 mt-8 grid list-none grid-cols-5 p-0 max-[720px]:mt-6 max-[720px]:grid-cols-1" aria-label="Order progress">
      {steps.map((s, i) => {
        const done = s.state === "done";
        const now = s.state === "current";
        const warn = now && attention;
        return (
          <li
            key={s.key}
            aria-current={now ? "step" : undefined}
            className={cx(
              "relative flex flex-col items-center gap-2.5 text-center max-[720px]:flex-row max-[720px]:gap-3.5 max-[720px]:pb-5 max-[720px]:text-left max-[720px]:last:pb-0",
              // line from this step to the next one
              i < steps.length - 1 &&
                "after:absolute after:left-1/2 after:top-[17px] after:h-[3px] after:w-full after:content-[''] max-[720px]:after:left-[16px] max-[720px]:after:top-9 max-[720px]:after:h-[calc(100%-36px)] max-[720px]:after:w-[3px]",
              done ? "after:bg-jdc-blue" : "after:bg-jdc-line"
            )}
          >
            <span
              aria-hidden="true"
              className={cx(
                "relative z-[1] flex size-9 flex-none items-center justify-center rounded-full border-2 bg-jdc-white",
                done && "border-jdc-blue bg-jdc-blue text-white",
                now && !warn && "border-jdc-blue [box-shadow:0_0_0_5px_var(--jdc-blue-tint)]",
                warn && "border-jdc-danger [box-shadow:0_0_0_5px_var(--jdc-danger-tint)]",
                !done && !now && "border-jdc-line"
              )}
            >
              {done ? (
                <Icon name="checkBold" size={16} />
              ) : now ? (
                <span className={cx("size-3 rounded-full", warn ? "bg-jdc-danger" : "bg-jdc-blue")} />
              ) : null}
            </span>
            <span className={cx("text-[15px]", done || now ? "font-bold text-jdc-navy" : "font-semibold text-jdc-muted")}>
              {s.label}
              <span className="sr-only">{done ? ", done" : now ? ", current step" : ", not started"}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Slot({ icon, title, leg, doneWord }) {
  if (!leg?.booked && !leg?.done) return null;
  return (
    <div className="flex items-start gap-3.5 rounded-[16px] bg-jdc-paper px-4 py-3.5">
      <span className="mt-0.5 flex-none text-jdc-blue">
        <Icon name={icon} size={22} />
      </span>
      <div className="min-w-0">
        <p className="m-0 text-[14px] font-semibold text-jdc-muted">{leg.done ? doneWord : `${title} booked for`}</p>
        <p className="m-0 text-[16px] font-bold text-jdc-navy">{leg.done || leg.booked}</p>
      </div>
    </div>
  );
}

function Timeline({ days }) {
  return (
    <div className="mt-4">
      {days.map((d, di) => (
        <div key={`${d.day}-${di}`} className="mt-5 first:mt-0">
          <h3 className="m-0 mb-3 text-[14px] font-bold text-jdc-muted">{d.day}</h3>
          <ol className="m-0 list-none p-0">
            {d.items.map((e, i) => {
              const latest = di === 0 && i === 0;
              const lastOfAll = di === days.length - 1 && i === d.items.length - 1;
              return (
                <li key={e.id} className="grid grid-cols-[48px_14px_1fr] gap-x-3">
                  <time className="pt-px text-[14px] tabular-nums text-jdc-muted" dateTime={e.at || undefined}>
                    {e.time}
                  </time>
                  <span aria-hidden="true" className="flex flex-col items-center">
                    <span
                      className={cx(
                        "mt-[6px] size-3 flex-none rounded-full",
                        e.attention ? "bg-jdc-danger" : latest ? "bg-jdc-blue" : "bg-[#C5CEDD]"
                      )}
                    />
                    {lastOfAll ? null : <span className="mt-1 w-[2px] flex-1 bg-jdc-line" />}
                  </span>
                  <div className={cx("min-w-0", !lastOfAll && "pb-5")}>
                    <p className={cx("m-0 text-[16px] font-bold leading-snug", e.attention ? "text-jdc-danger" : "text-jdc-navy")}>
                      {e.title}
                    </p>
                    {e.message ? <p className="m-0 mt-0.5 text-[15px] leading-snug text-jdc-muted">{e.message}</p> : null}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </div>
  );
}

/** The details belong to the customer, so they open with the postcode or email on the order. */
function Unlock({ onUnlock }) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e) => {
    e.preventDefault();
    const proof = value.trim();
    if (!proof) {
      setError("Enter your postcode or email.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onUnlock(proof);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  return (
    <form noValidate onSubmit={submit}>
      <p className="mb-4 mt-1.5 text-[15.5px] text-jdc-muted">
        To see the name, addresses, services and bill, enter the postcode or email used for this order.
      </p>
      <TextField
        id="track-proof"
        label="Postcode or email"
        icon="mapPin"
        placeholder="e.g. NW11 9ES"
        autoComplete="off"
        required
        maxLength={120}
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          if (error) setError("");
        }}
        error={error}
      />
      <Button type="submit" block disabled={busy}>
        {busy ? "Checking…" : "Show details"}
      </Button>
    </form>
  );
}

function Details({ d }) {
  const symbol = d.bill?.currencySymbol || "";
  const rows = [
    ["Name", d.name],
    ["Phone", d.phone],
    ["Email", d.email],
    ["Collection address", d.collectionAddress],
    ["Delivery address", d.deliveryAddress === d.collectionAddress ? "Same as collection" : d.deliveryAddress],
    [
      "Services",
      d.services.length ? (
        <ul className="m-0 list-none p-0">
          {d.services.map((s) => (
            <li key={s.name}>
              {s.name}
              {s.items > 0 ? ` · ${s.items} item${s.items === 1 ? "" : "s"}` : ""}
            </li>
          ))}
        </ul>
      ) : null,
    ],
    ["Bags", d.bags],
    ["Payment", d.paymentType ? d.paymentType.charAt(0).toUpperCase() + d.paymentType.slice(1) : null],
    ["Total", d.bill && Number(d.bill.total) > 0 ? money(d.bill.total, symbol) : null],
    ["Left to pay", d.bill && Number(d.bill.leftToPay) > 0 ? money(d.bill.leftToPay, symbol) : null],
    ["Refunded", d.refunded ? money(d.refunded, symbol) : null],
  ].filter(([, v]) => v);
  return rows.length ? (
    <dl className="m-0 mt-3">
      {rows.map(([label, value]) => (
        <div key={label} className="grid grid-cols-[140px_1fr] gap-3 border-b border-jdc-line py-3 last:border-0 last:pb-0 max-[420px]:grid-cols-[112px_1fr]">
          <dt className="text-[15px] text-jdc-muted">{label}</dt>
          <dd className="m-0 min-w-0 break-words text-[15.5px] font-semibold text-jdc-navy">{value}</dd>
        </div>
      ))}
    </dl>
  ) : (
    <FormAlert tone="error">The details could not be loaded. Please try again.</FormAlert>
  );
}
