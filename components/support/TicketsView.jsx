"use client";

import { useCallback, useEffect, useState } from "react";
import Button from "../ds/Button";
import EmptyState from "../ds/EmptyState";
import Icon from "../ds/Icon";
import { cx } from "../ds/cx";
import { ROUTES } from "../ds/siteConfig";
import { useAccountSession } from "../../utilities/useAccountSession";
import { buildTicketForm, customerSupport } from "../../utilities/supportApi";
import SupportFrame from "./SupportFrame";
import TicketThread from "./TicketThread";
import TicketRows from "./TicketRows";
import { Loading, Notice } from "./ui";

const FILTERS = [
  { value: "open", label: "Open" },
  { value: "closed", label: "Closed" },
  { value: "all", label: "All" },
];
const PAGE_SIZE = 20;

function SignedOut() {
  return (
    <EmptyState
      icon="person"
      title="Sign in to see your tickets"
      text="Your tickets are linked to your account. You can also report a problem with an order without signing in."
      actions={[
        { label: "Sign in", href: ROUTES.signIn },
        { label: "Report a problem", href: "/support" },
      ]}
    />
  );
}

/** /support/tickets: the signed-in customer's tickets. */
export function TicketsView() {
  const session = useAccountSession();
  const [status, setStatus] = useState("open");
  const [tickets, setTickets] = useState(null);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [error, setError] = useState(null);
  const [more, setMore] = useState(false);

  const load = useCallback(async (st, pg) => {
    const d = await customerSupport.list({ status: st, page: pg, limit: PAGE_SIZE });
    setPages(d?.pagination?.totalPages || 1);
    setPage(pg);
    return d?.tickets || [];
  }, []);

  useEffect(() => {
    if (!session.isLoggedIn) return undefined;
    let live = true;
    setTickets(null);
    setError(null);
    load(status, 1)
      .then((t) => live && setTickets(t))
      .catch((e) => live && setError(e));
    return () => {
      live = false;
    };
  }, [status, session.isLoggedIn, load]);

  const showMore = async () => {
    setMore(true);
    try {
      const next = await load(status, page + 1);
      setTickets((t) => [...(t || []), ...next]);
    } catch (e) {
      setError(e);
    } finally {
      setMore(false);
    }
  };

  const report = (
    <Button href="/support" size="sm">
      <Icon name="plus" size={16} />
      Report a problem
    </Button>
  );

  if (!session.mounted) return <SupportFrame title="My tickets"><Loading /></SupportFrame>;
  if (!session.isLoggedIn) {
    return (
      <SupportFrame title="My tickets">
        <SignedOut />
      </SupportFrame>
    );
  }

  return (
    <SupportFrame title="My tickets" lead="Problems you've reported and our replies." aside={report}>
      <div className="mb-4 flex gap-2" role="tablist" aria-label="Show tickets">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            role="tab"
            aria-selected={status === f.value}
            onClick={() => setStatus(f.value)}
            className={cx(
              "h-10 cursor-pointer rounded-jdc-pill border px-[18px] text-[14.5px] font-bold",
              status === f.value ? "border-jdc-navy bg-jdc-navy text-white" : "border-jdc-line bg-jdc-white text-jdc-navy hover:border-jdc-line-strong"
            )}
          >
            {f.label}
          </button>
        ))}
      </div>
      {error ? (
        error.status === 401 || error.status === 403 ? (
          <SignedOut />
        ) : (
          <Notice>{error.message}</Notice>
        )
      ) : !tickets ? (
        <Loading label="Loading your tickets…" />
      ) : tickets.length ? (
        <>
          <TicketRows tickets={tickets} hrefFor={(t) => `/support/tickets/${t.id}`} />
          {page < pages ? (
            <div className="mt-5 text-center">
              <Button variant="ghost" size="sm" onClick={showMore} disabled={more}>
                {more ? "Loading…" : "Show more"}
              </Button>
            </div>
          ) : null}
        </>
      ) : (
        <EmptyState
          icon="checkCircle"
          title={status === "open" ? "No open tickets" : status === "closed" ? "No closed tickets" : "No tickets yet"}
          text="If something isn't right with an order, tell us and we'll sort it out."
          actions={[{ label: "Report a problem", href: "/support" }]}
        />
      )}
    </SupportFrame>
  );
}

/** /support/tickets/[id]: one ticket and its conversation (signed in). */
export function TicketView({ id }) {
  const session = useAccountSession();
  const [ticket, setTicket] = useState(null);
  const [error, setError] = useState(null);

  const refresh = useCallback(
    () =>
      customerSupport
        .ticket(id)
        .then((t) => {
          setTicket(t);
          setError(null);
        })
        .catch((e) => setError(e)),
    [id]
  );

  useEffect(() => {
    if (session.isLoggedIn) refresh();
  }, [session.isLoggedIn, refresh]);

  // photo links last 15 minutes and replies can arrive: refresh when the tab is shown
  // again, and every few minutes while it stays open
  useEffect(() => {
    if (!session.isLoggedIn) return undefined;
    const onShow = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onShow);
    const timer = setInterval(onShow, 5 * 60 * 1000);
    return () => {
      document.removeEventListener("visibilitychange", onShow);
      clearInterval(timer);
    };
  }, [session.isLoggedIn, refresh]);

  if (!session.mounted) return <SupportFrame title="Your ticket" backHref="/support/tickets"><Loading /></SupportFrame>;
  if (!session.isLoggedIn) {
    return (
      <SupportFrame title="Your ticket" backHref="/support/tickets">
        <SignedOut />
      </SupportFrame>
    );
  }

  return (
    <SupportFrame title="Your ticket" backHref="/support/tickets">
      {error ? (
        error.status === 401 || error.status === 403 ? (
          <SignedOut />
        ) : (
          <EmptyState
            icon="xCircle"
            title={error.status === 404 ? "Ticket not found" : "Couldn't load this ticket"}
            text={error.message}
            actions={[{ label: "My tickets", href: "/support/tickets" }]}
          />
        )
      ) : !ticket ? (
        <Loading />
      ) : (
        <TicketThread
          ticket={ticket}
          onReply={async (body, photos) => {
            const t = await customerSupport.reply(ticket.id, buildTicketForm({ body }, photos));
            setTicket(t);
          }}
        />
      )}
    </SupportFrame>
  );
}
