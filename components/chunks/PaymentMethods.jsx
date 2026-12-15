"use client";

import { useCallback, useEffect, useState } from "react";
import { loadStripe } from "@stripe/stripe-js";
import { CardElement, Elements, useElements, useStripe } from "@stripe/react-stripe-js";
import { addToast } from "@heroui/react";
import ProtoIcon from "../proto/ProtoIcon";
import EmptyState from "../ds/EmptyState";
import Dialog from "../ds/Dialog";
import { Bone } from "../ds/Skeleton";
import { cx } from "../ds/cx";
import * as ui from "../booking/ui";
import { paymentMethodsApi } from "../../utilities/accountApi";
import { cardBrandLabel, cardBrandShort, cardExpiry, cardMasked, orderCards } from "../../utilities/accountFormat";

/*
 * Profile -> Payment methods (the app's PaymentMethodsScreen).
 * Saved cards with brand, last 4 digits and expiry. Only one card is active: it pays for
 * open card bookings. "Set active" switches it, the bin removes a card (after a
 * confirm), "Add new card" saves a card with a Stripe SetupIntent (no charge) and makes
 * it the active one.
 *
 * API: GET customer/payment-methods, POST customer/payment-methods/setup-intent,
 * POST customer/payment-methods { paymentMethodId }, PATCH customer/payment-methods/default
 * { paymentMethodId }, DELETE customer/payment-methods/:paymentMethodId.
 *
 * Stripe key: the same NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY_2 as the checkout
 * (utilities/StripeCheckout.jsx); Stripe.js loads only when "Add new card" is opened.
 */

const STRIPE_KEY = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY_2;
let stripePromise = null;
const getStripe = () => {
  if (!STRIPE_KEY) return null;
  if (!stripePromise) stripePromise = loadStripe(STRIPE_KEY);
  return stripePromise;
};

const WRAP = "grid w-full gap-3 xl:max-w-[859px]";
const CHIP = "inline-flex h-6 flex-none items-center rounded-jdc-pill px-2.5 text-[11.5px] font-bold";

// Card field look: site font and colours, like the checkout's Payment Element
const CARD_OPTIONS = {
  hidePostalCode: true,
  style: {
    base: {
      fontFamily: "Figtree, system-ui, sans-serif",
      fontSize: "16px",
      color: "#1B2230",
      "::placeholder": { color: "#8A93A6" },
    },
    invalid: { color: "#C0392B" },
  },
};

function TrashIcon({ size = 17 }) {
  // Phosphor "trash" (regular), same set as the other icons
  return (
    <svg width={size} height={size} viewBox="0 0 256 256" fill="currentColor" aria-hidden="true">
      <path d="M216,48H176V40a24,24,0,0,0-24-24H104A24,24,0,0,0,80,40v8H40a8,8,0,0,0,0,16h8V208a16,16,0,0,0,16,16H192a16,16,0,0,0,16-16V64h8a8,8,0,0,0,0-16ZM96,40a8,8,0,0,1,8-8h48a8,8,0,0,1,8,8v8H96Zm96,168H64V64H192ZM112,104v64a8,8,0,0,1-16,0V104a8,8,0,0,1,16,0Zm48,0v64a8,8,0,0,1-16,0V104a8,8,0,0,1,16,0Z" />
    </svg>
  );
}

function BrandBadge({ brand }) {
  return (
    <span className="flex h-[26px] w-10 flex-none items-center justify-center rounded-[5px] bg-[#1434CB] text-[11px] font-extrabold italic leading-none text-white">
      {cardBrandShort(brand)}
    </span>
  );
}

const cardName = (c) => `${cardBrandLabel(c.brand)} ${cardMasked(c.last4)}`;

