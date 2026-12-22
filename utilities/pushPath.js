/**
 * The page a push notification is about ("/" when it is about nothing in
 * particular). public/firebase-messaging-sw.js holds the same function (a plain
 * worker file cannot import this one); pushPath.test.mjs checks they agree.
 */
export function pushPath(data) {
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
