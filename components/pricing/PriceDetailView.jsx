"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import Button from "../ds/Button";
import Icon from "../ds/Icon";
import ProtoIcon, { serviceIconName } from "../proto/ProtoIcon";
import PageShell from "../ds/PageShell";
import { Container } from "../ds/Layout";
import { cx } from "../ds/cx";
import { formatPrice } from "../../utilities/formatPrice";
import { filterCategories } from "./pricingModel";
import { usePricingData } from "./usePricingData";
import EstimateAddOns from "./EstimateAddOns";
import { addOnsForItem, addPiece, itemQty, itemTotal, lineTotal, saveLines, setLineQty } from "../../utilities/estimateAddons";
import { IC, PricingFaq, SHIMMER, StatusCard, serviceHref } from "./PricingListView";

/** + / - buttons of the item stepper (formerly .add and .stepper button). */
const STEP_BTN =
  "w-[38px] h-[38px] flex-none inline-flex items-center justify-center border-[1.5px] border-jdc-line rounded-[12px] bg-jdc-white text-jdc-navy text-[20px] font-semibold leading-none cursor-pointer [transition:border-color_0.15s,background_0.15s] hover:border-jdc-blue hover:bg-jdc-blue-tint";

/** Items of the estimate with their lines, keyed `${serviceId}:${itemId}`. Kept across service tabs. */
function useEstimate() {
  const [items, setItems] = useState({});

  /** `next` gets the item's lines and returns the new ones; none left: the item goes. */
  const setLines = (service, category, item, next) =>
    setItems((prev) => {
      const key = `${service.id}:${item.id}`;
      const lines = next(prev[key]?.lines ?? []);
      const { [key]: _gone, ...rest } = prev;
      if (!lines.length) return rest;
      const entry = {
        key,
        lines,
        name: item.name,
        price: item.price ?? 0,
        serviceName: service.name,
        categoryName: category.name,
        serviceId: service.id,
        itemId: item.id,
      };
      return { ...prev, [key]: entry };
    });

  const removeLine = (key, lineId) =>
    setItems((prev) => {
      const lines = setLineQty(prev[key]?.lines ?? [], lineId, 0);
      const { [key]: item, ...rest } = prev;
      return item && lines.length ? { ...prev, [key]: { ...item, lines } } : rest;
    });

  const list = Object.values(items);
  const count = list.reduce((n, i) => n + itemQty(i.lines), 0);
  const total = list.reduce((n, i) => n + itemTotal(i), 0);
  return { items, list, count, total, setLines, removeLine, clear: () => setItems({}) };
}

