import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const ticketStatus = v.union(
  v.literal("waiting"),
  v.literal("called"),
  v.literal("done"),
  v.literal("no_show"),
);

export default defineSchema({
  queues: defineTable({
    name: v.string(),
    // WorkOS user id (JWT subject) of the operator who owns this queue.
    ownerId: v.string(),
    counterLabel: v.string(),
    prefix: v.string(),
    nextNumber: v.number(),
    isOpen: v.boolean(),
    createdAt: v.number(),
  }).index("by_owner", ["ownerId"]),

  tickets: defineTable({
    queueId: v.id("queues"),
    // WorkOS user id (JWT subject) of the customer holding this ticket.
    userId: v.string(),
    displayName: v.string(),
    number: v.number(),
    label: v.string(),
    status: ticketStatus,
    createdAt: v.number(),
    calledAt: v.optional(v.number()),
    finishedAt: v.optional(v.number()),
  })
    .index("by_queue_status_number", ["queueId", "status", "number"])
    .index("by_queue_user", ["queueId", "userId"]),
});
