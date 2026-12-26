"use client";

import { ConvexProvider, ConvexReactClient, useQuery } from "convex/react";
import { Activity, ArrowDown, ArrowRight, ArrowUpRight, Check, ChevronDown, CircleAlert, CircleDot, Clock3, FileText, Globe2, ListChecks, RotateCcw, ScanLine, UserRound } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { roomApi } from "@/lib/convex-api";
import { steps, type Room } from "@/lib/model";
import { Header, IncidentDetails, Sources, time } from "./room-parts";
import { CopyReceipt } from "./copy-receipt";

const convex = process.env.NEXT_PUBLIC_CONVEX_URL ? new ConvexReactClient(process.env.NEXT_PUBLIC_CONVEX_URL) : null;
const defaultId = "checkout-v240";
type Props = { initialRooms: Room[]; initialId?: string };

export function RoomApp(props: Props) {
  return convex ? <ConvexProvider client={convex}><ReactiveWorkspace {...props} /></ConvexProvider> : <Workspace {...props} />;
}

function ReactiveWorkspace(props: Props) {
  const liveRooms = useQuery(roomApi.list, {});
  return <Workspace {...props} liveRooms={liveRooms} />;
}

function Workspace({ initialRooms, initialId, liveRooms }: Props & { liveRooms?: Room[] }) {
  const [updates, setUpdates] = useState<Record<string, Room>>({});
  const [id, setId] = useState(initialId ?? defaultId);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const base = liveRooms ?? initialRooms;
  const rooms = Object.values(updates).filter(room => !base.some(item => item.id === room.id)).concat(
    base.map(room => {
      const saved = updates[room.id];
      return saved && (!liveRooms || saved.events.length > room.events.length) ? saved : room;
    }),
  );
  const room = rooms.find(item => item.id === id) ?? rooms.find(item => item.id === defaultId) ?? rooms[0];
  const live = room.source !== "SEEDED SAMPLE";
  const passed = room.checks.filter(check => check.status === "verified").length;

  function select(value: string) {
    setId(value);
    window.history.replaceState(null, "", `/?room=${encodeURIComponent(value)}`);
  }

  async function send(path: string, body: object, kind: string) {
    setBusy(kind);
    setError("");
    try {
      const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not save your change.");
      const updated = result.room as Room;
      setUpdates(map => ({ ...map, [updated.id]: updated }));
      if (kind === "scan") select(updated.id);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Something went wrong.");
    } finally {
      setBusy("");
    }
  }
  const act = (kind: string, fields: object = {}) => send(`/api/rooms/${encodeURIComponent(room.id)}/actions`, { kind, ...fields }, kind);
  const mainAction = {
    pending: { kind: "run", label: "Run Release Checks", icon: ArrowRight },
    running: { kind: "trigger", label: "Trigger Sentry Incident", icon: Activity },
    failed: { kind: "retry", label: "Retry Failed Check", icon: RotateCcw },
    retried: { kind: "verify", label: "Verify Retry", icon: Check },
    verified: { kind: "trigger", label: "Trigger Sentry Incident", icon: Activity },
  }[room.step];
  const MainIcon = mainAction.icon;

  return <><Header /><main className="workspace">
    <div className="page-intro">
      <div><div className="eyebrow mono"><span className="kicker-line" /> RELEASE ASSURANCE WORKSPACE</div>
      <h1>Release Evidence Room<span className="accent-period">.</span></h1>
      <p>Check the claims, inspect the failure, and leave a clear record of the release decision.</p></div>
      <a href="#receipt" className="text-link intro-link">Evidence receipt <ArrowDown size={15} /></a>
    </div>
    <section className="control-deck" aria-label="Choose a release or scan documentation">
      <div className="scenario-control"><label htmlFor="scenario" className="field-label mono">01 <span>/</span> SELECT A SCENARIO</label>
      <div className="select-wrap"><ListChecks size={17} /><select id="scenario" value={room.id} disabled={!!busy} onChange={event => { setError(""); select(event.target.value); }}>
        {rooms.map(item => <option key={item.id} value={item.id}>{item.release} — {item.title}</option>)}
      </select><ChevronDown size={16} className="select-arrow" /></div></div>
      <form className="scan-control" onSubmit={(event: FormEvent) => { event.preventDefault(); void send("/api/extract", { url }, "scan"); }}>
        <label htmlFor="docs-url" className="field-label mono">02 <span>/</span> SCAN PUBLIC DOCS URL</label>
        <div className="scan-row"><div className="url-field"><Globe2 size={16} /><input id="docs-url" value={url} onChange={event => setUrl(event.target.value)} placeholder="https://docs.convex.dev/home" type="url" required /></div>
        <button className="button primary scan-button" disabled={!!busy}><ScanLine size={17} />{busy === "scan" ? "Scanning…" : "Scan URL"}</button></div>
      </form>
    </section>
    {error && <p role="alert" className="error"><CircleAlert size={16} /> {error}</p>}
    <section className="room-hero" aria-label="Active release">
      <div><div className="room-tags"><span className="eyebrow mono"><span className="dot accent" /> ACTIVE RELEASE</span><span className="pill neutral">{room.release}</span><span className={`pill ${live ? "running" : "neutral"}`}>{live ? "LIVE DATA" : "SEEDED SAMPLE"}</span></div>
      <h2>{room.title}</h2><p>{room.description}</p></div>
      <button className="button primary" disabled={!!busy} onClick={() => void act(mainAction.kind)}><MainIcon size={16} />{busy === mainAction.kind ? "Working…" : mainAction.label}</button>
    </section>
    <section className="panel rail" aria-label="Progress rail">
      <div className="rail-head"><h2>Release progression</h2><span className="mono rail-zone"><Clock3 size={13} /> EVENT TIMES · UTC</span></div>
      <ol className="rail-grid">{steps.map((step, index) => {
        const event = room.events.findLast(item => item.step === step);
        return <li key={step} className={`rail-step ${room.step === step ? `current ${step}` : event ? "complete" : ""}`} aria-current={room.step === step ? "step" : undefined}>
          <span className="step-icon mono">{event && room.step !== step ? <Check size={15} /> : String(index + 1).padStart(2, "0")}</span>
          <span><strong>{step}</strong><small className="mono">{event ? time(event.at) : "—"}</small></span>
        </li>;
      })}</ol>
    </section>
    <div className="content-grid">
      <div className="column">
        <section className="panel"><div className="section-head"><div><span className="eyebrow mono">01 / VALIDATION</span><h2>Release checks</h2></div><span className="pill verified">{passed}/{room.checks.length} PASSING</span></div>
          <div className="check-list">{room.checks.map(check =>
            <div key={check.id} className="check-row"><span className={`check-icon ${check.status}`}>{check.status === "verified" ? <Check size={17} /> : check.status === "failed" ? <CircleAlert size={17} /> : <CircleDot size={16} />}</span>
            <div><h3>{check.title}</h3><p>{check.description}</p></div><span className={`pill ${check.status}`}>{check.status === "verified" ? "PASSING" : check.status}</span></div>
          )}</div>
          {room.incident && <div className="incident-inset"><IncidentDetails room={room} compact /></div>}
        </section>
        <section className="panel"><div className="section-head"><div><span className="eyebrow mono">02 / DOCUMENTATION</span><h2>Quoted evidence</h2></div><span className="pill neutral">{room.evidence.length} SOURCES</span></div><Sources room={room} /></section>
        <section className="panel"><div className="section-head"><div><span className="eyebrow mono">03 / AUDIT TRAIL</span><h2>Room activity</h2></div></div>
          <ol className="events">{room.events.slice().reverse().map(event => <li key={event.id}><time className="mono" dateTime={event.at}>{time(event.at)} UTC</time><span>{event.label}</span></li>)}</ol>
        </section>
      </div>
      <div className="column">
        <section className="panel reviewer"><div className="section-head"><div><span className="eyebrow mono">REVIEW DESK</span><h2>Reviewer actions</h2></div><UserRound size={20} className="muted" /></div>
          <ReviewForms key={room.id} room={room} busy={!!busy} act={act} />
        </section>
        <section className="panel receipt-card" id="receipt">
          <div className="section-head"><div><span className="eyebrow mono">SHAREABLE RECORD</span><h2>Evidence Receipt</h2></div><FileText size={20} className="muted" /></div>
          <div className="receipt-actions"><p>One permalink for the source quotes, incident state, and reviewer decision.</p><div><CopyReceipt roomId={room.id} key={room.id} /><Link className="text-link" href={`/receipt/${encodeURIComponent(room.id)}`}>Open Receipt <ArrowUpRight size={15} /></Link></div></div>
        </section>
      </div>
    </div>
    <footer className="workspace-foot"><span className="mono">RELEASE EVIDENCE ROOM / WEEK 02</span><span>Convex · Firecrawl · Sentry</span></footer>
  </main></>;
}

