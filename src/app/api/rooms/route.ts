import { listRooms } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ rooms: await listRooms() });
}
