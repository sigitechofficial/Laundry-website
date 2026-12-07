"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Button from "../ds/Button";
import Icon from "../ds/Icon";
import { cx } from "../ds/cx";
import { FormCard, TextField } from "../ds/Form";
import { ROUTES } from "../ds/siteConfig";
import { useAccountSession } from "../../utilities/useAccountSession";
import { isGuestCode, orderLine, promiseText } from "../../utilities/supportTickets";
import {
  buildTicketForm,
  clearGuestSession,
  customerSupport,
  deviceInfo,
  guestSupport,
  readGuestSession,
  saveGuestSession,
} from "../../utilities/supportApi";
import ReportForm, { OrderSummary } from "./ReportForm";
import SupportFrame from "./SupportFrame";
import TicketRows from "./TicketRows";
import TicketThread from "./TicketThread";
import { H2, Loading, MUTED, Notice, PANEL, fmtDate } from "./ui";

const ROW =
  "flex w-full min-w-0 cursor-pointer items-center gap-3.5 rounded-[16px] border border-jdc-line bg-jdc-white px-4 py-3.5 text-left no-underline [transition:border-color_0.2s] hover:border-jdc-line-strong";
const SMALL_BTN =
  "inline-flex h-[42px] cursor-pointer items-center justify-center gap-2 rounded-jdc-pill border border-jdc-line bg-jdc-white px-[18px] text-[14.5px] font-bold text-jdc-navy no-underline hover:border-jdc-line-strong hover:bg-jdc-paper";

const fieldsWithSource = (fields) => ({ ...fields, source: "website", deviceInfo: deviceInfo() });

/** /support: report a problem (signed in or as a guest). */
export default function SupportView() {
  const session = useAccountSession();
  if (!session.mounted) return <SupportFrame title="Report a problem"><Loading /></SupportFrame>;
  return session.isLoggedIn ? <CustomerSupport /> : <GuestSupport />;
}

/* ------------------------------------------------------------------ */
/* Shared                                                               */
/* ------------------------------------------------------------------ */

function Confirmation({ result, actions }) {
  const t = result.ticket;
  return (
    <section className={cx(PANEL, "text-center")} aria-labelledby="sp-done" role="status">
      <span className="mx-auto mb-3 flex size-14 items-center justify-center rounded-full bg-jdc-blue-tint text-jdc-blue">
        <Icon name="checkBold" size={26} />
      </span>
      <h2 id="sp-done" className="m-0 font-display text-[24px] font-bold text-jdc-navy">
        {result.duplicate ? "Added to your open ticket" : "Thanks, we've got it"}
      </h2>
      <p className="mx-auto mb-0 mt-2 max-w-[460px] text-[16px] text-jdc-muted">
        {result.duplicate
          ? `You already had an open ticket about this, so we've added this to ${t.ticketNumber}.`
          : "Your ticket number is"}
      </p>
      {!result.duplicate ? (
        <p className="m-0 mt-1 font-display text-[26px] font-bold tracking-[0.01em] text-jdc-navy">{t.ticketNumber}</p>
      ) : null}
      <p className="mx-auto mb-0 mt-3 flex max-w-[460px] items-center justify-center gap-2 text-[15px] text-jdc-text">
        <Icon name="clockBold" size={16} />
        {promiseText(result.promise || t.promise)}
      </p>
      <p className="mx-auto mb-0 mt-1 max-w-[460px] text-[14px] text-jdc-muted">We&apos;ll also email you the details.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2.5 max-[720px]:[&>*]:w-full">{actions}</div>
    </section>
  );
}


/* ------------------------------------------------------------------ */
/* Signed in                                                            */
/* ------------------------------------------------------------------ */

