import { randomUUID } from "node:crypto";
import type { Incident, Room } from "./model";

export async function captureFixture(room: Room, at: string): Promise<Incident> {
  const previous = room.incident;
  const incident: Incident = {
    eventId: randomUUID().replaceAll("-", ""),
    issueId: previous?.issueId ?? `DEMO-${randomUUID().slice(0, 6).toUpperCase()}`,
    fingerprint: "webhook.retry.duplicate-event", release: room.release, environment: "demo",
    level: "error", culprit: "webhooks.deliver",
    message: "Duplicate delivery for the same idempotency key.",
    stackFrame: "webhooks/deliver.ts:42", occurrences: (previous?.occurrences ?? 0) + 1,
    affectedUsers: 1, firstSeen: previous?.firstSeen ?? at, lastSeen: at,
    status: "unresolved", delivery: "local",
  };
  const configured = process.env.SENTRY_DSN;
  if (!configured) return incident;
  try {
    const dsn = new URL(configured);
    const segments = dsn.pathname.split("/").filter(Boolean);
    const project = segments.pop();
    if (dsn.protocol !== "https:" || !project || !dsn.username) throw new Error("Invalid Sentry DSN");
    const endpoint = new URL(`/${[...segments, "api", project, "envelope", ""].join("/")}`, dsn.origin);
    const payload = {
      event_id: incident.eventId, timestamp: at, platform: "javascript",
      release: room.release, environment: incident.environment, level: incident.level,
      culprit: incident.culprit, fingerprint: [incident.fingerprint],
      tags: { evidence_room: room.id, fixture: "true" },
      user: { id: "fixture-user" },
      exception: { values: [{ type: "WebhookDeliveryError", value: incident.message,
        stacktrace: { frames: [{ filename: "webhooks/deliver.ts", lineno: 42, function: "deliver", in_app: true }] } }] },
    };
    const body = [
      JSON.stringify({ event_id: incident.eventId, dsn: configured, sent_at: at }),
      JSON.stringify({ type: "event" }), JSON.stringify(payload), "",
    ].join("\n");
    const response = await fetch(endpoint, {
      method: "POST", headers: { "Content-Type": "application/x-sentry-envelope" },
      body, signal: AbortSignal.timeout(5000), redirect: "error",
    });
    incident.delivery = response.ok ? "sent" : "unavailable";
  } catch {
    incident.delivery = "unavailable";
  }
  return incident;
}
