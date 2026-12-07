"use client";

import { useMemo, useRef, useState } from "react";
import Button from "../ds/Button";
import Icon from "../ds/Icon";
import { cx } from "../ds/cx";
import { TextAreaField, TextField } from "../ds/Form";
import {
  CONTACT_OPTIONS,
  DEFAULT_MAX_PHOTOS,
  DEFAULT_MIN_DESCRIPTION,
  MAX_DESCRIPTION,
  groupCategories,
  orderLine,
  pickedItems,
  validateReport,
} from "../../utilities/supportTickets";
import { ChoiceCard, FieldError, H2, MUTED, Notice, PANEL, PhotoPicker, fmtDate } from "./ui";

/** Summary of the order the report is about (or "not about an order"). */
export function OrderSummary({ order, onChange, changeLabel = "Change" }) {
  return (
    <div className={cx(PANEL, "flex items-center gap-4 py-[18px]")}>
      <span className="flex size-11 flex-none items-center justify-center rounded-[12px] bg-[#F1F3F7] text-[#6B7385]">
        <Icon name={order ? "bag" : "chat"} size={22} />
      </span>
      <div className="min-w-0 flex-1">
        <strong className="block font-display text-[17px] text-jdc-navy">
          {order ? `Order ${order.orderTrackId}` : "Not about an order"}
        </strong>
        <small className="block text-[13.5px] text-jdc-muted">
          {order
            ? orderLine(order, fmtDate)
            : "Account, plans, the app or website, or feedback"}
        </small>
      </div>
      {onChange ? (
        <button
          type="button"
          onClick={onChange}
          className="h-[38px] flex-none cursor-pointer rounded-jdc-pill border border-jdc-line bg-jdc-white px-4 text-[14px] font-bold text-jdc-navy hover:border-jdc-line-strong hover:bg-jdc-paper"
        >
          {changeLabel}
        </button>
      ) : null}
    </div>
  );
}

/**
 * The report form, the same for signed-in customers and guests:
 * problem (grouped) → items (when needed) → description → photos → how to reply.
 * onSubmit(fields, photos) does the call and throws an Error with a message on failure.
 */
