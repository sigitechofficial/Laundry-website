import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pushPath } from "./pushPath.js";

const CASES = [
  [{ bookingId: "2251" }, "/profile?tab=order-history&bookingId=2251"], // most order pushes carry no type
  [{ type: "OUT_FOR_DELIVERY", bookingId: "2251" }, "/profile?tab=order-history&bookingId=2251"],
  [{ type: "ORDER_UPDATE", orderId: "9" }, "/profile?tab=order-history&bookingId=9"],
  [{ type: "support_ticket", ticketId: "14", bookingId: "3" }, "/support/tickets/14"],
  [{ type: "support_ticket" }, "/support/tickets"],
  [{ type: "cashback_credited", bookingId: "3" }, "/profile?tab=credit"],
  [{ type: "ORDER_ON_HOLD", bookingId: "3" }, "/profile?tab=on-hold-bookings"],
  [{ type: "recurring_paused_unpaid_fees", planId: "3" }, "/profile?tab=recurring-service"],
  [{ type: "referral_reward", bookingId: "3" }, "/profile?tab=invite-friend"],
  [{ type: "admin_broadcast" }, "/"],
  [{ bookingId: "3&x=1" }, "/"],
  [undefined, "/"],
];

// The worker file as the browser runs it, with the Firebase SDK stubbed.
function loadWorker(clients) {
  const events = {};
  const order = [];
  const shown = [];
  let background;
  const self = {
    addEventListener: (name, fn) => { order.push(name); events[name] = fn; },
    registration: { showNotification: (title) => shown.push(title) },
    clients,
  };
  const firebase = {
    initializeApp() {},
    messaging: () => ({ onBackgroundMessage: (fn) => (background = fn) }),
  };
  new Function("self", "firebase", "importScripts",
    readFileSync(new URL("../public/firebase-messaging-sw.js", import.meta.url), "utf8")
  )(self, firebase, () => order.push("sdk"));
  return { events, order, shown, background };
}

async function click(data, tabs = []) {
  const log = [];
  const w = loadWorker({
    matchAll: async () => tabs.map((answers) => ({
      postMessage: (m, [port]) => {
        log.push(`ask ${m.path}`);
        if (answers) port.postMessage("ok");
        port.close();
      },
      focus: async () => log.push("focus"),
    })),
    openWindow: async (p) => log.push(`open ${p}`),
  });
  let done;
  w.events.notificationclick({
    stopImmediatePropagation() {}, notification: { data, close() {} }, waitUntil: (p) => (done = p),
  });
  await done;
  return log;
}

test("each push has its page, the same one in the worker", async () => {
  for (const [data, path] of CASES) {
    assert.equal(pushPath(data), path);
    assert.deepEqual(await click({ FCM_MSG: { data } }), [`open ${path}`]);
  }
});

test("an open tab opens the page itself; one that does not answer gets a new tab", async () => {
  const path = "/profile?tab=order-history&bookingId=5";
  assert.deepEqual(await click({ bookingId: "5" }, [true]), [`ask ${path}`, "focus"]);
  assert.deepEqual(await click({ bookingId: "5" }, [false]), [`ask ${path}`, `open ${path}`]);
});

test("our click listener comes before the SDK's, and a push is not shown twice", () => {
  const w = loadWorker({});
  assert.deepEqual(w.order.slice(0, 2), ["notificationclick", "sdk"]);
  w.background({ notification: { title: "Delivered" }, data: {} });
  assert.deepEqual(w.shown, []);
  w.background({ data: { title: "Data only" } });
  assert.deepEqual(w.shown, ["Data only"]);
});
