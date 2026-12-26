import { useCallback, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useAuth } from "@workos-inc/authkit-react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";

/**
 * LiveQueue UI.
 *
 * Real mode (env vars present): Convex live queries drive every screen and
 * WorkOS AuthKit provides identity. The server enforces the rules (one
 * active ticket per user, operator-only call/finish); this UI only reflects
 * them.
 *
 * Demo mode (env vars absent): a clearly-labelled local simulation of the
 * same flow so the UI can be previewed before accounts exist. Demo state
 * lives in this browser tab only — it is NOT the real backend.
 */

type View = "board" | "customer" | "operator";

interface TicketView {
  _id: string;
  label: string;
  number: number;
  displayName: string;
  status: string;
}

interface BoardData {
  queue: { name: string; counterLabel: string; isOpen: boolean };
  nowServing: TicketView | null;
  nextUp: TicketView[];
  waitingCount: number;
}

function initialParams() {
  const params = new URLSearchParams(window.location.search);
  const view = params.get("view");
  return {
    queueId: params.get("queue") ?? "",
    view: (view === "customer" || view === "operator" ? view : "board") as View,
  };
}

function syncUrl(view: View, queueId: string) {
  const params = new URLSearchParams();
  if (queueId) params.set("queue", queueId);
  params.set("view", view);
  window.history.replaceState(null, "", `/?${params.toString()}`);
}

function joinLink(queueId: string, view: View) {
  return `${window.location.origin}/?queue=${encodeURIComponent(queueId)}&view=${view}`;
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) {
    const match = err.message.match(/Uncaught Error: (.+?)(?:\n|$)/);
    return match ? match[1] : err.message;
  }
  return "Something went wrong. Try again.";
}

function Header({ right, demo }: { right?: React.ReactNode; demo?: boolean }) {
  return (
    <header className="header">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          LQ
        </span>
        <div>
          <strong>LiveQueue</strong>
          <span className="brand-sub">realtime service queue</span>
        </div>
        {demo && <span className="demo-badge">LOCAL DEMO</span>}
      </div>
      <div className="header-right">{right}</div>
    </header>
  );
}

function Tabs({
  view,
  onChange,
}: {
  view: View;
  onChange: (view: View) => void;
}) {
  const tabs: { id: View; label: string }[] = [
    { id: "board", label: "Public board" },
    { id: "customer", label: "My ticket" },
    { id: "operator", label: "Operator" },
  ];
  return (
    <nav className="tabs" aria-label="Queue views">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          className={view === tab.id ? "tab tab-active" : "tab"}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </nav>
  );
}

