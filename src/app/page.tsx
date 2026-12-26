import { listRooms } from "@/lib/store";
import { RoomApp } from "./room-app";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ room?: string }> }) {
  const [rooms, search] = await Promise.all([listRooms(), searchParams]);
  return <RoomApp initialRooms={rooms} initialId={search.room} />;
}
