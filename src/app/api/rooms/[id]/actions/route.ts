import type { Action } from "@/lib/model";
import { captureFixture } from "@/lib/sentry";
import { actOnRoom, getRoom } from "@/lib/store";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const body = await request.json();
    const at = new Date().toISOString();
    let action: Action;
    switch (body?.kind) {
      case "trigger": {
        const room = await getRoom(id);
        if (!room) return Response.json({ error: "Room not found." }, { status: 404 });
        if (room.step !== "running" && room.step !== "verified") throw new Error("Start checks before triggering an incident.");
        action = { kind: "trigger", incident: await captureFixture(room, at) };
        break;
      }
      case "run":
      case "retry":
      case "verify":
        action = { kind: body.kind };
        break;
      case "assign":
        if (typeof body.reviewer !== "string") throw new Error("Enter a reviewer name.");
        action = { kind: "assign", reviewer: body.reviewer };
        break;
      case "decide":
        if (!["approve", "hold"].includes(body.status) || typeof body.note !== "string") throw new Error("Enter a review decision and note.");
        action = { kind: "decide", status: body.status, note: body.note };
        break;
      default:
        throw new Error("Unknown reviewer action.");
    }
    return Response.json({ room: await actOnRoom(id, action, at) });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not save the action." }, { status: 400 });
  }
}
