"use client";

import { useEffect, useId, useRef, useState } from "react";
import { addToast } from "@heroui/react";
import Dialog from "../ds/Dialog";
import ProtoIcon from "../proto/ProtoIcon";
import { cx } from "../ds/cx";
import * as ui from "../booking/ui";
import { fetchRepairCatalog } from "../../utilities/repairApi";
import { getRepairPhotos, setRepairPhotos } from "../../utilities/repairPhotos";
import {
  MAX_REPAIR_PHOTOS,
  makeRepairItem,
  optionSummary,
  pieceCount,
  repairServiceCartRow,
  validateGarmentDraft,
  validateRepairItems,
} from "../../utilities/repairBooking";

/*
 * Repairs / alterations picker on Add services: the website's version of the app's
 * RepairServiceBottomSheet. The customer picks a garment, then its repair options, then
 * optional instructions, photos and number of pieces, and adds it; the added garments are
 * listed (pieces can be changed, a garment removed) with an optional note for the service.
 * "Save repair details" puts the service in the cart (utilities/repairBooking.js).
 * Photos stay on this device until the order is placed (utilities/repairPhotos.js).
 */

const LABEL = "m-0 mb-2 text-[12px] font-bold uppercase tracking-[0.06em] text-jdc-muted";
const CHIP =
  "inline-flex min-h-[38px] cursor-pointer items-center rounded-jdc-pill border px-3.5 py-2 text-left text-[14px] leading-[1.3] transition-colors duration-150";
const CHIP_ON = "border-jdc-blue bg-jdc-blue-tint font-semibold text-jdc-blue";
const TILE = "relative size-[68px] flex-none overflow-hidden rounded-[14px] border border-jdc-line";

let nextPreviewId = 0;
const toPreview = (file) => ({ id: ++nextPreviewId, file, url: URL.createObjectURL(file) });

function PieceStepper({ value, onChange, label = "Pieces" }) {
  const n = Math.max(1, value || 1);
  const BTN =
    "flex size-[30px] cursor-pointer items-center justify-center rounded-[9px] border border-jdc-line bg-white text-[18px] leading-none text-jdc-navy disabled:cursor-default disabled:text-jdc-line-strong";
  return (
    <span className="inline-flex items-center rounded-xl bg-jdc-paper p-[5px]" role="group" aria-label={label}>
      <button type="button" className={BTN} aria-label="Fewer pieces" disabled={n <= 1} onClick={() => onChange(n - 1)}>
        &minus;
      </button>
      <span className="min-w-[68px] px-2 text-center text-[14px] font-bold text-jdc-navy" aria-live="polite">
        {n} {n === 1 ? "item" : "items"}
      </span>
      <button type="button" className={BTN} aria-label="More pieces" onClick={() => onChange(n + 1)}>
        +
      </button>
    </span>
  );
}

/**
 * @param {boolean} open
 * @param {{ id: number, name: string }} service
 * @param {object} [existing]   the service's cart row when it is already in the order
 * @param {number} [lat] / [lng] pickup address (zone prices)
 * @param {(price:number) => string} formatMoney
 * @param {() => void} onClose
 * @param {(row: object) => void} onSave   cart row for updatePreference
 * @param {() => void} [onRemove]          shown when the service is already in the order
 */
