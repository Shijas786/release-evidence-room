import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { ConvexHttpClient } from "convex/browser";
import { roomApi } from "./convex-api";
import { seeds } from "./seeds";
import { transition, type Action, type Room } from "./model";

const folder = join(process.cwd(), ".data");
const filename = join(folder, "evidence-room.json");
const client = process.env.NEXT_PUBLIC_CONVEX_URL ? new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL) : null;
let queue: Promise<unknown> = Promise.resolve();

async function readLocal(): Promise<Room[]> {
  try {
    return JSON.parse(await readFile(filename, "utf8")) as Room[];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return structuredClone(seeds);
  }
}

function writeLocal<T>(update: (rooms: Room[]) => T) {
  const operation = queue.then(async () => {
    const rooms = await readLocal();
    const result = update(rooms);
    await mkdir(folder, { recursive: true });
    const temporary = join(folder, `rooms-${randomUUID()}.json`);
    await writeFile(temporary, JSON.stringify(rooms, null, 2), { mode: 0o600 });
    await rename(temporary, filename);
    return result;
  });
  queue = operation.catch(() => {});
  return operation;
}

export async function listRooms(): Promise<Room[]> {
  return client ? client.query(roomApi.list, {}) : readLocal();
}

export async function getRoom(id: string): Promise<Room | null> {
  return client ? client.query(roomApi.get, { id }) : (await readLocal()).find(room => room.id === id) ?? null;
}

export async function createRoom(room: Room) {
  if (client) return client.mutation(roomApi.create, { room });
  return writeLocal(rooms => { rooms.unshift(room); return room; });
}

export async function actOnRoom(id: string, action: Action, at: string) {
  const eventId = randomUUID();
  if (client) return client.mutation(roomApi.act, { id, action, at, eventId });
  return writeLocal(rooms => {
    const index = rooms.findIndex(room => room.id === id);
    if (index < 0) throw new Error("Room not found.");
    const next = transition(rooms[index], action, at, eventId);
    rooms[index] = next;
    return next;
  });
}
