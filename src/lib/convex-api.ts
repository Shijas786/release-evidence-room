import { makeFunctionReference } from "convex/server";
import type { Action, Room } from "./model";

export const roomApi = {
  list: makeFunctionReference<"query", Record<string, never>, Room[]>("rooms:list"),
  get: makeFunctionReference<"query", { id: string }, Room | null>("rooms:get"),
  create: makeFunctionReference<"mutation", { room: Room }, Room>("rooms:create"),
  act: makeFunctionReference<"mutation", { id: string; action: Action; at: string; eventId: string }, Room>("rooms:act"),
};