export default function ReportForm({ order, lines = [], categories = [], maxPhotos, minDescription, onSubmit, defaultContact = "email" }) {
  const max = Number(maxPhotos) || DEFAULT_MAX_PHOTOS;
  const minText = Number(minDescription) || DEFAULT_MIN_DESCRIPTION;
  const groups = useMemo(() => groupCategories(categories, { withOrder: Boolean(order) }), [categories, order]);

  const [code, setCode] = useState("");
  const [picked, setPicked] = useState({});
  const [description, setDescription] = useState("");
  const [photos, setPhotos] = useState([]);
  const [contactPreference, setContact] = useState(defaultContact);
  const [contactTime, setContactTime] = useState("");
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState("");
  const refs = { category: useRef(null), items: useRef(null), description: useRef(null), photos: useRef(null), contactTime: useRef(null) };

  const category = groups.flatMap((g) => g.items).find((c) => c.code === code) || null;
  const form = { category, description, picked, photos, contactPreference, contactTime };
  const clear = (k) => errors[k] && setErrors((e) => ({ ...e, [k]: undefined }));

  const submit = async (e) => {
    e.preventDefault();
    setFailure("");
    const found = validateReport(form, { minDescription: minText });
    setErrors(found);
    const first = ["category", "items", "description", "photos", "contactTime"].find((k) => found[k]);
    if (first) {
      const el = refs[first].current;
      el?.scrollIntoView?.({ behavior: "smooth", block: "center" });
      el?.focus?.({ preventScroll: true });
      return;
    }
    setSending(true);
    try {
      await onSubmit(
        {
          categoryCode: category.code,
          bookingId: order?.bookingId,
          description: description.trim(),
          items: category.needsItems ? JSON.stringify(pickedItems(picked)) : undefined,
          contactPreference,
          contactTime: contactPreference === "phone" ? contactTime.trim() : undefined,
        },
        photos
      );
    } catch (err) {
      setFailure(err?.message || "Something went wrong. Please try again.");
      setSending(false);
    }
  };

  if (!groups.length) {
    return (
      <div className={PANEL}>
        <p className={MUTED}>
          {order
            ? "There is nothing to report for this order online yet. Please contact us and we will help."
            : "Reporting a problem online is not available right now. Please contact us and we will help."}
        </p>
      </div>
    );
  }

  const textLen = description.trim().length;

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <section className={PANEL} aria-labelledby="rp-what">
        <h2 id="rp-what" className={H2}>
          What went wrong?
        </h2>
        <div ref={refs.category} tabIndex={-1} className="outline-none">
          {groups.map((g) => (
            <fieldset key={g.group} className="m-0 mt-5 min-w-0 border-0 p-0">
              <legend className="mb-2.5 p-0 text-[13px] font-bold uppercase tracking-[0.06em] text-jdc-muted">{g.label}</legend>
              <div className="grid grid-cols-2 gap-2.5 max-[720px]:grid-cols-1">
                {g.items.map((c) => (
                  <ChoiceCard
                    key={c.code}
                    selected={code === c.code}
                    title={c.label}
                    onClick={() => {
                      setCode(c.code);
                      clear("category");
                      setErrors((e) => ({ ...e, items: undefined, photos: undefined }));
                    }}
                  />
                ))}
              </div>
            </fieldset>
          ))}
        </div>
        <FieldError>{errors.category}</FieldError>
      </section>

      {category ? (
        <>
          {category.needsItems ? (
            <section className={PANEL} aria-labelledby="rp-items">
              <h2 id="rp-items" className={H2}>
                Which items?
              </h2>
              <p className={cx(MUTED, "mt-1")}>{category.hint || "Tick the items this is about."}</p>
              <div ref={refs.items} tabIndex={-1} className="mt-4 grid gap-2.5 outline-none">
                {lines.length ? (
                  lines.map((l) => {
                    const qty = picked[l.id] || 0;
                    const on = qty > 0;
                    return (
                      <div
                        key={l.id}
                        className={cx(
                          "flex items-center gap-3 rounded-[14px] border-[1.5px] px-4 py-3",
                          on ? "border-jdc-blue bg-[#F5F9FF]" : "border-jdc-line"
                        )}
                      >
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                          <input
                            type="checkbox"
                            checked={on}
                            onChange={(e) => {
                              setPicked((p) => ({ ...p, [l.id]: e.target.checked ? 1 : 0 }));
                              clear("items");
                            }}
                            className="size-5 flex-none cursor-pointer accent-[var(--jdc-blue)]"
                          />
                          <span className="min-w-0">
                            <strong className="block text-[15px] font-bold leading-snug text-jdc-navy">{l.name}</strong>
                            <small className="block text-[13px] text-jdc-muted">
                              {[l.service, l.qty > 1 ? `${l.qty} in the order` : null].filter(Boolean).join(" · ")}
                            </small>
                          </span>
                        </label>
                        {on && l.qty > 1 ? (
                          <label className="flex flex-none items-center gap-2 text-[13px] font-semibold text-jdc-muted">
                            How many
                            <select
                              value={qty}
                              onChange={(e) => setPicked((p) => ({ ...p, [l.id]: Number(e.target.value) }))}
                              className="h-9 cursor-pointer rounded-[10px] border border-jdc-line bg-jdc-white px-2 text-[15px] font-bold text-jdc-navy"
                            >
                              {Array.from({ length: l.qty }, (_, i) => i + 1).map((n) => (
                                <option key={n} value={n}>
                                  {n}
                                </option>
                              ))}
                            </select>
                          </label>
                        ) : null}
                      </div>
                    );
                  })
                ) : (
                  <p className={MUTED}>We couldn&apos;t load the items for this order. Please name them in the description.</p>
                )}
              </div>
              <FieldError>{errors.items}</FieldError>
            </section>
          ) : null}

          <section className={PANEL} aria-labelledby="rp-desc">
            <h2 id="rp-desc" className={cx(H2, "mb-1")}>
              Tell us what happened
            </h2>
            {category.hint && !category.needsItems ? <p className={cx(MUTED, "mb-4")}>{category.hint}</p> : <div className="mb-4" />}
            <TextAreaField
              ref={refs.description}
              id="rp-description"
              label="Description"
              required
              placeholder="What happened, and when did you notice it?"
              maxLength={MAX_DESCRIPTION}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                clear("description");
              }}
              error={errors.description}
              hint={textLen < minText ? `At least ${minText} characters (${textLen} so far).` : `${textLen} characters.`}
              className="mb-0"
            />
            <div ref={refs.photos} tabIndex={-1} className="mt-5 outline-none">
              <PhotoPicker
                value={photos}
                onChange={(v) => {
                  setPhotos(v);
                  clear("photos");
                }}
                max={max}
                min={Number(category.minPhotos) || 0}
                error={errors.photos}
              />
            </div>
          </section>

          <section className={PANEL} aria-labelledby="rp-reply">
            <h2 id="rp-reply" className={H2}>
              How should we reply?
            </h2>
            <div className="mt-4 grid grid-cols-3 gap-2.5 max-[520px]:grid-cols-1" role="radiogroup" aria-labelledby="rp-reply">
              {CONTACT_OPTIONS.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={contactPreference === o.value}
                  onClick={() => {
                    setContact(o.value);
                    clear("contactTime");
                  }}
                  className={cx(
                    "flex h-12 cursor-pointer items-center justify-center gap-2 rounded-[14px] border-[1.5px] bg-jdc-white px-3 text-[15px] font-bold [transition:border-color_0.2s]",
                    contactPreference === o.value ? "border-jdc-blue bg-[#F5F9FF] text-jdc-blue-dark" : "border-jdc-line text-jdc-navy hover:border-jdc-line-strong"
                  )}
                >
                  <Icon name={o.value === "email" ? "envelope" : o.value === "phone" ? "phone" : "chat"} size={18} />
                  {o.label}
                </button>
              ))}
            </div>
            <p className={cx(MUTED, "mt-3 text-[13.5px]")}>
              {contactPreference === "email"
                ? "We'll email you, and you can also follow the ticket here."
                : contactPreference === "phone"
                  ? "We'll call the phone number on your account."
                  : "We'll reply in the Just Dry Cleans app (My tickets)."}
            </p>
            {contactPreference === "phone" ? (
              <TextField
                ref={refs.contactTime}
                id="rp-contact-time"
                label="A good time to call"
                required
                placeholder="e.g. Weekdays after 5pm"
                maxLength={120}
                value={contactTime}
                onChange={(e) => {
                  setContactTime(e.target.value);
                  clear("contactTime");
                }}
                error={errors.contactTime}
                className="mb-0 mt-4"
              />
            ) : null}
          </section>

          {failure ? <Notice>{failure}</Notice> : null}
          <Button type="submit" block disabled={sending} aria-busy={sending || undefined}>
            {sending ? "Sending…" : "Send report"}
            {sending ? null : <Icon name="arrowRight" size={18} />}
          </Button>
        </>
      ) : null}
    </form>
  );
}
