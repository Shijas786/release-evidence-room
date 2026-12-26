"use client";

import { Check, Link2 } from "lucide-react";
import { useState } from "react";

export function CopyReceipt({ roomId }: { roomId: string }) {
  const [feedback, setFeedback] = useState("");
  return <div className="copy-wrap"><button className="button secondary" onClick={async () => {
    const link = new URL(`/receipt/${encodeURIComponent(roomId)}`, window.location.origin).href;
    try {
      await navigator.clipboard.writeText(link);
      setFeedback("Copied");
    } catch {
      setFeedback(link);
    }
  }}>{feedback === "Copied" ? <Check size={15} /> : <Link2 size={15} />}{feedback === "Copied" ? "Copied" : "Copy Receipt Link"}</button>
    {feedback && feedback !== "Copied" && <input className="copy-field" readOnly value={feedback} aria-label="Receipt permalink" onFocus={event => event.target.select()} />}</div>;
}
