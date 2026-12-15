"use client";

import Link from "next/link";
import { useId, useState } from "react";
import Dialog from "../ds/Dialog";
import Icon from "../ds/Icon";
import ProtoIcon from "../proto/ProtoIcon";
import { cx } from "../ds/cx";
import * as ui from "../booking/ui";
import { useGetSupportContactQuery } from "@/app/store/services/api";
import { BASE_URL } from "../../utilities/URL";
import { onHoldLabel, orderFeesView, paymentIssueView, refundView, repairRows, storageFeeView } from "../../utilities/orderCards";

/*
 * Order detail cards the customer app has: on-hold button, refund banner, failed
 * payment, storage fee, unpaid fees, photos and the contact sheet. What they say is
 * decided in utilities/orderCards.js.
 */

const CARD = "rounded-xl border px-4 py-3 font-sf";
const TONE = {
  info: "border-[#C9DDFB] bg-jdc-blue-tint",
  warn: "border-amber-200 bg-amber-50",
  good: "border-green-200 bg-green-50",
  danger: "border-red-200 bg-red-50",
};
const PILL = { good: "bg-green-100 text-green-900", warn: "bg-amber-100 text-amber-900", muted: "bg-jdc-paper text-jdc-muted" };
const CARD_BTN =
  "mt-3 flex h-11 w-full items-center justify-center rounded-xl text-[14.5px] font-semibold no-underline";
const CARDS_TAB = "/profile?tab=payment-methods";

function Notice({ tone, title, children }) {
  return (
    <section className={cx(CARD, TONE[tone] || TONE.info)} aria-label={title}>
      <p className="m-0 text-[15px] font-semibold text-jdc-navy">{title}</p>
      {children}
    </section>
  );
}

/** "On hold · your reply needed" / "On-hold items (resolved)": opens the on-hold page. */
export function OnHoldLink({ onHold }) {
  const label = onHoldLabel(onHold);
  if (!label) return null;
  return (
    <Link
      href="/profile?tab=on-hold-bookings"
      className={cx(
        "flex w-full items-center justify-center gap-2 rounded-jdc-pill border px-5 py-3 text-[15px] font-semibold no-underline",
        onHold.waiting ? "border-amber-300 bg-amber-50 text-amber-900" : "border-jdc-line bg-white text-jdc-navy hover:bg-jdc-paper"
      )}
    >
      <ProtoIcon name="pause" size={18} /> {label}
    </Link>
  );
}