function CustomerSupport() {
  const searchParams = useSearchParams();
  const preset = searchParams.get("bookingId");

  const [step, setStep] = useState(preset ? "form" : "order"); // order | form | done
  const [orders, setOrders] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [ordersError, setOrdersError] = useState(null);
  const [choice, setChoice] = useState(preset ? { bookingId: preset } : null); // { bookingId } | { none: true }
  const [setup, setSetup] = useState(null);
  const [setupError, setSetupError] = useState(null);
  const [result, setResult] = useState(null);

  useEffect(() => {
    let live = true;
    setOrdersError(null);
    customerSupport
      .orders(showAll)
      .then((d) => live && setOrders(d?.orders || []))
      .catch((e) => live && setOrdersError(e));
    return () => {
      live = false;
    };
  }, [showAll]);

  useEffect(() => {
    if (!choice) return undefined;
    let live = true;
    setSetup(null);
    setSetupError(null);
    customerSupport
      .setup(choice.none ? null : choice.bookingId)
      .then((d) => live && setSetup(d))
      .catch((e) => live && setSetupError(e));
    return () => {
      live = false;
    };
  }, [choice]);

  const pick = (c) => {
    setChoice(c);
    setStep("form");
    window.scrollTo({ top: 0 });
  };
  const restart = () => {
    setResult(null);
    setChoice(null);
    setStep("order");
    window.scrollTo({ top: 0 });
  };

  const submit = async (fields, photos) => {
    const res = await customerSupport.create(buildTicketForm(fieldsWithSource(fields), photos));
    setResult(res);
    setStep("done");
    window.scrollTo({ top: 0 });
  };

  const myTickets = (
    <Link href="/support/tickets" className={SMALL_BTN}>
      <Icon name="chat" size={17} />
      My tickets
    </Link>
  );

  const sessionEnded = [ordersError, setupError].some((e) => e?.status === 401 || e?.status === 403);
  if (sessionEnded) {
    return (
      <SupportFrame title="Report a problem">
        <SignInAgain />
      </SupportFrame>
    );
  }

  if (step === "done" && result) {
    return (
      <SupportFrame title="Report a problem" backHref="/support/tickets">
        <Confirmation
          result={result}
          actions={
            <>
              <Button href={`/support/tickets/${result.ticket.id}`}>View ticket</Button>
              <Button variant="ghost" onClick={restart}>
                Report another problem
              </Button>
            </>
          }
        />
      </SupportFrame>
    );
  }

  if (step === "form" && choice) {
    return (
      <SupportFrame title="Report a problem" lead="Tell us what went wrong and we'll sort it out." aside={myTickets} onBack={restart}>
        {setupError ? (
          <div className="grid gap-4">
            <Notice>{setupError.message}</Notice>
            <div>
              <Button variant="ghost" size="sm" onClick={restart}>
                Choose another order
              </Button>
            </div>
          </div>
        ) : !setup ? (
          <Loading />
        ) : setup.enabled === false ? (
          <Unavailable />
        ) : (
          <div className="grid gap-4">
            <OrderSummary order={setup.order} onChange={restart} />
            <ReportForm
              key={choice.none ? "none" : choice.bookingId}
              order={setup.order}
              lines={setup.lines}
              categories={setup.categories}
              maxPhotos={setup.maxPhotos}
              minDescription={setup.minDescription}
              onSubmit={submit}
            />
          </div>
        )}
      </SupportFrame>
    );
  }

  return (
    <SupportFrame title="Report a problem" lead="Which order is it about? Choose it and tell us what went wrong." aside={myTickets}>
      <div className="grid gap-4">
        <section className={PANEL} aria-labelledby="sp-orders">
          <h2 id="sp-orders" className={H2}>
            Your orders
          </h2>
          <p className={cx(MUTED, "mb-4 mt-1")}>{showAll ? "All your orders, newest first." : "Orders from the last 60 days, newest first."}</p>
          {ordersError ? (
            <Notice>{ordersError.message}</Notice>
          ) : !orders ? (
            <Loading label="Loading your orders…" />
          ) : orders.length ? (
            <ul className="m-0 grid list-none gap-2.5 p-0">
              {orders.map((o) => (
                <li key={o.bookingId}>
                  <button type="button" className={ROW} onClick={() => pick({ bookingId: o.bookingId })}>
                    <span className="flex size-10 flex-none items-center justify-center rounded-[12px] bg-[#F1F3F7] text-[#6B7385]">
                      <Icon name="bag" size={20} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <strong className="block text-[15.5px] font-bold text-jdc-navy">Order {o.orderTrackId}</strong>
                      <small className="block text-[13.5px] text-jdc-muted">
                        {orderLine(o, fmtDate)}
                      </small>
                    </span>
                    <Icon name="caretRightThin" size={16} className="flex-none text-[#C7CEDA]" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className={MUTED}>{showAll ? "You have no orders yet." : "No orders in the last 60 days."}</p>
          )}
          {!showAll && orders ? (
            <button type="button" className={cx(SMALL_BTN, "mt-4")} onClick={() => { setOrders(null); setShowAll(true); }}>
              Show older orders
            </button>
          ) : null}
        </section>

        <button type="button" className={cx(ROW, "rounded-jdc-lg px-[26px] py-5 max-[720px]:px-[18px]")} onClick={() => pick({ none: true })}>
          <span className="flex size-10 flex-none items-center justify-center rounded-[12px] bg-[#F1F3F7] text-[#6B7385]">
            <Icon name="chat" size={20} />
          </span>
          <span className="min-w-0 flex-1">
            <strong className="block text-[15.5px] font-bold text-jdc-navy">Not about an order</strong>
            <small className="block text-[13.5px] text-jdc-muted">Your account, a recurring plan, the app or website, or feedback</small>
          </span>
          <Icon name="caretRightThin" size={16} className="flex-none text-[#C7CEDA]" />
        </button>
      </div>
    </SupportFrame>
  );
}

function SignInAgain() {
  return (
    <div className={cx(PANEL, "text-center")}>
      <h2 className={H2}>Please sign in again</h2>
      <p className={cx(MUTED, "mt-1")}>Your session has ended.</p>
      <div className="mt-5">
        <Button href={ROUTES.signIn}>Sign in</Button>
      </div>
    </div>
  );
}

function Unavailable() {
  return (
    <div className={cx(PANEL, "text-center")}>
      <h2 className={H2}>Online reporting is paused</h2>
      <p className={cx(MUTED, "mt-1")}>Please contact us and a real person will help.</p>
      <div className="mt-5">
        <Button href={ROUTES.contact}>Contact us</Button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Guest (not signed in)                                                */
/* ------------------------------------------------------------------ */

function GuestSupport() {
  const [guest, setGuest] = useState(null); // { token, expiresAt }
  const [checked, setChecked] = useState(false);
  const [challenge, setChallenge] = useState(null); // { challengeId, sentTo, expiresInSeconds, orderNumber, postcodeOrEmail }
  const [ctx, setCtx] = useState(null);
  const [ctxError, setCtxError] = useState(null);
  const [view, setView] = useState("form"); // form | ticket | done
  const [ticket, setTicket] = useState(null);
  const [ticketError, setTicketError] = useState("");
  const [result, setResult] = useState(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setGuest(readGuestSession());
    setChecked(true);
  }, []);

  const endSession = useCallback((message) => {
    clearGuestSession();
    setGuest(null);
    setCtx(null);
    setTicket(null);
    setResult(null);
    setView("form");
    setChallenge(null);
    setNotice(message || "");
  }, []);

  const loadContext = useCallback(
    (token) =>
      guestSupport
        .context(token)
        .then((d) => {
          setCtx(d);
          setCtxError(null);
        })
        .catch((e) => {
          if (e.status === 401 || e.status === 403) endSession("Your session has ended. Please enter your order number again.");
          else setCtxError(e);
        }),
    [endSession]
  );

  useEffect(() => {
    if (guest?.token) loadContext(guest.token);
  }, [guest, loadContext]);

  // the support token lasts an hour; end it on time rather than on the next failed call
  useEffect(() => {
    if (!guest?.expiresAt) return undefined;
    const t = setTimeout(
      () => endSession("Your session has ended. Please enter your order number again."),
      Math.max(0, guest.expiresAt - Date.now())
    );
    return () => clearTimeout(t);
  }, [guest, endSession]);

  const guard = async (fn) => {
    try {
      return await fn();
    } catch (e) {
      if (e.status === 401 || e.status === 403) {
        endSession("Your session has ended. Please enter your order number again.");
        return null;
      }
      throw e;
    }
  };

  const openTicket = async (id) => {
    setTicketError("");
    setTicket(null);
    setView("ticket");
    window.scrollTo({ top: 0 });
    try {
      const t = await guard(() => guestSupport.ticket(guest.token, id));
      if (t) setTicket(t);
    } catch (e) {
      setTicketError(e.message);
    }
  };

  const backToOrder = () => {
    setView("form");
    setTicket(null);
    setResult(null);
    loadContext(guest.token);
    window.scrollTo({ top: 0 });
  };

  if (!checked) return <SupportFrame title="Report a problem"><Loading /></SupportFrame>;

  if (!guest) {
    return challenge ? (
      <SupportFrame title="Report a problem" lead="Check your email for the code." onBack={() => setChallenge(null)}>
        <GuestCode
          challenge={challenge}
          onBack={() => setChallenge(null)}
          onResent={(c) => setChallenge(c)}
          onVerified={(token, expires) => {
            setNotice("");
            setChallenge(null);
            setGuest(saveGuestSession(token, expires));
            window.scrollTo({ top: 0 });
          }}
        />
      </SupportFrame>
    ) : (
      <SupportFrame title="Report a problem" lead="Something not right with your order? Tell us and we'll sort it out.">
        <GuestStart notice={notice} onSent={(c) => { setNotice(""); setChallenge(c); window.scrollTo({ top: 0 }); }} />
      </SupportFrame>
    );
  }

  const order = ctx?.order;
  const startAgain = (
    <button type="button" className={SMALL_BTN} onClick={() => endSession("")}>
      Use another order
    </button>
  );

  if (view === "ticket") {
    return (
      <SupportFrame title="Your ticket" onBack={backToOrder}>
        {ticketError ? <Notice>{ticketError}</Notice> : !ticket ? <Loading /> : (
          <TicketThread
            ticket={ticket}
            onReply={async (body, photos) => {
              const t = await guard(() => guestSupport.reply(guest.token, ticket.id, buildTicketForm({ body }, photos)));
              if (t) setTicket(t);
            }}
          />
        )}
      </SupportFrame>
    );
  }

  if (view === "done" && result) {
    return (
      <SupportFrame title="Report a problem" onBack={backToOrder}>
        <Confirmation
          result={result}
          actions={
            <>
              <Button onClick={() => openTicket(result.ticket.id)}>View ticket</Button>
              <Button variant="ghost" onClick={backToOrder}>
                Back to this order
              </Button>
            </>
          }
        />
      </SupportFrame>
    );
  }

  return (
    <SupportFrame title="Report a problem" lead="Tell us what went wrong and we'll sort it out." aside={startAgain} onBack={() => endSession("")}>
      {ctxError ? (
        <Notice>{ctxError.message}</Notice>
      ) : !ctx ? (
        <Loading />
      ) : (
        <div className="grid gap-4">
          <OrderSummary order={order} />
          {ctx.tickets?.length ? (
            <section className={PANEL} aria-labelledby="sp-existing">
              <h2 id="sp-existing" className={H2}>
                Your tickets for this order
              </h2>
              <p className={cx(MUTED, "mb-4 mt-1")}>Open one to see our replies or add more detail.</p>
              <TicketRows tickets={ctx.tickets} showOrder={false} onOpen={(t) => openTicket(t.id)} />
            </section>
          ) : null}
          <ReportForm
            key={order?.bookingId}
            order={order}
            lines={ctx.lines}
            categories={ctx.categories}
            maxPhotos={ctx.maxPhotos}
            minDescription={ctx.minDescription}
            onSubmit={async (fields, photos) => {
              const res = await guard(() => guestSupport.create(guest.token, buildTicketForm(fieldsWithSource(fields), photos)));
              if (!res) return;
              setResult(res);
              setView("done");
              window.scrollTo({ top: 0 });
            }}
          />
          <SignInPrompt compact />
        </div>
      )}
    </SupportFrame>
  );
}

function SignInPrompt({ compact = false }) {
  return (
    <div className={cx(PANEL, "flex flex-wrap items-center gap-4", compact ? "py-[18px]" : "")}>
      <span className="flex size-11 flex-none items-center justify-center rounded-[12px] bg-[#F1F3F7] text-[#6B7385]">
        <Icon name="userBold" size={22} />
      </span>
      <div className="min-w-0 flex-1 basis-[240px]">
        <strong className="block font-display text-[17px] text-jdc-navy">Have an account?</strong>
        <small className="block text-[14px] text-jdc-muted">Sign in to choose from all your orders and follow every ticket in one place.</small>
      </div>
      <Link href={ROUTES.signIn} className={cx(SMALL_BTN, "max-[720px]:w-full")}>
        Sign in
      </Link>
    </div>
  );
}

function GuestStart({ notice, onSent }) {
  const [orderNumber, setOrderNumber] = useState("");
  const [postcodeOrEmail, setPostcodeOrEmail] = useState("");
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState("");
  const [sending, setSending] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setFailure("");
    const found = {};
    if (!orderNumber.trim()) found.orderNumber = "Enter your order number.";
    if (!postcodeOrEmail.trim()) found.postcodeOrEmail = "Enter the postcode or email on the order.";
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(found.orderNumber ? "gs-order" : "gs-match")?.focus();
      return;
    }
    setSending(true);
    try {
      const d = await guestSupport.start(orderNumber.trim(), postcodeOrEmail.trim());
      onSent({ ...d, orderNumber: orderNumber.trim(), postcodeOrEmail: postcodeOrEmail.trim() });
    } catch (err) {
      setFailure(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid gap-4">
      <SignInPrompt />
      <FormCard
        title="Report a problem without signing in"
        intro="Enter your order number and the postcode or email on the order. We'll email you a 4-digit code to check it's you."
      >
        {notice ? <Notice tone="info" className="mb-4">{notice}</Notice> : null}
        <form onSubmit={submit} noValidate>
          <TextField
            id="gs-order"
            label="Order number"
            icon="bag"
            required
            placeholder="e.g. 445-144238"
            autoComplete="off"
            hint="You'll find it in your order confirmation email."
            value={orderNumber}
            onChange={(e) => {
              setOrderNumber(e.target.value);
              setErrors((x) => ({ ...x, orderNumber: undefined }));
            }}
            error={errors.orderNumber}
          />
          <TextField
            id="gs-match"
            label="Postcode or email"
            icon="envelopeBold"
            required
            placeholder="e.g. SW1A 1AA or you@email.com"
            autoComplete="email"
            value={postcodeOrEmail}
            onChange={(e) => {
              setPostcodeOrEmail(e.target.value);
              setErrors((x) => ({ ...x, postcodeOrEmail: undefined }));
            }}
            error={errors.postcodeOrEmail}
          />
          {failure ? <Notice className="mb-4">{failure}</Notice> : null}
          <Button type="submit" block disabled={sending}>
            {sending ? "Sending code…" : "Send me a code"}
            {sending ? null : <Icon name="arrowRight" size={18} />}
          </Button>
        </form>
      </FormCard>
    </div>
  );
}

function GuestCode({ challenge, onVerified, onResent, onBack }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const minutes = Math.max(1, Math.round((Number(challenge.expiresInSeconds) || 600) / 60));

  const verify = async (e) => {
    e.preventDefault();
    setError("");
    setInfo("");
    if (!isGuestCode(code)) {
      setError("Enter the 4-digit code from the email.");
      document.getElementById("gs-code")?.focus();
      return;
    }
    setBusy(true);
    try {
      const d = await guestSupport.verify(challenge.challengeId, code.trim());
      onVerified(d.token, d.expiresInSeconds);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const resend = async () => {
    setError("");
    setInfo("");
    setResending(true);
    try {
      const d = await guestSupport.start(challenge.orderNumber, challenge.postcodeOrEmail);
      onResent({ ...challenge, ...d });
      setCode("");
      setInfo(`We've sent a new code to ${d.sentTo}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setResending(false);
    }
  };

  return (
    <FormCard title="Enter your code" intro={`We've sent a 4-digit code to ${challenge.sentTo}. It works for ${minutes} minutes.`}>
      <form onSubmit={verify} noValidate>
        <TextField
          id="gs-code"
          label="Code"
          required
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={4}
          placeholder="4 digits"
          value={code}
          onChange={(e) => {
            setCode(e.target.value.replace(/\D/g, "").slice(0, 4));
            setError("");
          }}
          error={error || undefined}
          className="[&_input]:tracking-[0.3em]"
        />
        {info ? <Notice tone="info" className="mb-4">{info}</Notice> : null}
        <Button type="submit" block disabled={busy}>
          {busy ? "Checking…" : "Continue"}
        </Button>
      </form>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[14.5px]">
        <button type="button" className="cursor-pointer border-0 bg-transparent p-0 font-bold text-jdc-blue hover:text-jdc-blue-dark disabled:opacity-60" onClick={resend} disabled={resending}>
          {resending ? "Sending…" : "Send a new code"}
        </button>
        <button type="button" className="cursor-pointer border-0 bg-transparent p-0 font-semibold text-jdc-muted hover:text-jdc-navy" onClick={onBack}>
          Use another order
        </button>
      </div>
    </FormCard>
  );
}
