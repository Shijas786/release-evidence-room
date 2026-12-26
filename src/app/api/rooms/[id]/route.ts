import { getRoom } from "@/lib/store";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const room = await getRoom((await params).id);
  return room ? Response.json({ room }) : Response.json({ error: "Room not found." }, { status: 404 });
}