export default function PriceDetailView() {
  const params = useSearchParams();
  const { services, currency, addOns, isLoading, isError, refetch } = usePricingData();
  const estimate = useEstimate();
  const [editing, setEditing] = useState(null); // { service, category, item, name, lines, lineId } whose add-ons are open
  const [query, setQuery] = useState("");
  const searchId = useId();
  const tabsRef = useRef(null);

  const requestedId = params.get("id");
  const service = useMemo(
    () => services.find((s) => String(s.id) === String(requestedId)) ?? services[0],
    [services, requestedId]
  );

  // Reset the search when switching service.
  useEffect(() => setQuery(""), [service?.id]);

  // Keep the active tab visible in the scrollable tab row.
  useEffect(() => {
    tabsRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({
      block: "nearest",
      inline: "center",
    });
  }, [service?.id]);

  const categories = useMemo(
    () => (service ? filterCategories(service.categories, query) : []),
    [service, query]
  );
  const price = (v) => formatPrice(v, currency);
  const offeredOn = (serviceId, itemId) => {
    const owner = services.find((s) => s.id === serviceId);
    return addOnsForItem(addOns, itemId, owner ? owner.categories.flatMap((c) => c.items.map((i) => i.id)) : []);
  };

  return (
    <PageShell header="solid">
      <section className="pt-6 px-0 pb-14 max-[1080px]:pb-24 max-[720px]:pt-4">
        <Container>
          <Link href="/pricing" className="inline-flex items-center gap-2 py-[6px] px-0 font-semibold text-[15px] text-jdc-navy no-underline hover:text-jdc-blue">
            <Icon name="caretRight" size={14} className="[transform:rotate(180deg)]" />
            Service list
          </Link>

          {isLoading ? (
            <div className={`h-[420px] mt-5 rounded-jdc-lg ${SHIMMER}`} aria-busy="true" aria-label="Loading prices" />
          ) : isError ? (
            <StatusCard
              title="We couldn't load these prices"
              body="Please check your connection and try again."
              action={<Button onClick={refetch}>Try again</Button>}
            />
          ) : !service ? (
            <StatusCard
              title="Service not found"
              body="Choose a service from the list."
              action={<Button href="/pricing">See all prices</Button>}
            />
          ) : (
            <>
              <nav className="flex gap-[10px] overflow-x-auto m-[14px_0_22px] pt-[2px] px-0 pb-[6px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden max-[720px]:m-[10px_calc(var(--jdc-gutter)*-1)_16px] max-[720px]:pl-jdc-gutter max-[720px]:pr-jdc-gutter" aria-label="Services" ref={tabsRef}>
                {services.map((s) => (
                  <Link
                    key={s.id}
                    href={serviceHref(s.id)}
                    replace
                    scroll={false}
                    className={cx(
                      "flex-none inline-flex items-center h-[42px] py-0 px-[18px] rounded-jdc-pill bg-[#f1f3f7] text-jdc-muted font-bold text-[14px] whitespace-nowrap no-underline [transition:background_0.15s,color_0.15s] hover:text-jdc-navy max-[720px]:h-[38px] max-[720px]:px-[14px] max-[720px]:text-[13px]",
                      s.id === service.id && "bg-jdc-blue text-jdc-white hover:text-jdc-white"
                    )}
                    aria-current={s.id === service.id ? "page" : undefined}
                  >
                    {s.name}
                  </Link>
                ))}
              </nav>

              <div className="grid grid-cols-[minmax(0,1fr)_380px] gap-6 [align-items:start] max-[1080px]:grid-cols-[minmax(0,1fr)]">
                <div>
                  <h1 className="m-[0_0_16px] font-display font-bold [font-size:clamp(24px,2.4vw,32px)] tracking-[-0.02em] text-jdc-navy">{service.name} prices</h1>

                  {service.itemCount > 8 ? (
                    <div className="sticky top-jdc-header z-[5] m-[0_0_8px] py-[10px] px-0 bg-jdc-paper">
                      <label htmlFor={searchId} className="sr-only">
                        Search {service.name} items
                      </label>
                      <div className="flex items-center gap-[10px] h-12 py-0 px-4 border-[1.5px] border-jdc-line rounded-[14px] bg-jdc-white text-jdc-muted [transition:border-color_0.2s,box-shadow_0.2s] focus-within:border-jdc-blue focus-within:[box-shadow:0_0_0_4px_rgba(2,120,254,0.14)]">
                        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                          <circle cx="11" cy="11" r="7" />
                          <path d="m20 20-3.5-3.5" />
                        </svg>
                        <input
                          id={searchId}
                          type="search"
                          placeholder={`Search ${service.itemCount} items`}
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                          autoComplete="off"
                          className="flex-1 min-w-0 [border:0] [outline:none] bg-transparent text-[15px] text-jdc-text"
                        />
                      </div>
                      {!query && service.categories.length > 1 ? (
                        <nav className="flex gap-2 overflow-x-auto mt-[10px] pb-[2px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Jump to a category">
                          {service.categories.map((c) => (
                            <a
                              key={c.id}
                              href={`#cat-${c.id}`}
                              className="flex-none py-[6px] px-3 border border-jdc-line rounded-jdc-pill bg-jdc-white text-[13px] font-semibold text-jdc-navy no-underline whitespace-nowrap hover:border-jdc-line-strong"
                            >
                              {c.name}
                            </a>
                          ))}
                        </nav>
                      ) : null}
                    </div>
                  ) : null}

                  {categories.length === 0 ? (
                    <p className="m-[8px_0_0] p-[18px] rounded-[14px] bg-jdc-mist text-[14.5px] text-jdc-muted" role="status">
                      {query
                        ? `No items match "${query}". Try another word, or contact us for a price.`
                        : "Prices for this service are available on request."}
                    </p>
                  ) : (
                    categories.map((cat) => (
                      <section key={cat.id} id={`cat-${cat.id}`} className="scroll-mt-[calc(var(--jdc-header-h)+120px)] mt-[18px]" aria-labelledby={`cat-h-${cat.id}`}>
                        <h2 id={`cat-h-${cat.id}`} className="flex items-center gap-2 m-[0_0_10px] font-display font-semibold text-[18px] text-jdc-navy">
                          {cat.name}
                          <span className="min-w-[24px] h-[22px] py-0 px-[7px] rounded-jdc-pill bg-jdc-mist font-body text-[12px] leading-[22px] text-center text-jdc-muted">{cat.items.length}</span>
                        </h2>
                        {cat.items.length === 0 ? (
                          <p className="m-[8px_0_0] p-[18px] rounded-[14px] bg-jdc-mist text-[14.5px] text-jdc-muted">{cat.description || "Price on request."}</p>
                        ) : (
                          <ul className="list-none m-0 p-0 grid gap-2">
                            {cat.items.map((item) => (
                              <ItemCards
                                key={item.id}
                                item={item}
                                lines={estimate.items[`${service.id}:${item.id}`]?.lines ?? []}
                                price={price}
                                hasAddOns={item.price !== null && offeredOn(service.id, item.id).length > 0}
                                onLines={(next) => estimate.setLines(service, cat, item, next)}
                                onAddOns={(lines, lineId) => setEditing({ service, category: cat, item, name: item.name, lines, lineId })}
                              />
                            ))}
                          </ul>
                        )}
                      </section>
                    ))
                  )}
                </div>

                <aside className="sticky top-[calc(var(--jdc-header-h)+16px)] max-[1080px]:static max-[1080px]:order-[-1]" aria-label="Service summary">
                  <div className="p-5 border border-jdc-line rounded-[18px] bg-jdc-white max-[720px]:p-[14px]">
                    <div className="flex items-center gap-3">
                      <span className={IC}>
                        <ProtoIcon name={serviceIconName(service.name)} size={24} />
                      </span>
                      <div>
                        <h2 className="m-0 font-display font-bold text-[20px] text-jdc-navy max-[720px]:text-[18px]">{service.name}</h2>
                        {service.turnaround ? (
                          <small className="inline-flex items-center gap-[5px] mt-[3px] text-[13px] text-jdc-muted">
                            <ProtoIcon name="clock" size={13} /> {service.turnaround}
                          </small>
                        ) : null}
                      </div>
                    </div>
                    {service.description ? <p className="m-[12px_0_0] text-[14.5px] leading-[1.5] text-jdc-muted">{service.description}</p> : null}

                    <div className="mt-4 pt-4 border-t border-t-jdc-line max-[1080px]:hidden" aria-live="polite">
                      <h3 className="m-[0_0_8px] text-[14px] font-bold text-jdc-navy">Your estimate</h3>
                      {estimate.count === 0 ? (
                        <p className="m-0 text-[14px] text-jdc-muted">Add items with + to see an estimate.</p>
                      ) : (
                        <>
                          <ul className="list-none m-0 p-0 grid gap-[10px] max-h-[260px] overflow-y-auto">
                            {estimate.list.flatMap((i) => i.lines.filter((l) => l.qty > 0).map((l) => (
                              <li key={l.id} className="flex items-start gap-[10px] text-[14px] text-jdc-text">
                                <span className="flex-1 min-w-0">
                                  {l.qty} × {i.name}
                                  <small className="block text-[12px] text-jdc-muted">{i.serviceName}</small>
                                  {l.addOns.map((a) => (
                                    <small key={a.id} className="block text-[12px] text-jdc-muted">+ {a.qty} × {a.name}</small>
                                  ))}
                                </span>
                                <b className="flex-none text-jdc-navy">{price(lineTotal(l, i.price))}</b>
                                <button
                                  type="button"
                                  className="flex-none w-6 h-6 inline-flex items-center justify-center [border:0] rounded-[50%] bg-jdc-mist text-jdc-muted cursor-pointer hover:bg-jdc-danger-tint hover:text-jdc-danger"
                                  onClick={() => estimate.removeLine(i.key, l.id)} aria-label={`Remove ${i.name}`}>
                                  <Icon name="close" size={12} />
                                </button>
                              </li>
                            )))}
                          </ul>
                          <div className="flex justify-between items-baseline mt-3 pt-3 border-t [border-top-style:dashed] border-t-jdc-line font-bold text-jdc-navy">
                            <span>Estimated total</span>
                            <b className="text-[20px] text-jdc-blue">{price(estimate.total)}</b>
                          </div>
                          <button type="button" className="mt-[6px] p-0 [border:0] text-[13px] text-jdc-muted underline cursor-pointer" onClick={estimate.clear}>
                            Clear estimate
                          </button>
                        </>
                      )}
                    </div>

                    <p className="m-[14px_0_0] text-[12.5px] text-center text-jdc-muted max-[1080px]:hidden">Estimate only. Your total is confirmed before you pay.</p>
                  </div>
                </aside>
              </div>

              {estimate.count > 0 ? (
                <div className="hidden max-[1080px]:fixed max-[1080px]:left-0 max-[1080px]:right-0 max-[1080px]:bottom-0 max-[1080px]:z-40 max-[1080px]:flex max-[1080px]:items-center max-[1080px]:justify-between max-[1080px]:gap-3 max-[1080px]:pt-3 max-[1080px]:px-jdc-gutter max-[1080px]:pb-[calc(12px+env(safe-area-inset-bottom))] max-[1080px]:bg-jdc-white max-[1080px]:border-t max-[1080px]:border-t-jdc-line max-[1080px]:text-[13px] max-[1080px]:text-jdc-muted">
                  <span>
                    <strong className="max-[1080px]:block max-[1080px]:text-[17px] max-[1080px]:text-jdc-navy">{price(estimate.total)}</strong>
                    {estimate.count} item{estimate.count === 1 ? "" : "s"} estimated
                  </span>
                </div>
              ) : null}
            </>
          )}
        </Container>
      </section>

      <PricingFaq />
      <EstimateAddOns
        edit={editing}
        addOns={editing ? offeredOn(editing.service.id, editing.item.id) : []}
        price={price}
        onSave={(draft) => {
          estimate.setLines(editing.service, editing.category, editing.item, () => saveLines(draft));
          setEditing(null);
        }}
        onClose={() => setEditing(null)}
      />
    </PageShell>
  );
}