/** Card number / expiry / CVC field and the Save button (inside <Elements>). */
function AddCardForm({ onSaved, onCancel, onBusyChange }) {
  const stripe = useStripe();
  const elements = useElements();
  const [complete, setComplete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => onBusyChange?.(saving), [saving, onBusyChange]);

  const save = async (e) => {
    e.preventDefault();
    if (!stripe || !elements) {
      setMessage("The card form is still loading. Please wait…");
      return;
    }
    setSaving(true);
    setMessage("");
    try {
      // A new SetupIntent each time: one that failed cannot be confirmed again.
      const { data } = await paymentMethodsApi.setupIntent();
      if (!data?.clientSecret) throw new Error("Invalid setup response from server");
      const { error, setupIntent } = await stripe.confirmCardSetup(data.clientSecret, {
        payment_method: { card: elements.getElement(CardElement) },
      });
      if (error) throw new Error(error.message || "Card setup failed");
      const pm = typeof setupIntent?.payment_method === "string" ? setupIntent.payment_method : setupIntent?.payment_method?.id;
      if (!pm || !["succeeded", "processing"].includes(setupIntent?.status)) throw new Error("Card setup was cancelled or failed");
      const res = await paymentMethodsApi.add(pm);
      onSaved(res);
    } catch (err) {
      setMessage(err?.message || "Could not add card. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="grid gap-4">
      <label className="grid gap-2">
        <span className="text-[13.5px] font-medium text-jdc-muted">Card details</span>
        <span className="block rounded-xl border border-jdc-line bg-white px-3.5 py-[15px] focus-within:border-jdc-blue focus-within:[box-shadow:0_0_0_3px_rgba(2,120,254,0.14)]">
          <CardElement options={CARD_OPTIONS} onChange={(ev) => { setComplete(ev.complete); if (ev.error) setMessage(ev.error.message); else setMessage(""); }} />
        </span>
      </label>
      <p className="m-0 text-[13px] leading-[1.5] text-jdc-muted">
        Nothing is charged now. The card is saved to your account and becomes your active card for payments.
      </p>
      {message ? (
        <p role="alert" className="m-0 rounded-xl border border-[#F5C6C1] bg-[#FDECEA] px-3.5 py-2.5 text-[13.5px] font-semibold text-[#C0392B]">
          {message}
        </p>
      ) : null}
      <div className="grid gap-2.5">
        <button type="submit" className={cx(ui.BTN, "h-[52px] w-full justify-center")} disabled={saving || !complete || !stripe}>
          {saving ? <span className={ui.SPIN} aria-hidden="true" /> : null}
          Save card
        </button>
        <button
          type="button"
          className="h-11 cursor-pointer border-0 bg-transparent text-[15px] font-semibold text-jdc-muted disabled:opacity-55"
          disabled={saving}
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function PaymentMethods() {
  const [cards, setCards] = useState([]);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(null); // paymentMethodId being changed
  const [confirmRemove, setConfirmRemove] = useState(null);
  const [adding, setAdding] = useState(false);
  const [addBusy, setAddBusy] = useState(false);

  const apply = (data) => setCards(orderCards(data));

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setStatus("loading");
    try {
      const { data } = await paymentMethodsApi.list();
      apply(data);
      setStatus("ready");
    } catch (err) {
      setError(err?.message || "Failed to load payment methods");
      setStatus((s) => (quiet && s === "ready" ? s : "error"));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const setActive = async (card) => {
    if (busy || card.isDefault) return;
    setBusy(card.paymentMethodId);
    try {
      const res = await paymentMethodsApi.setActive(card.paymentMethodId);
      apply(res.data);
      addToast({ title: "Payment methods", description: res.message || "Active card updated", color: "success" });
    } catch (err) {
      addToast({ title: "Payment methods", description: err?.message || "Failed to update active card", color: "danger" });
      load(true);
    } finally {
      setBusy(null);
    }
  };

  const remove = async (card) => {
    setBusy(card.paymentMethodId);
    try {
      const res = await paymentMethodsApi.remove(card.paymentMethodId);
      apply(res.data);
      setConfirmRemove(null);
      addToast({ title: "Payment methods", description: res.message || "Card removed", color: "success" });
    } catch (err) {
      addToast({ title: "Payment methods", description: err?.message || "Failed to remove card", color: "danger" });
      setConfirmRemove(null);
      load(true);
    } finally {
      setBusy(null);
    }
  };

  const openAdd = () => {
    if (!STRIPE_KEY) {
      addToast({ title: "Payment methods", description: "Adding a card is not available right now. Please try again later.", color: "danger" });
      return;
    }
    setAdding(true);
  };

  const onSaved = (res) => {
    apply(res.data);
    setAdding(false);
    addToast({ title: "Payment methods", description: res.message || "Card saved and set as active", color: "success" });
    load(true);
  };

  const addButton = (
    <button type="button" className={cx(ui.BTN, "mt-1 h-12 w-full justify-center")} onClick={openAdd} disabled={Boolean(busy)}>
      <ProtoIcon name="plus" size={18} />
      Add new card
    </button>
  );

  let body;
  if (status === "loading" && !cards.length) {
    body = (
      <div className={WRAP}>
        <span className="sr-only" role="status">Loading your cards…</span>
        <Bone className="h-[18px] w-3/4 rounded-md" />
        <Bone className="h-[150px] w-full rounded-[20px]" />
        <Bone className="h-12 w-full rounded-full" />
      </div>
    );
  } else if (status === "error" && !cards.length) {
    body = (
      <EmptyState
        className="w-full xl:max-w-[859px]"
        icon="card"
        title="We couldn't load your cards"
        text={error || "Something went wrong"}
        actions={[{ label: "Retry", onClick: () => load() }]}
      />
    );
  } else if (!cards.length) {
    body = (
      <div className={WRAP}>
        <EmptyState icon="card" title="No card saved" text="Add a card to pay for laundry orders and keep open bookings up to date." />
        {addButton}
      </div>
    );
  } else {
    body = (
      <div className={WRAP}>
        <p className="m-0 px-0.5 text-[14px] leading-[1.5] text-jdc-muted">
          Only one card is active for payments. Adding a new card makes it active.
        </p>
        <section className="overflow-hidden rounded-[20px] border border-jdc-line bg-white" aria-labelledby="pmSaved">
          <h2 id="pmSaved" className="m-0 border-b border-jdc-line px-5 py-4 font-display text-[17px] font-bold text-jdc-navy max-[720px]:px-4">
            Saved cards
          </h2>
          <ul className="m-0 list-none p-0">
            {cards.map((c) => {
              const expiry = cardExpiry(c.expMonth, c.expYear);
              const rowBusy = busy === c.paymentMethodId;
              return (
                <li key={c.paymentMethodId} className="border-t border-jdc-line px-5 py-3.5 first:border-t-0 max-[720px]:px-4">
                  <div className="flex items-center gap-3">
                    <BrandBadge brand={c.brand} />
                    <div className="min-w-0 flex-1">
                      <p className="m-0 truncate text-[15px] font-bold text-jdc-navy">{cardName(c)}</p>
                      {expiry ? <p className="m-0 text-[13px] text-jdc-muted">Expires {expiry}</p> : null}
                    </div>
                    <div className="flex flex-none flex-wrap items-center justify-end gap-x-2.5 gap-y-1">
                      {c.isDefault ? (
                        <span className={cx(CHIP, "bg-[#E7F6EE] text-[#1E8E5A]")}>Active</span>
                      ) : c.isExpired ? (
                        <span className={cx(CHIP, "bg-[#FDECEA] text-[#C0392B]")}>Expired</span>
                      ) : null}
                      {!c.isDefault ? (
                        <button
                          type="button"
                          className="inline-flex cursor-pointer items-center gap-1.5 border-0 bg-transparent px-0 py-2 text-[13.5px] font-bold text-jdc-blue disabled:cursor-not-allowed disabled:text-[#A9B1C1]"
                          disabled={Boolean(busy)}
                          onClick={() => setActive(c)}
                        >
                          {rowBusy ? <span className={cx(ui.SPIN, "size-3.5")} aria-hidden="true" /> : null}
                          Set active
                        </button>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${cardName(c)}`}
                      title="Remove"
                      className="flex size-[34px] flex-none cursor-pointer items-center justify-center rounded-full border border-jdc-line bg-white text-jdc-muted hover:border-[#F1C4BE] hover:text-[#C0392B] disabled:cursor-not-allowed disabled:opacity-55"
                      disabled={Boolean(busy)}
                      onClick={() => setConfirmRemove(c)}
                    >
                      <TrashIcon />
                    </button>
                  </div>
                  {c.isExpired && c.isDefault ? (
                    <p className="m-0 mt-2.5 text-[13px] text-[#C0392B]">
                      This active card looks expired. Add a new card to keep payments working.
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
        {addButton}
      </div>
    );
  }

  return (
    <>
      {body}

      {/* Remove card? (the app's RemoveCardDialog) */}
      <Dialog open={Boolean(confirmRemove)} onClose={() => setConfirmRemove(null)} dismissible={!busy} labelledBy="pmRemoveTitle" width="sm">
        <div className={ui.CONFIRM_BODY}>
          <span className={cx(ui.CONFIRM_ICON, "bg-[#FDECEA] text-[#C0392B]")}>
            <TrashIcon size={26} />
          </span>
          <h3 id="pmRemoveTitle">Remove card?</h3>
          <p>This card will be removed from your account. You can add it again later if needed.</p>
          {confirmRemove ? (
            <div className="mt-4 flex items-center gap-3 rounded-xl border border-jdc-line px-3.5 py-3 text-left">
              <BrandBadge brand={confirmRemove.brand} />
              <div className="min-w-0 flex-1">
                <b className="block truncate text-[14.5px] text-jdc-navy">{cardName(confirmRemove)}</b>
                {cardExpiry(confirmRemove.expMonth, confirmRemove.expYear) ? (
                  <small className="block text-[12.5px] text-jdc-muted">Expires {cardExpiry(confirmRemove.expMonth, confirmRemove.expYear)}</small>
                ) : null}
              </div>
              {confirmRemove.isDefault ? <span className={cx(CHIP, "bg-[#E7F6EE] text-[#1E8E5A]")}>Active</span> : null}
            </div>
          ) : null}
          {confirmRemove?.isDefault ? (
            <p className="!mt-3 !text-[13.5px]">This is your active card. Another saved card will become active if available.</p>
          ) : null}
          <div className="mt-[22px] grid gap-2.5">
            <button
              type="button"
              className="inline-flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-jdc-pill border-0 bg-[#C0392B] text-[16px] font-bold text-white hover:bg-[#A93226] disabled:opacity-60"
              disabled={Boolean(busy)}
              onClick={() => confirmRemove && remove(confirmRemove)}
            >
              {busy ? <span className={ui.SPIN} aria-hidden="true" /> : null}
              Remove card
            </button>
            <button
              type="button"
              className="h-11 cursor-pointer border-0 bg-transparent text-[15px] font-semibold text-jdc-muted"
              disabled={Boolean(busy)}
              onClick={() => setConfirmRemove(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      </Dialog>

      {/* Add new card: Stripe card field, saved with a SetupIntent (no charge) */}
      <Dialog open={adding} onClose={() => setAdding(false)} dismissible={!addBusy} labelledBy="pmAddTitle" width="md">
        <div className={ui.MODAL_HEAD}>
          <b id="pmAddTitle">Add new card</b>
          <button type="button" className={ui.MODAL_X} onClick={() => setAdding(false)} disabled={addBusy}>
            Close
          </button>
        </div>
        <div className={ui.MODAL_BODY}>
          {adding && getStripe() ? (
            <Elements stripe={getStripe()}>
              <AddCardForm onSaved={onSaved} onCancel={() => setAdding(false)} onBusyChange={setAddBusy} />
            </Elements>
          ) : null}
        </div>
      </Dialog>
    </>
  );
}
