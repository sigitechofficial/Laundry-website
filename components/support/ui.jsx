"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Icon from "../ds/Icon";
import ProtoIcon from "../proto/ProtoIcon";
import { cx } from "../ds/cx";
import { statusTone } from "../../utilities/supportTickets";
import { preparePhoto } from "../../utilities/supportApi";

/* Shared pieces for the /support pages, in the profile / contact page style. */

export const PANEL = "rounded-jdc-lg border border-jdc-line bg-jdc-white p-[26px] max-[720px]:rounded-[20px] max-[720px]:p-[18px]";
export const H2 = "m-0 font-display text-[20px] font-bold text-jdc-navy max-[720px]:text-[18px]";
export const MUTED = "m-0 text-[14.5px] text-jdc-muted";

const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const dateTimeFmt = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

export function fmtDate(v) {
  const d = v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? dateFmt.format(d) : "";
}
export function fmtDateTime(v) {
  const d = v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? dateTimeFmt.format(d) : "";
}

export function StatusBadge({ status, label }) {
  const tone = statusTone(status);
  return (
    <span
      className={cx(
        "inline-flex h-7 flex-none items-center whitespace-nowrap rounded-jdc-pill px-3 text-[13px] font-bold",
        tone === "open" && "bg-jdc-blue-tint text-jdc-blue-dark",
        tone === "action" && "bg-[#FFF4DB] text-[#8A5A00]",
        tone === "done" && "bg-[#F1F3F7] text-[#5B6478]"
      )}
    >
      {label || status}
    </span>
  );
}

/** Radio-like selectable card. */
export function ChoiceCard({ selected, onClick, title, sub, aside, icon, className }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cx(
        "flex w-full min-w-0 cursor-pointer items-center gap-3.5 rounded-[16px] border-[1.5px] bg-jdc-white px-4 py-3.5 text-left [transition:border-color_0.2s,background_0.2s]",
        selected ? "border-jdc-blue bg-[#F5F9FF]" : "border-jdc-line hover:border-jdc-line-strong",
        className
      )}
    >
      {icon ? (
        <span className="flex size-10 flex-none items-center justify-center rounded-[12px] bg-[#F1F3F7] text-[#6B7385]">
          <Icon name={icon} size={20} />
        </span>
      ) : null}
      <span className="min-w-0 flex-1">
        <strong className="block text-[15.5px] font-bold leading-snug text-jdc-navy">{title}</strong>
        {sub ? <small className="mt-0.5 block text-[13.5px] leading-snug text-jdc-muted">{sub}</small> : null}
      </span>
      {aside}
      <span
        aria-hidden="true"
        className={cx(
          "flex size-[22px] flex-none items-center justify-center rounded-full border-[1.5px]",
          selected ? "border-jdc-blue bg-jdc-blue text-white" : "border-[#C5CEDD]"
        )}
      >
        {selected ? <Icon name="check" size={12} /> : null}
      </span>
    </button>
  );
}

/** Inline error / info box. */
export function Notice({ tone = "error", children, className }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cx(
        "flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-[14.5px] font-semibold [&>svg]:mt-[3px] [&>svg]:flex-none",
        tone === "error" ? "bg-jdc-danger-tint text-jdc-danger" : "bg-jdc-blue-tint text-jdc-blue-dark",
        className
      )}
    >
      <Icon name={tone === "error" ? "info" : "checkBold"} size={16} />
      <span className="min-w-0">{children}</span>
    </div>
  );
}

export function FieldError({ id, children }) {
  if (!children) return null;
  return (
    <p id={id} role="alert" className="m-0 mt-2 text-[13px] font-semibold text-jdc-danger">
      {children}
    </p>
  );
}

/**
 * Photo picker: thumbnails, remove, "2 of 5". Photos are shrunk in the browser before
 * they are kept (utilities/supportApi.js preparePhoto). value: [{ id, file, preview }].
 */
export function PhotoPicker({ value, onChange, max = 5, min = 0, error, label = "Photos" }) {
  const inputId = useId();
  const errId = useId();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const latest = useRef(value);
  latest.current = value;

  // free the preview addresses when photos go away
  const previews = useMemo(() => value.map((p) => p.preview), [value]);
  const prev = useRef(previews);
  useEffect(() => {
    prev.current.filter((u) => !previews.includes(u)).forEach((u) => URL.revokeObjectURL(u));
    prev.current = previews;
  }, [previews]);
  useEffect(() => () => prev.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const add = async (files) => {
    setProblem("");
    const room = max - latest.current.length;
    const list = Array.from(files || []).slice(0, Math.max(0, room));
    if (files?.length > room) setProblem(`You can add up to ${max} photos.`);
    if (!list.length) return;
    setBusy(true);
    const added = [];
    for (const f of list) {
      try {
        const file = await preparePhoto(f);
        added.push({ id: `${Date.now()}-${Math.random()}`, file, preview: URL.createObjectURL(file) });
      } catch (e) {
        setProblem(e.message);
      }
    }
    setBusy(false);
    onChange([...latest.current, ...added]);
  };

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <span className="text-[14px] font-bold text-jdc-navy">
          {label}
          {min ? <span className="font-semibold text-jdc-muted"> (required)</span> : <span className="font-semibold text-jdc-muted"> (optional)</span>}
        </span>
        <span className="text-[13px] text-jdc-muted">
          {value.length} of {max}
        </span>
      </div>
      <div className="flex flex-wrap gap-2.5">
        {value.map((p, i) => (
          <div key={p.id} className="relative size-[84px] overflow-hidden rounded-[14px] border border-jdc-line bg-[#F1F3F7] max-[720px]:size-[76px]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.preview} alt={`Photo ${i + 1}`} className="size-full object-cover" />
            <button
              type="button"
              onClick={() => onChange(value.filter((x) => x.id !== p.id))}
              className="absolute right-1 top-1 flex size-7 cursor-pointer items-center justify-center rounded-full border-0 bg-[rgba(27,34,48,0.72)] text-white hover:bg-jdc-navy"
              aria-label={`Remove photo ${i + 1}`}
            >
              <ProtoIcon name="close" size={14} />
            </button>
          </div>
        ))}
        {value.length < max ? (
          <label
            htmlFor={inputId}
            className={cx(
              "flex size-[84px] cursor-pointer flex-col items-center justify-center gap-1 rounded-[14px] border-[1.5px] border-dashed border-[#C5CEDD] bg-jdc-white text-[12.5px] font-bold text-jdc-navy hover:border-jdc-blue hover:text-jdc-blue max-[720px]:size-[76px]",
              busy && "pointer-events-none opacity-60",
              error && "border-jdc-danger"
            )}
          >
            <ProtoIcon name="camera" size={22} />
            {busy ? "Adding…" : "Add photo"}
          </label>
        ) : null}
      </div>
      <input
        id={inputId}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
        multiple
        className="sr-only"
        aria-describedby={error ? errId : undefined}
        onChange={(e) => {
          add(e.target.files);
          e.target.value = "";
        }}
      />
      <p className="m-0 mt-2 text-[13px] text-jdc-muted">JPG, PNG or HEIC. Up to {max} photos.</p>
      <FieldError>{problem}</FieldError>
      <FieldError id={errId}>{error}</FieldError>
    </div>
  );
}

/** Centred spinner block while something loads. */
export function Loading({ label = "Loading…" }) {
  return (
    <div className="flex items-center justify-center gap-3 py-14 text-[15px] text-jdc-muted" role="status">
      <span className="size-5 animate-spin rounded-full border-2 border-jdc-line border-t-jdc-blue" aria-hidden="true" />
      {label}
    </div>
  );
}
