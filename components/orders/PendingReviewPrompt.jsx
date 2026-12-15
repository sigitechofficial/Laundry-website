"use client";

import { useEffect, useId, useState } from "react";
import Dialog from "../ds/Dialog";
import { cx } from "../ds/cx";
import * as ui from "../booking/ui";
import { orderExtrasApi } from "../../utilities/orderExtrasApi";

/*
 * "How was your order?": asks for a rating when a finished order has none (the app's
 * PendingReviewPromptDialog). Asked once per visit; "Rate now" opens that order.
 */

const ASKED_KEY = "jdc_review_asked";

const asked = () => {
  try {
    return sessionStorage.getItem(ASKED_KEY) === "1";
  } catch {
    return true; // cannot remember the answer: do not ask again and again
  }
};

export default function PendingReviewPrompt({ onRate }) {
  const [pending, setPending] = useState(null);
  const titleId = useId();

  useEffect(() => {
    if (asked()) return undefined;
    let live = true;
    orderExtrasApi
      .pendingReviews()
      .then((data) => {
        if (!live || !data?.hasPending || !data.latest?.bookingId) return;
        sessionStorage.setItem(ASKED_KEY, "1");
        setPending(data);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const order = pending?.latest;
  const label = order?.orderTrackId || (order ? `#${order.bookingId}` : "");
  const count = Number(pending?.count) || 1;
  const close = () => setPending(null);

  return (
    <Dialog open={Boolean(pending)} onClose={close} labelledBy={titleId} width="sm">
      <div className="grid gap-4 px-6 py-6 text-center">
        <b id={titleId} className="font-display text-[20px] text-jdc-navy">How was your order?</b>
        <p className="m-0 text-[15px] leading-[1.5] text-jdc-muted">
          {count > 1
            ? `${count} finished orders are waiting for your rating. Tell us how we did on order ${label}.`
            : `Order ${label} is complete. Tell us how we did.`}
        </p>
        <button
          type="button"
          className={cx(ui.BTN, ui.BTN_BLOCK, "h-12 rounded-xl text-[15px]")}
          onClick={() => {
            close();
            onRate(order.bookingId);
          }}
        >
          Rate now
        </button>
        <button type="button" className={ui.MODAL_X} onClick={close}>Not now</button>
      </div>
    </Dialog>
  );
}