/**
 * One card per item; once add-ons split it into lines, one card per line: first the one
 * without add-ons, for further pieces, then those with, as in the customer app.
 */
function ItemCards({ item, lines, price, hasAddOns, onLines, onAddOns }) {
  if (lines.length < 2) {
    const line = lines[0];
    return (
      <ItemCard
        item={item}
        line={line}
        price={price}
        onAdd={() => onLines(addPiece)}
        onRemove={() => onLines((all) => setLineQty(all, line.id, line.qty - 1))}
        onAddOns={hasAddOns ? () => onAddOns(lines) : null}
      />
    );
  }
  const plain = lines.findLast((l) => !l.addOns.length);
  return [plain, ...lines.filter((l) => l !== plain)].filter(Boolean).map((line) => (
    <ItemCard
      key={line.id}
      item={item}
      line={line}
      lineNo={line.addOns.length ? lines.indexOf(line) + 1 : null}
      price={price}
      onAdd={() => onLines((all) => setLineQty(all, line.id, line.qty + 1))}
      onRemove={() => onLines((all) => setLineQty(all, line.id, line.qty - 1))}
      onAddOns={hasAddOns ? () => onAddOns(lines, line.id) : null}
    />
  ));
}

function ItemCard({ item, line, lineNo, price, onAdd, onRemove, onAddOns }) {
  const qty = line?.qty ?? 0;
  const addOns = line?.addOns ?? [];
  return (
    <li
      className={cx(
        "flex flex-wrap items-center gap-x-4 gap-y-2 min-h-[60px] pt-[10px] pr-3 pb-[10px] pl-[18px] border border-jdc-line rounded-[14px] bg-jdc-white [transition:border-color_0.15s] max-[720px]:p-[10px_10px_10px_14px] max-[720px]:gap-x-[10px]",
        qty > 0 && "border-jdc-blue",
        lineNo && "border-l-[5px] pl-[14px] max-[720px]:pl-[10px]"
      )}
    >
      <span className="flex-1 min-w-0 text-[15.5px] font-semibold text-jdc-navy max-[720px]:text-[14.5px]">
        {item.name}{" "}
        {lineNo ? <span className="inline-block rounded-[7px] bg-jdc-blue-tint px-[7px] text-[12px] font-bold leading-[20px] text-jdc-blue">Line {lineNo}</span> : null}
        {qty > 0 ? <small className="block text-[13px] font-medium text-jdc-muted">{price(item.price)} × {qty}</small> : null}
      </span>
      <b className="flex-none text-[15px] text-jdc-navy whitespace-nowrap">
        {item.price === null ? (item.priceNote ?? "On request") : price(qty > 0 ? lineTotal(line, item.price) : item.price)}
      </b>
      {item.price !== null ? <Stepper qty={qty} label={item.name} onAdd={onAdd} onRemove={onRemove} /> : null}
      {onAddOns && (qty > 0 || lineNo) ? (
        <span className="flex basis-full flex-wrap items-center gap-[6px]">
          {addOns.map((a) => (
            <span key={a.id} className="rounded-jdc-pill bg-jdc-blue-tint px-[10px] py-[4px] text-[13px] font-semibold leading-[1.4] text-jdc-blue">
              {a.name} × {a.qty}
            </span>
          ))}
          <button
            type="button"
            className="cursor-pointer rounded-jdc-pill border border-jdc-line bg-jdc-white px-[12px] py-[4px] text-[13px] font-semibold leading-[1.4] text-jdc-navy hover:border-jdc-blue hover:text-jdc-blue"
            onClick={onAddOns}
            aria-label={`${addOns.length ? "Edit" : "Add"} add-ons, ${item.name}${lineNo ? `, line ${lineNo}` : ""}`}
          >
            {addOns.length ? `Edit add-ons (${addOns.length})` : "+ Add-ons"}
          </button>
        </span>
      ) : null}
    </li>
  );
}

function Stepper({ qty, label, onAdd, onRemove }) {
  if (qty === 0) {
    return (
      <button type="button" className={STEP_BTN} onClick={onAdd} aria-label={`Add ${label} to estimate`}>
        <span aria-hidden="true">+</span>
      </button>
    );
  }
  return (
    <span className="flex-none inline-flex items-center gap-[6px]" role="group" aria-label={`${label} quantity`}>
      <button type="button" className={STEP_BTN} onClick={onRemove} aria-label={`Remove one ${label}`}>
        <span aria-hidden="true">−</span>
      </button>
      <output aria-live="polite" className="min-w-[20px] text-center font-bold text-jdc-navy">{qty}</output>
      <button type="button" className={STEP_BTN} onClick={onAdd} aria-label={`Add one ${label}`}>
        <span aria-hidden="true">+</span>
      </button>
    </span>
  );
}
