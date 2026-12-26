import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";

/**
 * LiveQueue backend.
 *
 * Convex is the realtime core: every screen (public board, operator console,
 * customer ticket) is a live query subscription over these tables, so a
 * mutation here updates all connected clients with no refresh and no polling.
 *
 * WorkOS AuthKit is the identity/role core: the WorkOS JWT subject decides who may do
 * what, enforced here on the server — one active ticket per customer, and
 * only the queue owner (operator) may call / finish tickets. Hiding buttons
 * in the UI is not the enforcement; these checks are.
 */

async function requireIdentity(ctx: QueryCtx | MutationCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (identity === null) {
    throw new Error("Not authenticated. Sign in first.");
  }
  return identity;
}

async function getQueueOrThrow(ctx: QueryCtx | MutationCtx, queueId: Id<"queues">) {
  const queue = await ctx.db.get(queueId);
  if (queue === null) {
    throw new Error("Queue not found. Check the join link.");
  }
  return queue;
}

async function requireOperator(ctx: MutationCtx, queueId: Id<"queues">) {
  const identity = await requireIdentity(ctx);
  const queue = await getQueueOrThrow(ctx, queueId);
  if (queue.ownerId !== identity.subject) {
    throw new Error("Only the queue operator can do that.");
  }
  return { identity, queue };
}

function ticketLabel(prefix: string, number: number) {
  return `${prefix}-${String(number).padStart(3, "0")}`;
}

function publicTicket(ticket: Doc<"tickets">) {
  return {
    _id: ticket._id,
    label: ticket.label,
    number: ticket.number,
    displayName: ticket.displayName,
    status: ticket.status,
    createdAt: ticket.createdAt,
    calledAt: ticket.calledAt ?? null,
  };
}

function publicQueue(queue: Doc<"queues">) {
  return {
    _id: queue._id,
    name: queue.name,
    counterLabel: queue.counterLabel,
    prefix: queue.prefix,
    isOpen: queue.isOpen,
    createdAt: queue.createdAt,
  };
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

export const createQueue = mutation({
  args: {
    name: v.string(),
    counterLabel: v.string(),
    prefix: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await requireIdentity(ctx);
    const name = args.name.trim();
    const counterLabel = args.counterLabel.trim() || "Counter 1";
    const prefix = (args.prefix ?? "A").trim().toUpperCase();
    if (name.length < 2 || name.length > 60) {
      throw new Error("Queue name must be 2–60 characters.");
    }
    if (counterLabel.length > 40) {
      throw new Error("Counter label must be at most 40 characters.");
    }
    if (!/^[A-Z]{1,2}$/.test(prefix)) {
      throw new Error("Ticket prefix must be 1–2 letters, e.g. A.");
    }
    const queueId = await ctx.db.insert("queues", {
      name,
      ownerId: identity.subject,
      counterLabel,
      prefix,
      nextNumber: 1,
      isOpen: true,
      createdAt: Date.now(),
    });
    return queueId;
  },
});

export const setQueueOpen = mutation({
  args: { queueId: v.id("queues"), isOpen: v.boolean() },
  handler: async (ctx, args) => {
    await requireOperator(ctx, args.queueId);
    await ctx.db.patch(args.queueId, { isOpen: args.isOpen });
    return null;
  },
});

export const takeTicket = mutation({
  args: {
    queueId: v.id("queues"),
    displayName: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await requireIdentity(ctx);
    const queue = await getQueueOrThrow(ctx, args.queueId);
    if (!queue.isOpen) {
      throw new Error("This queue is closed right now.");
    }

    // One active ticket per signed-in customer, enforced server-side.
    // Re-tapping "Take ticket" returns the existing ticket instead of
    // minting a second number.
    const mine = await ctx.db
      .query("tickets")
      .withIndex("by_queue_user", (q) =>
        q.eq("queueId", args.queueId).eq("userId", identity.subject),
      )
      .collect();
    const active = mine.find(
      (t) => t.status === "waiting" || t.status === "called",
    );
    if (active) {
      return { ticketId: active._id, label: active.label, alreadyHad: true };
    }

    const number = queue.nextNumber;
    const label = ticketLabel(queue.prefix, number);
    const displayName =
      args.displayName?.trim().slice(0, 40) ||
      identity.name ||
      identity.email ||
      "Customer";
    const ticketId = await ctx.db.insert("tickets", {
      queueId: args.queueId,
      userId: identity.subject,
      displayName,
      number,
      label,
      status: "waiting",
      createdAt: Date.now(),
    });
    await ctx.db.patch(args.queueId, { nextNumber: number + 1 });
    return { ticketId, label, alreadyHad: false };
  },
});

export const callNext = mutation({
  args: { queueId: v.id("queues") },
  handler: async (ctx, args) => {
    await requireOperator(ctx, args.queueId);

    const currentlyCalled = await ctx.db
      .query("tickets")
      .withIndex("by_queue_status_number", (q) =>
        q.eq("queueId", args.queueId).eq("status", "called"),
      )
      .first();
    if (currentlyCalled) {
      throw new Error(
        `${currentlyCalled.label} is still being served. Mark it done or no-show first.`,
      );
    }

    const next = await ctx.db
      .query("tickets")
      .withIndex("by_queue_status_number", (q) =>
        q.eq("queueId", args.queueId).eq("status", "waiting"),
      )
      .first();
    if (!next) {
      throw new Error("Nobody is waiting in this queue.");
    }
    await ctx.db.patch(next._id, { status: "called", calledAt: Date.now() });
    return { ticketId: next._id, label: next.label };
  },
});

async function finishTicket(
  ctx: MutationCtx,
  ticketId: Id<"tickets">,
  status: "done" | "no_show",
) {
  const ticket = await ctx.db.get(ticketId);
  if (ticket === null) {
    throw new Error("Ticket not found.");
  }
  await requireOperator(ctx, ticket.queueId);
  if (ticket.status === "done" || ticket.status === "no_show") {
    throw new Error(`${ticket.label} is already finished.`);
  }
  if (status === "done" && ticket.status !== "called") {
    throw new Error("Only the called ticket can be marked done.");
  }
  await ctx.db.patch(ticketId, { status, finishedAt: Date.now() });
  return { ticketId, label: ticket.label, status };
}

export const markDone = mutation({
  args: { ticketId: v.id("tickets") },
  handler: async (ctx, args) => finishTicket(ctx, args.ticketId, "done"),
});

export const markNoShow = mutation({
  args: { ticketId: v.id("tickets") },
  handler: async (ctx, args) => finishTicket(ctx, args.ticketId, "no_show"),
});

// ---------------------------------------------------------------------------
// Queries (all live subscriptions on the client)
// ---------------------------------------------------------------------------

export const listMyQueues = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (identity === null) return [];
    const queues = await ctx.db
      .query("queues")
      .withIndex("by_owner", (q) => q.eq("ownerId", identity.subject))
      .order("desc")
      .collect();
    return queues.map(publicQueue);
  },
});

