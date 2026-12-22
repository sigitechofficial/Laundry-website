// Clicking a push opens the page it is about.
//
// Registered BEFORE the Firebase SDK loads: the SDK's own click listener stops
// every listener after it and opens nothing when the push has no link.
//
// This worker's scope is not the site's, so it cannot navigate an open tab itself.
// It asks the tab to open the page (PUSH_OPEN_PATH, see useAccountSession.js) and
// brings it forward once the tab answers; with no tab, or no answer, it opens a new
// one. Asking comes first because the browser allows only one of focus/openWindow
// for each click.
function registerPushClick(sw, pathOf) {
  function ask(client, path) {
    return new Promise(function (resolve) {
      var channel = new MessageChannel();
      var timer = setTimeout(function () { resolve(false); }, 1000);
      channel.port1.onmessage = function () {
        clearTimeout(timer);
        resolve(true);
      };
      client.postMessage({ type: "PUSH_OPEN_PATH", path: path }, [channel.port2]);
    });
  }
  sw.addEventListener("notificationclick", function (event) {
    event.stopImmediatePropagation();
    event.notification.close();
    var raw = event.notification.data || {};
    var path = pathOf((raw.FCM_MSG && raw.FCM_MSG.data) || raw);
    event.waitUntil(
      sw.clients
        .matchAll({ type: "window", includeUncontrolled: true })
        .then(function (tabs) {
          if (!tabs.length) return sw.clients.openWindow(path);
          return ask(tabs[0], path).then(function (opened) {
            return opened ? tabs[0].focus() : sw.clients.openWindow(path);
          });
        })
    );
  });
}

// Same function as utilities/pushPath.js.
function pushPath(data) {
  var d = data || {};
  var type = String(d.type || "");
  function idOf(value) {
    var id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
  }
  var ticketId = idOf(d.ticketId);
  var bookingId = idOf(d.bookingId) || idOf(d.orderId);

  if (type === "support_ticket") {
    return ticketId ? "/support/tickets/" + ticketId : "/support/tickets";
  }
  if (type === "ORDER_ON_HOLD") return "/profile?tab=on-hold-bookings";
  if (type === "recurring_paused_unpaid_fees") return "/profile?tab=recurring-service";
  if (["cashback_credited", "discount_credited", "credit_returned"].includes(type)) {
    return "/profile?tab=credit";
  }
  if (type === "referral_reward") return "/profile?tab=invite-friend";
  if (bookingId) return "/profile?tab=order-history&bookingId=" + bookingId;
  return "/";
}

registerPushClick(self, pushPath);

// This is required for Firebase Messaging to work in the background
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");

// Initialize Firebase inside the Service Worker
firebase.initializeApp({
  apiKey: "AIzaSyApYXQsPo4aMFo3tEsOg1enAo707Bxq5pQ",
  authDomain: "justdrycleansltd.firebaseapp.com",
  projectId: "justdrycleansltd",
  storageBucket: "justdrycleansltd.firebasestorage.app",
  messagingSenderId: "475975874912",
  appId: "1:475975874912:web:de3b0055f6467d0762c605",
  measurementId: "G-1RC12F3PH2",
});

// Get messaging instance
const messaging = firebase.messaging();

// Optional: Handle background messages
messaging.onBackgroundMessage(function (payload) {
  // The SDK already shows a push that carries a notification; showing it here too
  // made every push appear twice.
  if (payload.notification) return;

  const notificationTitle = payload.data?.title || "Just Dry Cleans";
  const notificationOptions = {
    body: payload.data?.body || "",
    data: payload.data,
    icon: "/icon.png", // Optional
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});
