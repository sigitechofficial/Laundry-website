/**
 * What changing the time costs, from the order's `rescheduleSummary`. While a driver is out to
 * collect, moving the collection has its own fee (`moveCollection`); moving only the delivery
 * costs `feePreview`. Older servers send neither `moveCollection` nor `driverOut`.
 */
const charge = (preview) => (preview ? Number(preview.rescheduleCharge) || 0 : null);
const minute = (time) => String(time || "").slice(0, 5);

export function rescheduleFeeData(summary) {
  return {
    fee: charge(summary?.feePreview),
    moveCollectionFee: charge(summary?.moveCollection?.feePreview),
    driverOut: summary?.driverOut || null,
  };
}

/** The collection can't move: the laundry is collected and no driver is on the way to collect. */
export function onlyDeliveryCanMove(summary) {
  return summary?.deliveryOnly === true && !summary?.moveCollection;
}

/** `from` in 24-hour time. True when the customer picked another collection slot than the booked one. */
export function collectionMoved(booked, { date, from }) {
  return !booked || booked.date !== date || minute(booked.from) !== minute(from);
}

/** The fee for the chosen change: a number, or null when the server did not say. */
export function chosenRescheduleFee(data, moved) {
  const own = data?.moveCollectionFee;
  return own !== null && own !== undefined && moved ? own : data?.fee ?? null;
}

/** What the driver is doing, for the page's intro line; null when nobody is out. */
export function driverOutText(driverOut) {
  if (!driverOut) return null;
  const where = driverOut.atDoor ? "at your door" : "already on the way";
  return driverOut.leg === "pickup"
    ? `Our driver is ${where}. A new collection time sends them back, so it has a fee. A new delivery time is free.`
    : `Our driver is ${where} with your laundry. A new delivery time sends them back, so it has a fee.`;
}
