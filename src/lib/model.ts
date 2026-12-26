export const steps = ["pending", "running", "failed", "retried", "verified"] as const;
export type Step = typeof steps[number];
export type Source = "SEEDED SAMPLE" | "LIVE FIRECRAWL" | "LIVE HTTP SCRAPE";
export type Evidence = { id: string; title: string; url: string; quote: string; source: Source };
export type Check = { id: string; title: string; description: string; status: "pending" | "running" | "failed" | "verified" };
export type Incident = {
  eventId: string; issueId: string; fingerprint: string; release: string;
  environment: string; level: "error"; culprit: string; message: string; stackFrame: string;
  occurrences: number; affectedUsers: number; firstSeen: string; lastSeen: string;
  status: "unresolved" | "resolved"; delivery: "sample" | "local" | "sent" | "unavailable";
};
export type RoomEvent = { id: string; at: string; label: string; step?: Step };
export type Room = {
  id: string; release: string; title: string; description: string; source: Source;
  createdAt: string; step: Step; checks: Check[]; evidence: Evidence[]; events: RoomEvent[];
  incident?: Incident; reviewer: string; decision?: { status: "approve" | "hold"; note: string; at: string };
};
export type Action =
  | { kind: "run" | "retry" | "verify" }
  | { kind: "trigger"; incident: Incident }
  | { kind: "assign"; reviewer: string }
  | { kind: "decide"; status: "approve" | "hold"; note: string };

export function makeChecks(status: Check["status"] = "pending"): Check[] {
  return [
    { id: "claims", title: "Source claims recorded", description: "The release claims have a quoted excerpt.", status },
    { id: "links", title: "Source links present", description: "Each quote has a linked public source.", status },
    { id: "scope", title: "Release scope recorded", description: "The room identifies the release and source under review.", status },
    { id: "sentry", title: "Sentry Release Health", description: "Checks whether the demo incident is blocking the release.", status },
  ];
}

export function transition(room: Room, action: Action, at: string, id: string): Room {
  const next = structuredClone(room);
  const record = (label: string, step?: Step) => {
    if (step) next.step = step;
    next.events.push({ id, at, label, ...(step ? { step } : {}) });
  };
  const sentry = next.checks.find(check => check.id === "sentry")!;
  switch (action.kind) {
    case "run":
      if (room.step !== "pending") throw new Error("Only a pending room can start checks.");
      for (const check of next.checks) check.status = "running";
      record("Release checks started", "running");
      break;
    case "trigger":
      if (room.step !== "running" && room.step !== "verified") throw new Error("Start checks before triggering an incident.");
      for (const check of next.checks) if (check.id !== "sentry") check.status = "verified";
      sentry.status = "failed";
      next.incident = action.incident;
      delete next.decision;
      record("Sentry fixture blocked the release", "failed");
      break;
    case "retry":
      if (room.step !== "failed") throw new Error("There is no failed check to retry.");
      sentry.status = "running";
      record("Only the failed Sentry check was retried", "retried");
      break;
    case "verify":
      if (room.step !== "retried") throw new Error("Retry the failed check before verifying.");
      sentry.status = "verified";
      if (next.incident) next.incident.status = "resolved";
      record("Sentry fixture recheck passed", "verified");
      break;
    case "assign": {
      const reviewer = action.reviewer.trim();
      if (!reviewer || reviewer.length > 80) throw new Error("Enter a reviewer name of 1–80 characters.");
      next.reviewer = reviewer;
      record(`Assigned to ${reviewer}`);
      break;
    }
    case "decide": {
      const note = action.note.trim();
      if (!note || note.length > 500) throw new Error("Enter a decision note of 1–500 characters.");
      if (action.status === "approve" && room.step !== "verified") throw new Error("Verify the checks before approving.");
      next.decision = { status: action.status, note, at };
      record(action.status === "approve" ? "Reviewer approved release" : "Reviewer put release on hold");
      break;
    }
  }
  return next;
}
