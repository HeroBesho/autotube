"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import DrawingPreview from "@/components/DrawingPreview";
import FeedbackButtons from "@/components/FeedbackButtons";

type Shapes = Record<string, unknown>[];
export type SavedDrawing = { id: string; name: string; prompt: string | null; shapes: Shapes };

export default function TrainingBoard({ saved }: { saved: SavedDrawing[] }) {
  const router = useRouter();
  const [prompt, setPrompt] = useState("");
  const [fix, setFix] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [draft, setDraft] = useState<{ name: string; shapes: Shapes; prompt: string } | null>(null);
  const [name, setName] = useState("");

  async function draw(withFix = false) {
    if (prompt.trim().length < 2) return setErr("Describe what you want drawn.");
    setBusy(true); setErr("");
    try {
      const res = await fetch("/api/training/draw", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt, ...(withFix && draft ? { fix, previous: draft.shapes } : {}) }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "The AI could not draw that.");
      setDraft({ name: data.name, shapes: data.shapes, prompt });
      setName(data.name);
      setFix("");
    } catch (e) {
      const m = e instanceof Error ? e.message : "";
      setErr(/failed to fetch|networkerror|load failed/i.test(m) ? "The connection dropped before the AI finished (it was too slow). Press Draw again, or pick a faster model on the API keys tab." : m || "The AI could not draw that.");
    }
    setBusy(false);
  }

  async function keep(): Promise<boolean> {
    if (!draft) return false;
    const res = await fetch("/api/training/save", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: name || draft.name, prompt: draft.prompt, shapes: draft.shapes }) });
    if (!res.ok) { setErr((await res.json().catch(() => ({}))).error ?? "Could not save."); return false; }
    router.refresh();
    return true;
  }

  async function remove(id: string) {
    await fetch(`/api/training/save?id=${id}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <section className="panel p-6">
        <h2 className="font-display text-xl font-bold tracking-tight">Ask the AI to draw</h2>
        <p className="mt-1 max-w-[62ch] text-sm text-mist">Describe a thing and the AI draws it with smooth shapes. If it looks right, press Right and it is saved: the AI will use it in your videos whenever it fits. If it looks wrong, press Wrong and it goes to the fix list for the admin.</p>
        <label htmlFor="draw-prompt" className="mt-4 block text-sm font-medium">What should it draw?</label>
        <div className="mt-1 flex flex-wrap gap-2">
          <input id="draw-prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} onKeyDown={(e) => e.key === "Enter" && !busy && draw()} maxLength={300} placeholder="a golden trophy with a star, a pizza slice, a spaceship..." className="field min-w-[16rem] flex-1" />
          <button onClick={() => draw()} disabled={busy} className="btn-tally">{busy ? "Drawing..." : "Draw it"}</button>
        </div>
        {err && <p role="alert" className="mt-2 text-sm text-rose-300">{err}</p>}

        {draft && (
          <div className="mt-5 grid gap-5 md:grid-cols-[auto_1fr]">
            <DrawingPreview shapes={draft.shapes} />
            <div className="space-y-4">
              <div>
                <label htmlFor="draw-name" className="text-sm text-mist">Name (the AI uses this to place it)</label>
                <input id="draw-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} className="field mt-1 w-full max-w-xs" />
              </div>
              <FeedbackButtons key={draft.shapes.length + draft.name + draft.prompt} area="training" itemRef={name || draft.name} prompt={draft.prompt} payload={{ shapes: draft.shapes }} rightLabel="Right, save it" onRight={keep} />
              <div>
                <label htmlFor="draw-fix" className="text-sm text-mist">Almost? Ask for a change and the AI redraws it</label>
                <div className="mt-1 flex flex-wrap gap-2">
                  <input id="draw-fix" value={fix} onChange={(e) => setFix(e.target.value)} maxLength={300} placeholder="make it bigger, change the colour to blue..." className="field min-w-[14rem] flex-1" />
                  <button onClick={() => draw(true)} disabled={busy || !fix.trim()} className="btn-ghost">Redraw</button>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="panel p-6">
        <h2 className="font-display text-xl font-bold tracking-tight">Your saved drawings ({saved.length})</h2>
        <p className="mt-1 max-w-[62ch] text-sm text-mist">These are used in your videos automatically. Delete the ones you do not want.</p>
        {saved.length === 0 ? (
          <p className="mt-4 text-sm text-mist">Nothing saved yet.</p>
        ) : (
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {saved.map((d) => (
              <li key={d.id} className="rounded-xl border border-ink-line p-3">
                <DrawingPreview shapes={d.shapes} size={260} animate={false} label={d.name} />
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold">{d.name}</span>
                  <button onClick={() => remove(d.id)} className="btn-ghost px-3 py-1 text-xs">Delete</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