export const getQueue = query({
  args: { queueId: v.id("queues") },
  handler: async (ctx, args) => {
    const queue = await ctx.db.get(args.queueId);
    if (queue === null) return null;
    const identity = await ctx.auth.getUserIdentity();
    return {
      ...publicQueue(queue),
      isOperator: identity !== null && identity.subject === queue.ownerId,
    };
  },
});

export const queueBoard = query({
  args: { queueId: v.id("queues") },
  handler: async (ctx, args) => {
    const queue = await ctx.db.get(args.queueId);
    if (queue === null) return null;

    const called = await ctx.db
      .query("tickets")
      .withIndex("by_queue_status_number", (q) =>
        q.eq("queueId", args.queueId).eq("status", "called"),
      )
      .first();
    const waiting = await ctx.db
      .query("tickets")
      .withIndex("by_queue_status_number", (q) =>
        q.eq("queueId", args.queueId).eq("status", "waiting"),
      )
      .collect();

    return {
      queue: publicQueue(queue),
      nowServing: called ? publicTicket(called) : null,
      nextUp: waiting.slice(0, 5).map(publicTicket),
      waitingCount: waiting.length,
    };
  },
});

export const nowServing = query({
  args: { queueId: v.id("queues") },
  handler: async (ctx, args) => {
    const called = await ctx.db
      .query("tickets")
      .withIndex("by_queue_status_number", (q) =>
        q.eq("queueId", args.queueId).eq("status", "called"),
      )
      .first();
    return called ? publicTicket(called) : null;
  },
});

export const myTicket = query({
  args: { queueId: v.id("queues") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (identity === null) return null;
    const mine = await ctx.db
      .query("tickets")
      .withIndex("by_queue_user", (q) =>
        q.eq("queueId", args.queueId).eq("userId", identity.subject),
      )
      .collect();
    const active = mine
      .filter((t) => t.status === "waiting" || t.status === "called")
      .sort((a, b) => a.number - b.number)[0];
    if (!active) return null;

    let ahead = 0;
    if (active.status === "waiting") {
      const waiting = await ctx.db
        .query("tickets")
        .withIndex("by_queue_status_number", (q) =>
          q.eq("queueId", args.queueId).eq("status", "waiting"),
        )
        .collect();
      ahead = waiting.filter((t) => t.number < active.number).length;
      // A called ticket is also ahead of everyone still waiting.
      const called = await ctx.db
        .query("tickets")
        .withIndex("by_queue_status_number", (q) =>
          q.eq("queueId", args.queueId).eq("status", "called"),
        )
        .first();
      if (called) ahead += 1;
    }
    return { ...publicTicket(active), ahead };
  },
});
