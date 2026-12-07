"use client";

import { useState } from "react";
import Button from "../ds/Button";
import Icon from "../ds/Icon";
import { cx } from "../ds/cx";
import { TextAreaField } from "../ds/Form";
import { BASE_URL } from "../../utilities/URL";
import { MAX_DESCRIPTION, attachmentUrl, promiseText } from "../../utilities/supportTickets";
import { H2, MUTED, Notice, PANEL, PhotoPicker, StatusBadge, fmtDate, fmtDateTime } from "./ui";

const CONTACT_LABEL = { app: "In the app", email: "Email", phone: "Phone call" };

function Attachments({ items }) {
  if (!items?.length) return null;
  return (
    <div className="mt-2.5 flex flex-wrap gap-2">
      {items.map((a) => {
        const href = attachmentUrl(BASE_URL, a.url);
        return (
          <a
            key={a.id}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="block size-[72px] overflow-hidden rounded-[12px] border border-jdc-line bg-[#F1F3F7]"
            title={a.name || "Photo"}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={href} alt={a.name || "Photo"} loading="lazy" className="size-full object-cover" />
          </a>
        );
      })}
    </div>
  );
}

function Message({ m }) {
  const mine = m.from === "customer";
  return (
    <li className={cx("flex", mine ? "justify-end" : "justify-start")}>
      <div
        className={cx(
          "max-w-[85%] rounded-[18px] px-4 py-3 max-[720px]:max-w-[92%]",
          mine ? "rounded-br-[6px] bg-jdc-blue text-white" : "rounded-bl-[6px] border border-jdc-line bg-jdc-white text-jdc-text",
          m.isAuto && "border-dashed bg-[#F7F9FC]"
        )}
      >
        <div className={cx("mb-1 flex flex-wrap items-baseline gap-x-2 text-[12.5px] font-semibold", mine ? "text-white/80" : "text-jdc-muted")}>
          <span>{mine ? "You" : m.senderName || "Just Dry Cleans"}</span>
          <span className="font-normal">{fmtDateTime(m.createdAt)}</span>
        </div>
        {m.body ? <p className="m-0 whitespace-pre-wrap break-words text-[15px] leading-normal">{m.body}</p> : null}
        <Attachments items={m.attachments} />
      </div>
    </li>
  );
}

/**
 * One ticket: header, details, the conversation, and the reply box.
 * onReply(body, photos) sends the reply and resolves to the updated ticket.
 */
export default function TicketThread({ ticket, onReply }) {
  const [body, setBody] = useState("");
  const [photos, setPhotos] = useState([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");

  const messages = (ticket.messages || []).filter((m) => !m.channel || m.channel === "customer");
  const resolved = ticket.status === "resolved";
  const closed = ticket.status === "closed";

  const send = async (e) => {
    e.preventDefault();
    setError("");
    setSent("");
    if (!body.trim() && !photos.length) {
      setError("Write a message or add a photo.");
      return;
    }
    setSending(true);
    try {
      await onReply(body.trim(), photos);
      setBody("");
      setPhotos([]);
      setSent(resolved ? "Thanks. We've reopened your ticket and will look at it again." : "Thanks, your message has been sent.");
    } catch (err) {
      setError(err?.message || "Your message was not sent. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid gap-4">
      <section className={PANEL} aria-labelledby="tk-title">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="m-0 text-[13.5px] font-bold tracking-[0.02em] text-jdc-muted">{ticket.ticketNumber}</p>
            <h2 id="tk-title" className="m-0 mt-0.5 font-display text-[22px] font-bold leading-tight text-jdc-navy max-[720px]:text-[19px]">
              {ticket.subject}
            </h2>
          </div>
          <StatusBadge status={ticket.status} label={ticket.statusLabel} />
        </div>
        <dl className="m-0 mt-4 grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-x-6 gap-y-3 text-[14.5px]">
          <div>
            <dt className="text-[12.5px] font-bold uppercase tracking-[0.05em] text-jdc-muted">Order</dt>
            <dd className="m-0 font-semibold text-jdc-navy">{ticket.orderTrackId || "Not about an order"}</dd>
          </div>
          <div>
            <dt className="text-[12.5px] font-bold uppercase tracking-[0.05em] text-jdc-muted">Opened</dt>
            <dd className="m-0 font-semibold text-jdc-navy">{fmtDate(ticket.createdAt)}</dd>
          </div>
          {ticket.contactPreference ? (
            <div>
              <dt className="text-[12.5px] font-bold uppercase tracking-[0.05em] text-jdc-muted">We reply by</dt>
              <dd className="m-0 font-semibold text-jdc-navy">{CONTACT_LABEL[ticket.contactPreference] || ticket.contactPreference}</dd>
            </div>
          ) : null}
        </dl>
        {ticket.items?.length ? (
          <p className="m-0 mt-3 text-[14.5px] text-jdc-text">
            <span className="font-bold text-jdc-navy">Items: </span>
            {ticket.items.map((i) => `${i.name}${i.qty > 1 ? ` × ${i.qty}` : ""}`).join(", ")}
          </p>
        ) : null}
        {!resolved && !closed && ticket.promise ? (
          <p className={cx(MUTED, "mt-3 flex items-center gap-2")}>
            <Icon name="clockBold" size={16} />
            {promiseText(ticket.promise)}
          </p>
        ) : null}
      </section>

      {ticket.resolutionNote && (resolved || closed) ? (
        <section className={cx(PANEL, "border-[#CFE3FF] bg-[#F5F9FF]")} aria-labelledby="tk-outcome">
          <h2 id="tk-outcome" className={H2}>
            Outcome
          </h2>
          <p className="m-0 mt-2 whitespace-pre-wrap text-[15px]">{ticket.resolutionNote}</p>
        </section>
      ) : null}

      <section aria-label="Conversation">
        <ol className="m-0 grid list-none gap-3 p-0">
          {messages.map((m) => (
            <Message key={m.id} m={m} />
          ))}
        </ol>
      </section>

      {ticket.canReply ? (
        <form onSubmit={send} noValidate className={PANEL} aria-labelledby="tk-reply">
          <h2 id="tk-reply" className={cx(H2, "mb-1")}>
            {resolved ? "Not solved?" : "Reply"}
          </h2>
          <p className={cx(MUTED, "mb-4")}>
            {resolved
              ? `Reply${ticket.reopenUntil ? ` by ${fmtDate(ticket.reopenUntil)}` : ""} and we'll reopen this ticket.`
              : "Add more detail or photos for our team."}
          </p>
          <TextAreaField
            id="tk-body"
            label="Your message"
            placeholder="Write a reply…"
            maxLength={MAX_DESCRIPTION}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="mb-4"
          />
          <PhotoPicker value={photos} onChange={setPhotos} max={5} />
          {error ? <Notice className="mt-4">{error}</Notice> : null}
          {sent ? (
            <Notice tone="info" className="mt-4">
              {sent}
            </Notice>
          ) : null}
          <Button type="submit" className="mt-5 max-[720px]:w-full" disabled={sending}>
            {sending ? "Sending…" : "Send reply"}
          </Button>
        </form>
      ) : (
        <div className={cx(PANEL, "text-center")}>
          <p className={MUTED}>
            {closed ? "This ticket is closed. If something is still wrong, please report a new problem." : "You can't reply to this ticket."}
          </p>
        </div>
      )}
    </div>
  );
}
