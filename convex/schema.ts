import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const step = v.union(v.literal("pending"), v.literal("running"), v.literal("failed"), v.literal("retried"), v.literal("verified"));
const source = v.union(v.literal("SEEDED SAMPLE"), v.literal("LIVE FIRECRAWL"), v.literal("LIVE HTTP SCRAPE"));
export const decisionStatus = v.union(v.literal("approve"), v.literal("hold"));
const decision = v.object({ status: decisionStatus, note: v.string(), at: v.string() });
export const incident = v.object({
  eventId: v.string(), issueId: v.string(), fingerprint: v.string(), release: v.string(),
  environment: v.string(), level: v.literal("error"), culprit: v.string(), message: v.string(),
  stackFrame: v.string(), occurrences: v.number(), affectedUsers: v.number(), firstSeen: v.string(), lastSeen: v.string(),
  status: v.union(v.literal("unresolved"), v.literal("resolved")),
  delivery: v.union(v.literal("sample"), v.literal("local"), v.literal("sent"), v.literal("unavailable")),
});
export const roomFields = {
  id: v.string(), release: v.string(), title: v.string(), description: v.string(), source,
  createdAt: v.string(), step, reviewer: v.string(), decision: v.optional(decision), incident: v.optional(incident),
};
export const check = v.object({ id: v.string(), title: v.string(), description: v.string(),
  status: v.union(v.literal("pending"), v.literal("running"), v.literal("failed"), v.literal("verified")) });
export const quote = v.object({ id: v.string(), title: v.string(), url: v.string(), quote: v.string(), source });
export const event = v.object({ id: v.string(), at: v.string(), label: v.string(), step: v.optional(step) });

export default defineSchema({
  rooms: defineTable(roomFields).index("by_room_id", ["id"]),
  checks: defineTable({ roomId: v.string(), value: check }).index("by_room", ["roomId"]),
  evidence: defineTable({ roomId: v.string(), value: quote }).index("by_room", ["roomId"]),
  events: defineTable({ roomId: v.string(), value: event }).index("by_room", ["roomId"]),
});
