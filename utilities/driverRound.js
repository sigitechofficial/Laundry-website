/**
 * What a customer is told while the driver has other stops first. The server decides
 * (backend utils/driverRound.js) and sends: { state, stopsBefore, window, late }.
 * state: live | next | waiting | arrived | scheduled.
 */

/** Not this customer's turn: where the driver is, is not shown. */
export function hidesDriver(queue) {
  return queue?.state === "waiting" || queue?.state === "next";
}

export function stopsBeforeText(count) {
  return `${count} ${count === 1 ? "stop" : "stops"} before you`;
}

/** { title, time, note } for the order card, or null when the live map speaks for itself. */
export function roundText(queue) {
  const time = queue?.window ? `Expected ${queue.window}` : "";
  switch (queue?.state) {
    case "waiting":
      return {
        title: stopsBeforeText(Number(queue.stopsBefore) || 1),
        time,
        note: queue.late
          ? "Your driver is running a little late. You will see them on the map when it is your turn."
          : "You will see your driver on the map when it is your turn.",
      };
    case "next":
      return {
        title: "You're next",
        time,
        note: "You will see your driver on the map as soon as they set off to you.",
      };
    case "scheduled":
      return {
        title: "Your driver has not set off yet",
        time: "",
        note: "We will tell you when they are on the way.",
      };
    default:
      return null;
  }
}
