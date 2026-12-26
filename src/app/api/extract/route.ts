import { randomUUID } from "node:crypto";
import { scrapeDocs } from "@/lib/firecrawl";
import { makeChecks, type Room } from "@/lib/model";
import { createRoom } from "@/lib/store";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (typeof body?.url !== "string" || !body.url.trim() || body.url.length > 2048) throw new Error("Enter a valid public docs URL.");
    const result = await scrapeDocs(body.url.trim());
    const at = new Date().toISOString();
    const room: Room = {
      id: randomUUID(), release: "DOCS AUDIT", title: result.title,
      description: "Review the extracted public documentation and run the release checks before recording a decision.",
      source: result.source, evidence: result.evidence, createdAt: at, step: "pending", checks: makeChecks(),
      reviewer: "", events: [{ id: randomUUID(), at, label: "Public docs scan recorded", step: "pending" }],
    };
    return Response.json({ room: await createRoom(room) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const friendly = error instanceof Error && ["AbortError", "TimeoutError"].includes(error.name)
      ? "The docs scan timed out. Try again or choose another public page."
      : message === "fetch failed" ? "Could not reach the docs site. Try another public page." : message;
    return Response.json({ error: friendly || "The docs scan failed." }, { status: 400 });
  }
}
