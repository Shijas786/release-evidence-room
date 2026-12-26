import { mutationGeneric, queryGeneric, type DataModelFromSchemaDefinition, type GenericQueryCtx, type GenericMutationCtx } from "convex/server";
import { v } from "convex/values";
import schema, { check, quote, event, roomFields, incident, decisionStatus } from "./schema";
import { transition, type Room } from "../src/lib/model";
import { seeds } from "../src/lib/seeds";

type Model = DataModelFromSchemaDefinition<typeof schema>;
const query = queryGeneric as import("convex/server").QueryBuilder<Model, "public">;
const mutation = mutationGeneric as import("convex/server").MutationBuilder<Model, "public">;
type Reader = GenericQueryCtx<Model>;
type Writer = GenericMutationCtx<Model>;

async function byId(ctx: Reader, id: string) {
  return ctx.db.query("rooms").withIndex("by_room_id", q => q.eq("id", id)).unique();
}

async function hydrate(ctx: Reader, doc: NonNullable<Awaited<ReturnType<typeof byId>>>): Promise<Room> {
  const { id, release, title, description, source, createdAt, step, reviewer, decision, incident } = doc;
  const [checks, evidence, events] = await Promise.all([
    ctx.db.query("checks").withIndex("by_room", q => q.eq("roomId", id)).collect(),
    ctx.db.query("evidence").withIndex("by_room", q => q.eq("roomId", id)).collect(),
    ctx.db.query("events").withIndex("by_room", q => q.eq("roomId", id)).collect(),
  ]);
  return { id, release, title, description, source, createdAt, step, reviewer,
    ...(decision ? { decision } : {}), ...(incident ? { incident } : {}),
    checks: checks.map(row => row.value), evidence: evidence.map(row => row.value), events: events.map(row => row.value) };
}

async function insert(ctx: Writer, room: Room) {
  const { checks, evidence, events, ...fields } = room;
  await ctx.db.insert("rooms", fields);
  for (const value of checks) await ctx.db.insert("checks", { roomId: room.id, value });
  for (const value of evidence) await ctx.db.insert("evidence", { roomId: room.id, value });
  for (const value of events) await ctx.db.insert("events", { roomId: room.id, value });
}

export const list = query({ args: {}, handler: async ctx => {
  const docs = await ctx.db.query("rooms").order("desc").take(60);
  const rooms = await Promise.all(docs.map(doc => hydrate(ctx, doc)));
  const persisted = new Map(rooms.map(room => [room.id, room]));
  return [...rooms.filter(room => !seeds.some(seed => seed.id === room.id)), ...seeds.map(seed => persisted.get(seed.id) ?? seed)];
} });

export const get = query({ args: { id: v.string() }, handler: async (ctx, { id }) => {
  const doc = await byId(ctx, id);
  return doc ? hydrate(ctx, doc) : seeds.find(seed => seed.id === id) ?? null;
} });

export const create = mutation({
  args: { room: v.object({ ...roomFields, checks: v.array(check), evidence: v.array(quote), events: v.array(event) }) },
  handler: async (ctx, { room }) => {
    if (await byId(ctx, room.id) || seeds.some(seed => seed.id === room.id)) throw new Error("Room already exists.");
    await insert(ctx, room);
    return room;
  },
});

export const act = mutation({
  args: { id: v.string(), at: v.string(), eventId: v.string(), action: v.union(
    v.object({ kind: v.union(v.literal("run"), v.literal("retry"), v.literal("verify")) }),
    v.object({ kind: v.literal("trigger"), incident }),
    v.object({ kind: v.literal("assign"), reviewer: v.string() }),
    v.object({ kind: v.literal("decide"), status: decisionStatus, note: v.string() }),
  ) },
  handler: async (ctx, { id, at, eventId, action }) => {
    const doc = await byId(ctx, id);
    const room = doc ? await hydrate(ctx, doc) : seeds.find(seed => seed.id === id);
    if (!room) throw new Error("Room not found.");
    const next = transition(room, action, at, eventId);
    if (!doc) {
      await insert(ctx, next);
    } else {
      await ctx.db.patch(doc._id, { step: next.step, reviewer: next.reviewer, decision: next.decision, incident: next.incident });
      const rows = await ctx.db.query("checks").withIndex("by_room", q => q.eq("roomId", id)).collect();
      for (const row of rows) {
        const value = next.checks.find(item => item.id === row.value.id)!;
        if (value.status !== row.value.status) await ctx.db.patch(row._id, { value });
      }
      await ctx.db.insert("events", { roomId: id, value: next.events[next.events.length - 1] });
    }
    return next;
  },
});