function BoardPanel({ board }: { board: BoardData }) {
  const { queue, nowServing, nextUp, waitingCount } = board;
  return (
    <section className="card board" aria-live="polite">
      <div className="board-head">
        <div>
          <h2>{queue.name}</h2>
          <p className="muted">{queue.counterLabel}</p>
        </div>
        <span className={queue.isOpen ? "pill pill-open" : "pill pill-closed"}>
          {queue.isOpen ? "Open" : "Closed"}
        </span>
      </div>
      <div className="now-serving">
        <span className="now-label">Now serving</span>
        {nowServing ? (
          <>
            <span className="now-number">{nowServing.label}</span>
            <span className="muted">
              {nowServing.displayName} → {queue.counterLabel}
            </span>
          </>
        ) : (
          <>
            <span className="now-number now-empty">—</span>
            <span className="muted">Nobody is being served yet.</span>
          </>
        )}
      </div>
      <h3>Next up ({waitingCount} waiting)</h3>
      {nextUp.length === 0 ? (
        <p className="empty">The queue is empty. Take a ticket to be first.</p>
      ) : (
        <ol className="ticket-list">
          {nextUp.map((ticket) => (
            <li key={ticket._id} className="ticket-row">
              <span className="ticket-label">{ticket.label}</span>
              <span className="ticket-name">{ticket.displayName}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function CopyLink({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <label className="field">
      <span>{label}</span>
      <span className="copy-row">
        <input readOnly value={value} onFocus={(e) => e.target.select()} />
        <button
          type="button"
          className="btn btn-ghost"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1600);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </span>
    </label>
  );
}

// ---------------------------------------------------------------------------
// Real mode: Convex + WorkOS AuthKit
// ---------------------------------------------------------------------------

export function RealApp() {
  const { user, isLoading, signIn, signUp, signOut } = useAuth();
  const [params, setParams] = useState(initialParams);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const queueId = params.queueId as Id<"queues">;
  const hasQueue = params.queueId.length > 0;

  const board = useQuery(api.queues.queueBoard, hasQueue ? { queueId } : "skip");
  const queueInfo = useQuery(api.queues.getQueue, hasQueue ? { queueId } : "skip");
  const myTicket = useQuery(
    api.queues.myTicket,
    hasQueue && user ? { queueId } : "skip",
  );
  const myQueues = useQuery(api.queues.listMyQueues, user ? {} : "skip");

  const createQueue = useMutation(api.queues.createQueue);
  const takeTicket = useMutation(api.queues.takeTicket);
  const callNext = useMutation(api.queues.callNext);
  const markDone = useMutation(api.queues.markDone);
  const markNoShow = useMutation(api.queues.markNoShow);
  const setQueueOpen = useMutation(api.queues.setQueueOpen);

  const navigate = useCallback((view: View, nextQueueId: string) => {
    setParams({ view, queueId: nextQueueId });
    syncUrl(view, nextQueueId);
    setError(null);
  }, []);

  useEffect(() => {
    if (window.location.pathname === "/login") {
      void signIn();
    }
  }, [signIn]);

  const run = useCallback(async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }, []);

  const returnTo = window.location.pathname + window.location.search;
  const signInHere = useCallback(() => {
    void signIn({ state: { returnTo } });
  }, [signIn, returnTo]);

  if (window.location.pathname === "/callback" || isLoading) {
    return (
      <main className="shell">
        <Header />
        <p className="empty" role="status">
          Signing you in…
        </p>
      </main>
    );
  }

  const displayName = user
    ? [user.firstName, user.lastName].filter(Boolean).join(" ") || user.email
    : "";

  return (
    <main className="shell">
      <Header
        right={
          user ? (
            <>
              <span className="muted header-user">{displayName}</span>
              <button className="btn btn-ghost" onClick={() => signOut()}>
                Sign out
              </button>
            </>
          ) : (
            <>
              <button className="btn btn-ghost" onClick={signInHere}>
                Sign in
              </button>
              <button
                className="btn btn-primary"
                onClick={() => void signUp({ state: { returnTo } })}
              >
                Sign up
              </button>
            </>
          )
        }
      />

      {error && (
        <p className="banner banner-error" role="alert">
          {error}
        </p>
      )}

      {!hasQueue && (
        <Landing
          signedIn={Boolean(user)}
          busy={busy}
          myQueues={myQueues}
          onSignIn={signInHere}
          onOpenQueue={(id, view) => navigate(view, id)}
          onCreate={(name, counterLabel, prefix) =>
            run(async () => {
              const id = await createQueue({ name, counterLabel, prefix });
              navigate("operator", id);
            })
          }
        />
      )}

      {hasQueue && board === undefined && (
        <p className="empty" role="status">
          Loading queue…
        </p>
      )}

      {hasQueue && board === null && (
        <section className="card">
          <h2>Queue not found</h2>
          <p className="muted">
            This join link does not match a queue. Check the link, or start
            from the home screen.
          </p>
          <button className="btn btn-primary" onClick={() => navigate("board", "")}>
            Back to home
          </button>
        </section>
      )}

      {hasQueue && board && (
        <>
          <Tabs view={params.view} onChange={(view) => navigate(view, params.queueId)} />

          {params.view === "board" && <BoardPanel board={board} />}

          {params.view === "customer" && (
            <section className="card">
              <h2>Your ticket — {board.queue.name}</h2>
              {!user && (
                <>
                  <p className="muted">
                    Sign in to take a ticket. One active ticket per account —
                    no queue spam, and your position follows your account.
                  </p>
                  <button className="btn btn-primary" onClick={signInHere}>
                    Sign in to take a ticket
                  </button>
                </>
              )}
              {user && myTicket === undefined && (
                <p className="empty" role="status">
                  Checking your ticket…
                </p>
              )}
              {user && myTicket === null && (
                <>
                  <p className="muted">
                    {board.waitingCount} people waiting.{" "}
                    {board.queue.isOpen
                      ? "Take a ticket and watch your position move live."
                      : "This queue is closed right now."}
                  </p>
                  <button
                    className="btn btn-primary btn-big"
                    disabled={busy || !board.queue.isOpen}
                    onClick={() => run(() => takeTicket({ queueId, displayName }))}
                  >
                    Take ticket
                  </button>
                </>
              )}
              {user && myTicket && (
                <div className="my-ticket" aria-live="polite">
                  <span className="now-label">Your number</span>
                  <span className="now-number">{myTicket.label}</span>
                  {myTicket.status === "called" ? (
                    <p className="called">
                      You&apos;re up — go to {board.queue.counterLabel} now.
                    </p>
                  ) : (
                    <p className="muted">
                      {myTicket.ahead === 0
                        ? "You're next."
                        : `${myTicket.ahead} ${myTicket.ahead === 1 ? "person" : "people"} ahead of you.`}{" "}
                      This screen updates live — no need to refresh.
                    </p>
                  )}
                </div>
              )}
              <BoardPanel board={board} />
            </section>
          )}

          {params.view === "operator" && (
            <section className="card">
              <h2>Operator — {board.queue.name}</h2>
              {!user && (
                <>
                  <p className="muted">
                    Sign in with the operator account to run this queue.
                  </p>
                  <button className="btn btn-primary" onClick={signInHere}>
                    Sign in
                  </button>
                </>
              )}
              {user && queueInfo === undefined && (
                <p className="empty" role="status">
                  Checking operator access…
                </p>
              )}
              {user && queueInfo && !queueInfo.isOperator && (
                <p className="muted">
                  You are signed in as {displayName}, but this queue belongs
                  to another operator. Only the queue owner can call tickets —
                  enforced on the server, not just hidden here.
                </p>
              )}
              {user && queueInfo?.isOperator && (
                <>
                  <div className="operator-actions">
                    <button
                      className="btn btn-primary btn-big"
                      disabled={busy || board.nowServing !== null || board.waitingCount === 0}
                      onClick={() => run(() => callNext({ queueId }))}
                    >
                      Call next
                    </button>
                    <button
                      className="btn btn-ghost"
                      disabled={busy || board.nowServing === null}
                      onClick={() =>
                        board.nowServing &&
                        run(() =>
                          markDone({ ticketId: board.nowServing!._id as Id<"tickets"> }),
                        )
                      }
                    >
                      Mark done
                    </button>
                    <button
                      className="btn btn-ghost"
                      disabled={busy || board.nowServing === null}
                      onClick={() =>
                        board.nowServing &&
                        run(() =>
                          markNoShow({ ticketId: board.nowServing!._id as Id<"tickets"> }),
                        )
                      }
                    >
                      No-show
                    </button>
                    <button
                      className="btn btn-ghost"
                      disabled={busy}
                      onClick={() =>
                        run(() => setQueueOpen({ queueId, isOpen: !board.queue.isOpen }))
                      }
                    >
                      {board.queue.isOpen ? "Close queue" : "Reopen queue"}
                    </button>
                  </div>
                  <p className="muted">
                    {board.nowServing
                      ? `Serving ${board.nowServing.label} (${board.nowServing.displayName}). Finish it before calling the next number.`
                      : board.waitingCount === 0
                        ? "Nobody is waiting yet. Share the join link below."
                        : `${board.waitingCount} waiting — call the next number when ready.`}
                  </p>
                  <CopyLink label="Customer join link" value={joinLink(params.queueId, "customer")} />
                  <CopyLink label="Public board link (TV / monitor)" value={joinLink(params.queueId, "board")} />
                </>
              )}
              <BoardPanel board={board} />
            </section>
          )}
        </>
      )}

      <footer className="footer muted">
        Convex realtime core · WorkOS AuthKit identity/roles · Built for Build
        Break Week 2
      </footer>
    </main>
  );
}

function Landing({
  signedIn,
  busy,
  myQueues,
  onSignIn,
  onOpenQueue,
  onCreate,
}: {
  signedIn: boolean;
  busy: boolean;
  myQueues: { _id: string; name: string; counterLabel: string }[] | undefined;
  onSignIn: () => void;
  onOpenQueue: (id: string, view: View) => void;
  onCreate: (name: string, counterLabel: string, prefix: string) => void;
}) {
  const [name, setName] = useState("");
  const [counterLabel, setCounterLabel] = useState("Counter 1");
  const [prefix, setPrefix] = useState("A");
  const [joinValue, setJoinValue] = useState("");

  const join = () => {
    const raw = joinValue.trim();
    if (!raw) return;
    try {
      const url = new URL(raw);
      const id = url.searchParams.get("queue");
      if (id) {
        onOpenQueue(id, "customer");
        return;
      }
    } catch {
      // Not a URL — treat the whole value as a queue id.
    }
    onOpenQueue(raw, "customer");
  };

  return (
    <>
      <section className="hero">
        <h1>No paper tickets. No shouting names.</h1>
        <p>
          LiveQueue is a realtime queue board for small service desks — campus
          offices, clinics, barbershops, repair shops. Customers take a ticket
          from their phone and watch their position move live; the operator
          calls the next number and every screen updates instantly.
        </p>
        <ul className="hero-points">
          <li>Convex live queries — board, operator, and customers share one realtime state.</li>
          <li>WorkOS AuthKit identity — one active ticket per account, operator-only controls, enforced server-side.</li>
        </ul>
      </section>

      <div className="grid">
        <section className="card">
          <h2>Run a queue (operator)</h2>
          {!signedIn ? (
            <>
              <p className="muted">
                Sign in to create a queue and get a join link for customers.
              </p>
              <button className="btn btn-primary" onClick={onSignIn}>
                Sign in to create a queue
              </button>
            </>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onCreate(name, counterLabel, prefix);
              }}
            >
              <label className="field">
                <span>Queue name</span>
                <input
                  required
                  minLength={2}
                  maxLength={60}
                  placeholder="Campus Admin Desk"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label className="field">
                <span>Counter label</span>
                <input
                  maxLength={40}
                  placeholder="Counter 1"
                  value={counterLabel}
                  onChange={(e) => setCounterLabel(e.target.value)}
                />
              </label>
              <label className="field">
                <span>Ticket prefix (1–2 letters)</span>
                <input
                  maxLength={2}
                  pattern="[A-Za-z]{1,2}"
                  value={prefix}
                  onChange={(e) => setPrefix(e.target.value.toUpperCase())}
                />
              </label>
              <button className="btn btn-primary" disabled={busy} type="submit">
                Create queue
              </button>
            </form>
          )}

          {signedIn && myQueues && myQueues.length > 0 && (
            <>
              <h3>Your queues</h3>
              <ul className="ticket-list">
                {myQueues.map((queue) => (
                  <li key={queue._id} className="ticket-row">
                    <span className="ticket-name">
                      {queue.name} · {queue.counterLabel}
                    </span>
                    <button
                      className="btn btn-ghost"
                      onClick={() => onOpenQueue(queue._id, "operator")}
                    >
                      Open
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {signedIn && myQueues === undefined && (
            <p className="empty" role="status">
              Loading your queues…
            </p>
          )}
        </section>

        <section className="card">
          <h2>Join a queue (customer)</h2>
          <p className="muted">
            Paste the join link from the service desk, or enter the queue id.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              join();
            }}
          >
            <label className="field">
              <span>Join link or queue id</span>
              <input
                placeholder="https://…/?queue=…&view=customer"
                value={joinValue}
                onChange={(e) => setJoinValue(e.target.value)}
              />
            </label>
            <button className="btn btn-primary" type="submit">
              Open queue
            </button>
          </form>
        </section>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Demo mode: local simulation only (no backend, no accounts)
// ---------------------------------------------------------------------------

interface DemoTicket extends TicketView {
  mine?: boolean;
}

const DEMO_NAMES = ["Sari", "Budi", "Maya", "Rian", "Tania", "Dimas", "Putri"];

export function DemoApp({ missing }: { missing: string[] }) {
  const [view, setView] = useState<View>("board");
  const [isOpen, setIsOpen] = useState(true);
  const [nextNumber, setNextNumber] = useState(16);
  const [nameIndex, setNameIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [tickets, setTickets] = useState<DemoTicket[]>([
    { _id: "d11", label: "A-011", number: 11, displayName: "Andi", status: "called" },
    { _id: "d12", label: "A-012", number: 12, displayName: "Sari", status: "waiting" },
    { _id: "d13", label: "A-013", number: 13, displayName: "Budi", status: "waiting" },
    { _id: "d14", label: "A-014", number: 14, displayName: "Maya", status: "waiting" },
    { _id: "d15", label: "A-015", number: 15, displayName: "Rian", status: "waiting" },
  ]);

  const board: BoardData = useMemo(() => {
    const waiting = tickets
      .filter((t) => t.status === "waiting")
      .sort((a, b) => a.number - b.number);
    return {
      queue: { name: "Campus Admin Desk", counterLabel: "Counter 2", isOpen },
      nowServing: tickets.find((t) => t.status === "called") ?? null,
      nextUp: waiting.slice(0, 5),
      waitingCount: waiting.length,
    };
  }, [tickets, isOpen]);

  const myTicket = tickets.find(
    (t) => t.mine && (t.status === "waiting" || t.status === "called"),
  );
  const ahead = myTicket
    ? tickets.filter(
        (t) =>
          (t.status === "called" && t._id !== myTicket._id) ||
          (t.status === "waiting" && t.number < myTicket.number),
      ).length
    : 0;

  const addTicket = (displayName: string, mine = false) => {
    const number = nextNumber;
    setNextNumber(number + 1);
    setTickets((prev) => [
      ...prev,
      {
        _id: `d${number}`,
        label: `A-${String(number).padStart(3, "0")}`,
        number,
        displayName,
        status: "waiting",
        mine,
      },
    ]);
  };

  const callNext = () => {
    setError(null);
    if (board.nowServing) {
      setError(
        `${board.nowServing.label} is still being served. Mark it done or no-show first.`,
      );
      return;
    }
    const next = board.nextUp[0];
    if (!next) {
      setError("Nobody is waiting in this queue.");
      return;
    }
    setTickets((prev) =>
      prev.map((t) => (t._id === next._id ? { ...t, status: "called" } : t)),
    );
  };

  const finish = (status: "done" | "no_show") => {
    if (!board.nowServing) return;
    setError(null);
    setTickets((prev) =>
      prev.map((t) => (t._id === board.nowServing!._id ? { ...t, status } : t)),
    );
  };

  return (
    <main className="shell">
      <Header demo />
      <p className="banner banner-demo" role="note">
        Local demo mode — this simulates the queue flow in your browser tab
        only. It is not connected to Convex or WorkOS
        {missing.length > 0 && (
          <>
            {" "}
            (missing env: {missing.join(", ")}). Set the env vars in{" "}
            <code>.env.local</code> to run the real app.
          </>
        )}
      </p>
      {error && (
        <p className="banner banner-error" role="alert">
          {error}
        </p>
      )}

      <section className="hero hero-compact">
        <h1>No paper tickets. No shouting names.</h1>
        <p>
          Try the flow: take a ticket as a customer, then switch to Operator
          and call the next number. In the real app every screen updates live
          via Convex, and WorkOS identity enforces one ticket per account and
          operator-only controls.
        </p>
      </section>

      <Tabs view={view} onChange={setView} />

      {view === "board" && <BoardPanel board={board} />}

      {view === "customer" && (
        <section className="card">
          <h2>Your ticket — {board.queue.name}</h2>
          {!myTicket ? (
            <>
              <p className="muted">
                {board.waitingCount} people waiting.{" "}
                {isOpen
                  ? "Take a demo ticket and watch your position."
                  : "This queue is closed right now."}
              </p>
              <button
                className="btn btn-primary btn-big"
                disabled={!isOpen}
                onClick={() => addTicket("You (demo)", true)}
              >
                Take ticket
              </button>
            </>
          ) : (
            <div className="my-ticket" aria-live="polite">
              <span className="now-label">Your number</span>
              <span className="now-number">{myTicket.label}</span>
              {myTicket.status === "called" ? (
                <p className="called">
                  You&apos;re up — go to {board.queue.counterLabel} now.
                </p>
              ) : (
                <p className="muted">
                  {ahead === 0
                    ? "You're next."
                    : `${ahead} ${ahead === 1 ? "person" : "people"} ahead of you.`}{" "}
                  Switch to Operator and call numbers to see this move.
                </p>
              )}
            </div>
          )}
          <BoardPanel board={board} />
        </section>
      )}

      {view === "operator" && (
        <section className="card">
          <h2>Operator — {board.queue.name}</h2>
          <div className="operator-actions">
            <button
              className="btn btn-primary btn-big"
              disabled={board.nowServing !== null || board.waitingCount === 0}
              onClick={callNext}
            >
              Call next
            </button>
            <button
              className="btn btn-ghost"
              disabled={board.nowServing === null}
              onClick={() => finish("done")}
            >
              Mark done
            </button>
            <button
              className="btn btn-ghost"
              disabled={board.nowServing === null}
              onClick={() => finish("no_show")}
            >
              No-show
            </button>
            <button className="btn btn-ghost" onClick={() => setIsOpen((open) => !open)}>
              {isOpen ? "Close queue" : "Reopen queue"}
            </button>
            <button
              className="btn btn-ghost"
              disabled={!isOpen}
              onClick={() => {
                addTicket(DEMO_NAMES[nameIndex % DEMO_NAMES.length]);
                setNameIndex(nameIndex + 1);
              }}
            >
              Simulate customer joins
            </button>
          </div>
          <p className="muted">
            {board.nowServing
              ? `Serving ${board.nowServing.label} (${board.nowServing.displayName}). Finish it before calling the next number.`
              : board.waitingCount === 0
                ? "Nobody is waiting. Simulate a customer joining, or take a ticket yourself."
                : `${board.waitingCount} waiting — call the next number when ready.`}
          </p>
          <BoardPanel board={board} />
        </section>
      )}

      <footer className="footer muted">
        Convex realtime core · WorkOS AuthKit identity/roles · Built for Build
        Break Week 2
      </footer>
    </main>
  );
}