/** Refund, failed payment, storage fee and unpaid fees of one order. */
export default function OrderMoneyCards({ order, currency }) {
  const refund = refundView(order?.refunds, currency);
  const issue = paymentIssueView(order);
  const storage = storageFeeView(order?.paymentSummary?.storageFee, currency);
  const fees = orderFeesView(order, currency);

  return (
    <>
      {issue ? (
        <Notice tone={issue.tone} title={issue.title}>
          <p className={cx("m-0 mt-1 text-sm", issue.tone === "danger" ? "text-red-800" : "text-jdc-muted")}>{issue.body}</p>
          {issue.canUpdate ? (
            <Link href={CARDS_TAB} className={cx(CARD_BTN, issue.tone === "danger" ? "bg-red-600 text-white" : "bg-jdc-blue text-white")}>
              Update payment method
            </Link>
          ) : null}
        </Notice>
      ) : null}

      {refund ? (
        <Notice tone="info" title={refund.title}>
          <p className="m-0 mt-1 text-sm text-[#0060D6]">{refund.body}</p>
          {refund.reason ? <p className="m-0 mt-1.5 text-sm font-medium text-[#0060D6]">Reason: {refund.reason}</p> : null}
          {refund.lines.length ? (
            <ul className="m-0 mt-1.5 list-disc pl-4 text-xs text-[#0060D6]">
              {refund.lines.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          ) : null}
        </Notice>
      ) : null}

      {fees.earlier ? (
        <section className={cx(CARD, "border-gray-200 bg-white")} aria-label="Unpaid fees from earlier orders">
          <div className="flex items-start justify-between gap-4">
            <p className="m-0 text-sm font-semibold">
              Unpaid fees from earlier orders
              <span className={cx("block text-xs font-semibold", fees.earlier.paid ? "text-green-700" : "text-amber-800")}>{fees.earlier.note}</span>
            </p>
            <p className="m-0 shrink-0 text-sm font-semibold">{fees.earlier.total}</p>
          </div>
          <FeeLines lines={fees.earlier.lines} />
        </section>
      ) : null}

      {fees.own ? (
        <section className={cx(CARD, "border-gray-200 bg-white")} aria-label="Fees from this order">
          <p className="m-0 text-sm font-semibold">Fees from this order</p>
          <FeeLines lines={fees.own} />
        </section>
      ) : null}

      {storage ? (
        <Notice tone={storage.tone} title={storage.title}>
          <p className="m-0 mt-1 text-sm text-jdc-muted">{storage.body}</p>
        </Notice>
      ) : null}
    </>
  );
}

function FeeLines({ lines }) {
  return (
    <ul className="m-0 mt-2 list-none p-0">
      {lines.map((line, i) => (
        <li key={i} className="flex items-start justify-between gap-4 border-t border-gray-200 py-2 text-sm last:pb-0">
          <span className="min-w-0 break-words text-theme-psGray">
            {line.title}
            {line.detail ? <span className="block text-xs">{line.detail}</span> : null}
            {line.status ? (
              <span className={cx("mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold", PILL[line.tone])}>{line.status}</span>
            ) : null}
          </span>
          <span className={cx("shrink-0", line.struck && "text-jdc-muted line-through")}>{line.amount}</span>
        </li>
      ))}
    </ul>
  );
}

/** Photo thumbnails that open large, with next / previous. `photos` = [{ src, alt }]. */
export function PhotoViewer({ photos, index, onIndex, onClose }) {
  const open = index != null && Boolean(photos[index]);
  const photo = open ? photos[index] : null;
  const step = (by) => onIndex((index + by + photos.length) % photos.length);
  return (
    <Dialog open={open} onClose={onClose} label="Photo" width="lg">
      <div className={ui.MODAL_HEAD}>
        <b>{photos.length > 1 ? `Photo ${(index ?? 0) + 1} of ${photos.length}` : "Photo"}</b>
        <button type="button" className={ui.MODAL_X} onClick={onClose}>Close</button>
      </div>
      <div className="flex items-center justify-center bg-jdc-navy">
        {photo ? <img src={photo.src} alt={photo.alt} className="max-h-[70vh] w-full object-contain" /> : null}
      </div>
      {photos.length > 1 ? (
        <div className="flex justify-between gap-3 px-6 py-4">
          <button type="button" className={cx(ui.BTN, ui.BTN_GHOST, "h-11 px-5")} onClick={() => step(-1)}>Previous</button>
          <button type="button" className={cx(ui.BTN, ui.BTN_GHOST, "h-11 px-5")} onClick={() => step(1)}>Next</button>
        </div>
      ) : null}
    </Dialog>
  );
}

/** Small photos in a row; each opens large. `urls` are API paths or { imageUrl }. */
function PhotoRow({ urls, label, size }) {
  const [index, setIndex] = useState(null);
  const photos = (Array.isArray(urls) ? urls : [])
    .map((u) => (typeof u === "string" ? u : u?.imageUrl))
    .filter(Boolean)
    .map((u, i) => ({ src: /^https?:/i.test(u) ? u : BASE_URL + u.replace(/^\/+/, ""), alt: `${label} ${i + 1}` }));
  if (!photos.length) return null;
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {photos.map((p, i) => (
          <button key={p.src} type="button" onClick={() => setIndex(i)} className={cx(size, "cursor-pointer overflow-hidden rounded-xl border border-jdc-line bg-jdc-paper p-0")} aria-label={`Open ${p.alt}`}>
            <img src={p.src} alt="" className="size-full object-cover" />
          </button>
        ))}
      </div>
      <PhotoViewer photos={photos} index={index} onIndex={setIndex} onClose={() => setIndex(null)} />
    </>
  );
}

