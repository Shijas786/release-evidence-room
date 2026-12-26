import { createHash } from "node:crypto";
import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";
import { notFound } from "next/navigation";
import { getRoom } from "@/lib/store";
import { Header, IncidentDetails, Sources } from "../../room-parts";
import { CopyReceipt } from "../../copy-receipt";

export const dynamic = "force-dynamic";

export default async function Receipt({ params }: { params: Promise<{ roomId: string }> }) {
  const room = await getRoom((await params).roomId);
  if (!room) notFound();
  const fingerprint = createHash("sha256").update(JSON.stringify({
    room: room.id, release: room.release, sources: room.evidence, incident: room.incident ?? null,
    reviewer: room.reviewer, decision: room.decision ?? null,
  })).digest("hex");
  return <><Header receipt /><main className="receipt-page">
    <Link className="back-link" href={`/?room=${encodeURIComponent(room.id)}`}><ArrowLeft size={16} /> Back to review workspace</Link>
    <div className="receipt-hero">
      <div><div className="eyebrow mono"><FileText size={15} /> RELEASE RECORD / {room.release}</div>
      <h1>Evidence Receipt</h1><p>{room.title}</p></div>
      <CopyReceipt roomId={room.id} />
    </div>
    <section className="panel receipt-section"><div className="section-head"><div><span className="eyebrow mono">01 / DOCUMENTATION</span><h2>Quoted Sources</h2></div><span className="pill neutral">{room.source}</span></div><Sources room={room} /></section>
    <section className="panel receipt-section"><div className="section-head"><div><span className="eyebrow mono">02 / TELEMETRY</span><h2>Sentry Incident State</h2></div></div><div className="receipt-inset"><IncidentDetails room={room} /></div></section>
    <section className="panel receipt-section">
      <div className="section-head"><div><span className="eyebrow mono">03 / HUMAN REVIEW</span><h2>Reviewer Decision</h2></div><span className={`pill ${room.decision?.status === "approve" ? "verified" : room.decision ? "failed" : "neutral"}`}>{room.decision?.status === "approve" ? "Approved" : room.decision ? "On hold" : "Not signed off"}</span></div>
      <div className="receipt-inset"><dl className="details decision-details">
        <div><dt>Reviewer</dt><dd>{room.reviewer || "Unassigned"}</dd></div>
        <div><dt>Rationale</dt><dd>{room.decision?.note || "No reviewer decision has been recorded."}</dd></div>
        <div><dt>Recorded (UTC)</dt><dd>{room.decision?.at ?? "—"}</dd></div>
        <div><dt>SHA-256 receipt fingerprint</dt><dd>{fingerprint}</dd></div>
      </dl></div>
    </section>
    <p className="receipt-foot mono">LIVE RECORD · This permalink reflects the room’s current state.</p>
  </main></>;
}
