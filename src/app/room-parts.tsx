import Link from "next/link";
import { Activity, ArrowUpRight, CircleCheck, FileText, Layers3 } from "lucide-react";
import type { Room } from "@/lib/model";

export const time = (value: string) => new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC",
}).format(new Date(value));

export function Header({ receipt = false }: { receipt?: boolean }) {
  return <header className="topbar">
    <Link href="/" className="brand"><span className="brand-mark"><Layers3 size={19} strokeWidth={2} /></span><span>Release<span className="brand-sep">/</span>Evidence</span></Link>
    <span className="header-mode"><span className="header-slash">/</span>{receipt ? "Evidence receipt" : "Review workspace"}</span>
    <div className="header-right"><span className="mono header-edition">BUILD BREAK / W02</span><span className="pill storage"><span className="dot" />{process.env.NEXT_PUBLIC_CONVEX_URL ? "CONVEX LIVE" : "LOCAL PERSISTED"}</span></div>
  </header>;
}

export function Sources({ room }: { room: Room }) {
  return room.evidence.length ? <div className="quote-list">{room.evidence.map(item =>
    <article className="quote" key={item.id}>
      <div className="quote-top"><span className="quote-title"><FileText size={15} />{item.title}</span><span className="pill neutral">{item.source}</span></div>
      <blockquote>“{item.quote}”</blockquote>
      <a href={item.url} target="_blank" rel="noreferrer" className="source-link mono">{item.url}<ArrowUpRight size={14} /></a>
    </article>)}</div> : <p className="empty">No source excerpts have been recorded.</p>;
}

export function IncidentDetails({ room, compact = false }: { room: Room; compact?: boolean }) {
  const incident = room.incident;
  if (!incident) return <p className="empty"><CircleCheck size={16} /> No Sentry incident recorded for this room.</p>;
  const delivery = { sample: "Seeded incident", local: "Local fixture", sent: "Sent to Sentry", unavailable: "Local fixture · Sentry delivery failed" }[incident.delivery];
  return <div className={`incident ${incident.status}`}>
    <div className="incident-heading"><Activity size={15} /><span className="mono">{incident.issueId}</span><span className={`pill ${incident.status === "resolved" ? "verified" : "failed"}`}>{incident.status}</span></div>
    <p>{incident.message}</p>
    <div className="incident-meta mono">{incident.occurrences} {incident.occurrences === 1 ? "occurrence" : "occurrences"} <span>·</span> {delivery}</div>
    {!compact && <dl className="details">
      <div><dt>Fingerprint</dt><dd>{incident.fingerprint}</dd></div>
      <div><dt>Event ID</dt><dd>{incident.eventId}</dd></div>
      <div><dt>Affected users</dt><dd>{incident.affectedUsers} fixture user{incident.affectedUsers === 1 ? "" : "s"}</dd></div>
      <div><dt>Stack frame</dt><dd>{incident.stackFrame}</dd></div>
      <div><dt>Last seen (UTC)</dt><dd>{incident.lastSeen}</dd></div>
    </dl>}
  </div>;
}
