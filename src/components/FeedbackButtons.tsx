"use client";

import { useState } from "react";

// Right / Wrong for anything the AI made. Right keeps it (the parent decides how), Wrong goes to the admin tab's Fix list.
export default function FeedbackButtons({
  area, itemRef, prompt, payload, onRight, rightLabel = "Right", size = "md",
}: { area: string; itemRef?: string; prompt?: string; payload?: unknown; onRight?: () => Promise<boolean | void> | boolean | void; rightLabel?: string; size?: "sm" | "md" }) {
  const [state, setState] = useState<"idle" | "wrong" | "doneRight" | "doneWrong">("idle");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const pad = size === "sm" ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm";

  // Both answers show their thank-you at once; if saving fails the buttons come back with a message.
  async function right() {
    setErr("");
    if (onRight) {
      setBusy(true);
      try {
        const ok = await onRight();
        if (ok === false) { setBusy(false); return; }
        setState("doneRight");
      } catch { setErr("Could not save."); }
      setBusy(false);
      return;
    }
    setState("doneRight");
    const res = await fetch("/api/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ area, verdict: "right", itemRef, prompt, payload }) }).catch(() => null);
    if (!res?.ok) { setState("idle"); setErr("Could not save."); }
  }
  async function wrong() {
    setErr("");
    setState("doneWrong");
    const res = await fetch("/api/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ area, verdict: "wrong", itemRef, prompt, payload, note }) }).catch(() => null);
    if (!res?.ok) {
      setState("wrong");
      setErr((await res?.json().catch(() => ({})))?.error ?? "Could not save.");
    }
  }

  if (state === "doneRight") return <p role="status" className="text-sm text-emerald-300">Saved for use.</p>;
  if (state === "doneWrong") return <p role="status" className="text-sm text-amber-300">Sent to the fix list. Thank you.</p>;
  return (
    <div>
      {state === "idle" ? (
        <div className="flex flex-wrap gap-2">
          <button onClick={right} disabled={busy} className={`rounded-lg border border-emerald-400/50 bg-emerald-500/10 font-semibold text-emerald-200 transition hover:bg-emerald-500/20 active:scale-95 ${pad}`}>✔ {rightLabel}</button>
          <button onClick={() => setState("wrong")} disabled={busy} className={`rounded-lg border border-rose-400/50 bg-rose-500/10 font-semibold text-rose-200 transition hover:bg-rose-500/20 active:scale-95 ${pad}`}>✖ Wrong</button>
        </div>
      ) : (
        <div className="max-w-md">
          <label htmlFor={`fb-${itemRef ?? area}`} className="text-sm text-mist">What is wrong? (optional)</label>
          <textarea id={`fb-${itemRef ?? area}`} value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={600} className="field mt-1 w-full" placeholder="For example: the car looks like a box" />
          <div className="mt-2 flex gap-2">
            <button onClick={wrong} disabled={busy} className="btn-tally">Send to fix list</button>
            <button onClick={() => setState("idle")} className="btn-ghost">Cancel</button>
          </div>
        </div>
      )}
      {err && <p role="alert" className="mt-1 text-sm text-rose-300">{err}</p>}
    </div>
  );
}