function ReviewForms({ room, busy, act }: { room: Room; busy: boolean; act: (kind: string, fields?: object) => Promise<void> }) {
  const [reviewer, setReviewer] = useState(room.reviewer);
  const [note, setNote] = useState(room.decision?.note ?? "");
  return <>
    <form className="review-action" onSubmit={event => { event.preventDefault(); void act("assign", { reviewer }); }}>
      <h3><span className="action-number mono">01</span> Assign reviewer</h3><p>{room.reviewer ? `Assigned to ${room.reviewer}.` : "Name the person making the ship decision."}</p>
      <div className="assign-row"><input aria-label="Reviewer name" placeholder="Reviewer name" value={reviewer} onChange={event => setReviewer(event.target.value)} maxLength={80} required /><button className="button secondary" disabled={busy}>Assign</button></div>
    </form>
    <div className="review-action">
      <h3><span className="action-number mono">02</span> Retry check</h3><p>{room.step === "retried" ? "The failed check was retried. Record the result now." : "Recheck the failed item without rerunning passing checks."}</p>
      <button className="button secondary" disabled={busy || !["failed", "retried"].includes(room.step)} onClick={() => void act(room.step === "retried" ? "verify" : "retry")}><RotateCcw size={15} />{room.step === "retried" ? "Verify Retry" : "Retry Check"}</button>
    </div>
    <form className="review-action" onSubmit={event => {
      event.preventDefault();
      const submitter = (event.nativeEvent as SubmitEvent).submitter;
      if (submitter instanceof HTMLButtonElement) void act("decide", { status: submitter.value, note });
    }}>
      <h3><span className="action-number mono">03</span> Sign off or hold</h3><p>{room.decision ? (room.decision.status === "approve" ? "Approved to ship." : "Release placed on hold.") : "Record why the release should ship or wait."}</p>
      <textarea aria-label="Decision note" placeholder="Decision note" value={note} onChange={event => setNote(event.target.value)} maxLength={500} required />
      <div className="decision-buttons"><button className="button primary" value="approve" disabled={busy || room.step !== "verified"}>Approve Release</button><button className="button secondary" value="hold" disabled={busy}>Hold Release</button></div>
      {room.step !== "verified" && <small className="review-hint">Verify the checks to enable approval.</small>}
    </form>
  </>;
}