export default function RepairPicker({ open, service, existing, lat, lng, formatMoney, onClose, onSave, onRemove }) {
  const titleId = useId();
  const fileRef = useRef(null);
  const [catalog, setCatalog] = useState({ status: "loading", garments: [], error: "" });
  const [items, setItems] = useState([]);
  const [photosById, setPhotosById] = useState({}); // localId -> File[] (not uploaded yet)
  const [note, setNote] = useState("");
  const [garmentId, setGarmentId] = useState(null);
  const [optionIds, setOptionIds] = useState([]);
  const [instruction, setInstruction] = useState("");
  const [draftPhotos, setDraftPhotos] = useState([]); // [{ id, file, url }]
  const [quantity, setQuantity] = useState(1);
  const draftRef = useRef(draftPhotos);
  draftRef.current = draftPhotos;

  const serviceId = service?.id;
  const garment = catalog.garments.find((g) => g.repairGarmentId === garmentId) || null;

  const resetComposer = () => {
    setGarmentId(null);
    setOptionIds([]);
    setInstruction("");
    setDraftPhotos((prev) => {
      prev.forEach((p) => URL.revokeObjectURL(p.url));
      return [];
    });
    setQuantity(1);
  };

  const loadCatalog = () => {
    if (!serviceId) return;
    setCatalog((c) => ({ ...c, status: "loading", error: "" }));
    fetchRepairCatalog(serviceId, { lat, lng })
      .then((garments) => setCatalog({ status: "ready", garments, error: "" }))
      .catch((e) => setCatalog({ status: "error", garments: [], error: e?.message || "" }));
  };

  // each opening starts from the order (like the app: a fresh catalog, the saved garments)
  useEffect(() => {
    if (!open) return;
    const saved = Array.isArray(existing?.repairItems) ? existing.repairItems : [];
    setItems(saved);
    setPhotosById(Object.fromEntries(saved.map((it) => [it.localId, getRepairPhotos(it.localId)])));
    setNote(existing?.additionalInstructions || "");
    resetComposer();
    loadCatalog();
  }, [open, serviceId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => draftRef.current.forEach((p) => URL.revokeObjectURL(p.url)), []);

  const pickGarment = (g) => {
    setGarmentId(g.repairGarmentId);
    setOptionIds([]);
    setInstruction("");
    setDraftPhotos((prev) => {
      prev.forEach((p) => URL.revokeObjectURL(p.url));
      return [];
    });
    setQuantity(1);
  };

  const toggleOption = (id) =>
    setOptionIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const onFiles = (e) => {
    const files = Array.from(e.target.files || []).filter((f) => /^image\//.test(f.type) || !f.type);
    e.target.value = "";
    if (!files.length) return;
    const room = MAX_REPAIR_PHOTOS - draftPhotos.length;
    if (files.length > room) addToast({ title: `You can add up to ${MAX_REPAIR_PHOTOS} photos per garment`, color: "warning" });
    setDraftPhotos((prev) => [...prev, ...files.slice(0, Math.max(0, room)).map(toPreview)]);
  };

  const removeDraftPhoto = (id) =>
    setDraftPhotos((prev) => {
      const hit = prev.find((p) => p.id === id);
      if (hit) URL.revokeObjectURL(hit.url);
      return prev.filter((p) => p.id !== id);
    });

  const addGarment = () => {
    const problem = validateGarmentDraft(garment, optionIds);
    if (problem) {
      const [title, text] = problem.split(": ");
      addToast({ title, description: text, color: "warning" });
      return;
    }
    const item = makeRepairItem({ garment, optionIds, instruction, quantity });
    setItems((prev) => [...prev, item]);
    setPhotosById((prev) => ({ ...prev, [item.localId]: draftPhotos.map((p) => p.file) }));
    resetComposer();
  };

  const setItemQty = (localId, n) =>
    setItems((prev) => prev.map((it) => (it.localId === localId ? { ...it, quantity: Math.max(1, n) } : it)));

  const removeItem = (localId) => {
    setItems((prev) => prev.filter((it) => it.localId !== localId));
    setPhotosById((prev) => {
      const next = { ...prev };
      delete next[localId];
      return next;
    });
  };

  const save = () => {
    const problem = validateRepairItems(items);
    if (problem) {
      addToast({ title: problem, color: "warning" });
      return;
    }
    // a garment chosen but not added yet would be lost: ask to add it first
    if (garment && optionIds.length) {
      addToast({ title: "Add this garment first", description: "Tap “Add this garment”, or clear the selection.", color: "warning" });
      return;
    }
    items.forEach((it) => setRepairPhotos(it.localId, photosById[it.localId] || []));
    onSave(repairServiceCartRow({ serviceName: service?.name || "", items, note }));
  };

  const photoCount = (it) => (photosById[it.localId]?.length || 0) + (it.imageUrls?.length || 0);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      className="h-[min(760px,calc(100vh-48px))] max-[720px]:h-[92vh] max-[720px]:max-h-[92vh]"
    >
      <div className={ui.MODAL_HEAD}>
        <b id={titleId}>{service?.name || "Repairs"}</b>
        <button type="button" className={ui.MODAL_X} onClick={onClose}>
          Cancel
        </button>
      </div>
      <div className={cx(ui.MODAL_BODY, "min-h-0 flex-1 content-start gap-5 max-[720px]:px-4")} data-testid="repair-picker">
        {catalog.status === "loading" ? (
          <div className="grid gap-2" aria-busy="true" aria-label="Loading repair options">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded-[14px] bg-jdc-paper" />
            ))}
          </div>
        ) : catalog.status === "error" || catalog.garments.length === 0 ? (
          <div className="py-4 text-center">
            <p className="m-0 text-[14px] leading-[1.5] text-jdc-muted">
              {catalog.status === "error"
                ? "Could not load repair options. Check your connection and try again."
                : "No repair garments are available yet."}
            </p>
            <button type="button" className="mt-3 cursor-pointer border-0 bg-transparent text-[14.5px] font-bold text-jdc-blue" onClick={loadCatalog}>
              Retry
            </button>
          </div>
        ) : (
          <>
            <p className="m-0 text-[14px] leading-[1.5] text-jdc-muted">
              Choose garments to repair or alter. Add photos and notes so we get it right.
            </p>

            <section>
              <h3 className={LABEL}>Added garments</h3>
              {items.length === 0 ? (
                <p className="m-0 rounded-[14px] bg-jdc-paper p-3.5 text-[14px] text-jdc-muted">No garments added yet</p>
              ) : (
                <ul className="m-0 grid list-none gap-2 p-0">
                  {items.map((it) => {
                    const photos = photoCount(it);
                    return (
                      <li key={it.localId} className="flex items-start gap-2.5 rounded-[14px] border border-jdc-line bg-white py-3 pl-3.5 pr-3">
                        <div className="min-w-0 flex-1">
                          <b className="block text-[15px] text-jdc-navy">{it.garmentName}</b>
                          <span className="mt-0.5 block text-[12.5px] leading-[1.4] text-jdc-muted [word-break:break-word]">{optionSummary(it)}</span>
                          {it.instruction ? (
                            <span className="mt-0.5 block text-[12.5px] leading-[1.4] text-jdc-muted [word-break:break-word]">{it.instruction}</span>
                          ) : null}
                          {photos > 0 ? (
                            <span className="mt-0.5 block text-[12.5px] font-semibold text-jdc-blue">
                              {photos} photo{photos === 1 ? "" : "s"} attached
                            </span>
                          ) : null}
                          <div className="mt-2">
                            <PieceStepper value={pieceCount(it)} label={`Pieces of ${it.garmentName}`} onChange={(n) => setItemQty(it.localId, n)} />
                          </div>
                        </div>
                        <button
                          type="button"
                          className="flex size-9 flex-none cursor-pointer items-center justify-center rounded-[10px] border-0 bg-transparent text-jdc-muted hover:bg-jdc-paper hover:text-jdc-danger"
                          aria-label={`Remove ${it.garmentName}`}
                          onClick={() => removeItem(it.localId)}
                        >
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
                          </svg>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section>
              <h3 className={LABEL}>Select garment</h3>
              <div className="flex flex-wrap gap-2">
                {catalog.garments.map((g) => {
                  const on = g.repairGarmentId === garmentId;
                  return (
                    <button
                      key={g.repairGarmentId}
                      type="button"
                      aria-pressed={on}
                      className={cx(CHIP, on ? CHIP_ON : "border-jdc-line bg-white font-medium text-jdc-navy hover:border-[#C5CEDD]")}
                      onClick={() => pickGarment(g)}
                    >
                      {g.name}
                    </button>
                  );
                })}
              </div>
            </section>

            {garment ? (
              <>
                <section>
                  <h3 className={LABEL}>Repair / alteration options</h3>
                  <div className="flex flex-wrap gap-2">
                    {garment.options.map((o) => {
                      const on = optionIds.includes(o.id);
                      const price = o.price > 0 ? formatMoney?.(o.price) : null;
                      return (
                        <button
                          key={o.id}
                          type="button"
                          aria-pressed={on}
                          className={cx(CHIP, on ? CHIP_ON : "border-jdc-paper bg-jdc-paper font-medium text-jdc-navy hover:border-jdc-line")}
                          onClick={() => toggleOption(o.id)}
                        >
                          {price ? `${o.name} (${price})` : o.name}
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section>
                  <h3 className={LABEL}>
                    <label htmlFor={`${titleId}-ins`}>Instructions (optional)</label>
                  </h3>
                  <textarea
                    id={`${titleId}-ins`}
                    className={ui.TA}
                    rows={3}
                    placeholder="e.g. Shorten hem by 2 inches, replace missing button"
                    value={instruction}
                    onChange={(e) => setInstruction(e.target.value)}
                  />
                </section>

                <section>
                  <h3 className={LABEL}>Photos (optional)</h3>
                  <div className="flex flex-wrap gap-2">
                    {draftPhotos.map((p) => (
                      <div key={p.id} className={TILE}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.url} alt="Repair photo" className="size-full object-cover" />
                        <button
                          type="button"
                          className="absolute right-1 top-1 flex size-[22px] cursor-pointer items-center justify-center rounded-full border-0 bg-jdc-navy text-white"
                          aria-label="Remove photo"
                          onClick={() => removeDraftPhoto(p.id)}
                        >
                          <ProtoIcon name="close" size={12} />
                        </button>
                      </div>
                    ))}
                    {draftPhotos.length < MAX_REPAIR_PHOTOS ? (
                      <button
                        type="button"
                        className={cx(TILE, "flex cursor-pointer items-center justify-center border-jdc-line-strong bg-jdc-paper text-jdc-muted hover:text-jdc-navy")}
                        aria-label="Add photo"
                        onClick={() => fileRef.current?.click()}
                      >
                        <ProtoIcon name="camera" size={26} />
                      </button>
                    ) : null}
                    <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={onFiles} />
                  </div>
                </section>

                <section>
                  <h3 className={LABEL}>How many pieces?</h3>
                  <PieceStepper value={quantity} onChange={setQuantity} />
                </section>

                <button
                  type="button"
                  className="h-12 w-full cursor-pointer rounded-jdc-pill border-[1.5px] border-jdc-blue bg-white text-[14.5px] font-bold text-jdc-blue hover:bg-jdc-blue-tint"
                  onClick={addGarment}
                >
                  Add this garment
                </button>
              </>
            ) : null}

            <section>
              <h3 className={LABEL}>
                <label htmlFor={`${titleId}-note`}>Service note (optional)</label>
              </h3>
              <textarea
                id={`${titleId}-note`}
                className={ui.TA}
                rows={2}
                placeholder="Anything else we should know?"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </section>
          </>
        )}
      </div>
      <div className={cx(ui.MODAL_FOOT, onRemove && "flex items-center gap-3", "max-[720px]:px-4")}>
        {onRemove ? (
          <button
            type="button"
            className={ui.MODAL_RM}
            onClick={() => {
              (existing?.repairItems || []).forEach((it) => setRepairPhotos(it.localId, []));
              onRemove();
            }}
          >
            Remove service
          </button>
        ) : null}
        <button type="button" className={cx(ui.BTN, ui.BTN_BLOCK, onRemove && "flex-1")} onClick={save} disabled={catalog.status === "loading"}>
          Save repair details
        </button>
      </div>
    </Dialog>
  );
}