/** The photos the customer added for the driver when booking. */
export function PickupPhotos({ urls }) {
  if (!Array.isArray(urls) || !urls.length) return null;
  return (
    <div className="space-y-3 font-sf">
      <p className="font-youth font-bold">{urls.length === 1 ? "Pickup photo" : `Pickup photos (${urls.length})`}</p>
      <PhotoRow urls={urls} label="Pickup photo" size="size-20" />
    </div>
  );
}

/** Repairs and alterations the customer asked for on one service. */
export function RepairList({ lines }) {
  const rows = repairRows(lines);
  if (!rows.length) return null;
  return (
    <ul className="m-0 grid list-none gap-2 rounded-[10px] border border-jdc-line bg-white px-3 py-2 text-[12.5px] leading-[1.4]">
      {rows.map((r, i) => (
        <li key={i} className="grid gap-1.5 border-t border-jdc-line pt-2 first:border-t-0 first:pt-0">
          <span className="flex items-baseline justify-between gap-3 text-[13px] font-bold text-jdc-navy">
            <span className="min-w-0 break-words">{r.garment}</span>
            <span className="flex-none">× {r.quantity}</span>
          </span>
          {r.work ? <span className="break-words text-jdc-navy">{r.work}</span> : null}
          {r.note ? <span className="break-words text-jdc-navy"><span className="text-jdc-muted">Note: </span>{r.note}</span> : null}
          <PhotoRow urls={r.photos} label={`${r.garment} photo`} size="size-14" />
        </li>
      ))}
    </ul>
  );
}

/** "Contact support": call, WhatsApp or email, from GET customer/supportContact. */
export function ContactSupport() {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const { data, isLoading } = useGetSupportContactQuery(undefined, { skip: !open });
  const contact = data?.data || {};
  const phone = String(contact.customerSupportPhone || contact.supportPhone || "").trim();
  const email = String(contact.supportEmail || "").trim();
  const hours = String(contact.supportHours || "").trim();
  const rows = [
    phone && { href: `tel:${phone.replace(/\s+/g, "")}`, icon: "phone", title: "Call support", value: phone },
    phone && { href: `https://wa.me/${phone.replace(/\D/g, "")}`, icon: "whatsapp", title: "WhatsApp", value: phone, blank: true },
    email && { href: `mailto:${email}`, icon: "envelope", title: "Email support", value: email },
  ].filter(Boolean);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full cursor-pointer items-center justify-center rounded-jdc-pill border border-jdc-line bg-white px-5 py-3 text-[15px] font-semibold text-jdc-navy hover:bg-jdc-paper"
      >
        Contact support
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} labelledBy={titleId} width="sm">
        <div className={ui.MODAL_HEAD}>
          <b id={titleId}>Contact support</b>
          <button type="button" className={ui.MODAL_X} onClick={() => setOpen(false)}>Close</button>
        </div>
        <div className="grid gap-2.5 px-6 py-5">
          <p className="m-0 text-sm text-jdc-muted">{hours || "Reach us on phone, email, or WhatsApp"}</p>
          {isLoading ? <p className="m-0 text-sm text-jdc-muted" role="status">Loading…</p> : null}
          {rows.map((r) => (
            <a
              key={r.title}
              href={r.href}
              {...(r.blank ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              className="flex items-center gap-3.5 rounded-xl border border-jdc-line px-4 py-3 text-jdc-navy no-underline hover:bg-jdc-paper"
            >
              <Icon name={r.icon} size={22} />
              <span className="min-w-0">
                <b className="block text-[15px]">{r.title}</b>
                <small className="block break-words text-[13.5px] text-jdc-muted">{r.value}</small>
              </span>
            </a>
          ))}
          {!isLoading && !rows.length ? (
            <Link href="/contact-us" className="text-[15px] font-semibold text-jdc-blue">Open the contact page</Link>
          ) : null}
        </div>
      </Dialog>
    </>
  );
}
