"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

export type Rig = { shoulder?: [number, number]; hand?: [number, number]; neck?: [number, number]; armW?: number };
const CHECKER = "repeating-conic-gradient(#d9d9d9 0% 25%, #f5f5f5 0% 50%) 50% / 16px 16px";
const STEPS = [
  { key: "neck", label: "1. Tap the middle of the neck (where the head joins the body)", color: "#38bdf8" },
  { key: "shoulder", label: "2. Tap the shoulder of the arm that should wave and point", color: "#facc15" },
  { key: "hand", label: "3. Tap the tip of that hand", color: "#f87171" },
] as const;

// One-time setup: the person taps three places on the model so the head can nod and the arm can wave and point.
export default function RigSetup({ url, rig }: { url: string; rig: Rig | null }) {
  const router = useRouter();
  const [pts, setPts] = useState<Rig>(rig ?? {});
  const [armW, setArmW] = useState(rig?.armW ?? 0.075);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const ref = useRef<HTMLImageElement>(null);
  const next = STEPS.find((s) => !pts[s.key]);
  const done = !next;

  function tap(e: React.MouseEvent<HTMLImageElement>) {
    if (!next) return;
    const r = e.currentTarget.getBoundingClientRect();
    const v: [number, number] = [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
    setPts({ ...pts, [next.key]: v });
    setMsg("");
  }

  async function save() {
    setBusy(true);
    const res = await fetch("/api/character/rig", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...pts, armW }) });
    setBusy(false);
    setMsg(res.ok ? "Saved. Your character will now wave, point and move his head in animated videos." : "Could not save. Try again.");
    router.refresh();
  }

  async function reset() {
    setBusy(true);
    await fetch("/api/character/rig", { method: "DELETE" });
    setBusy(false);
    setPts({});
    setMsg("Reset. The head is guessed and the arm stays still.");
    router.refresh();
  }

  return (
    <div className="mt-4 rounded-xl border border-ink-line p-4">
      <h3 className="font-display text-base font-bold">Make him move: wave, point and nod</h3>
      <p className="mt-1 max-w-[62ch] text-sm text-mist">
        Tap three places on your model once. The site cuts the head and one arm out of the picture so he can wave hello, point at things and react with his head. This is saved, you do not repeat it.
      </p>
      <p className="mt-2 text-sm font-semibold text-tally">{next ? next.label : "All set. Check the dots, then save."}</p>
      <div className="relative mt-2 inline-block rounded-xl border border-ink-line p-2" style={{ background: CHECKER }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={ref} src={url} alt="Tap the neck, shoulder and hand" onClick={tap} className="h-80 w-auto cursor-crosshair select-none object-contain" draggable={false} />
        {STEPS.map((s) => {
          const p = pts[s.key];
          return p ? <span key={s.key} className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-black" style={{ left: `calc(0.5rem + (100% - 1rem) * ${p[0]})`, top: `calc(0.5rem + (100% - 1rem) * ${p[1]})`, background: s.color }} /> : null;
        })}
      </div>
      <div className="mt-3 max-w-xs">
        <label htmlFor="armw" className="text-sm text-mist">Arm thickness</label>
        <input id="armw" type="range" min={0.04} max={0.15} step={0.005} value={armW} onChange={(e) => setArmW(Number(e.target.value))} className="w-full" />
      </div>
      <div className="mt-3 flex flex-wrap gap-3">
        <button onClick={save} disabled={busy || !done} className="btn-tally">{busy ? "Saving..." : "Save"}</button>
        <button onClick={() => { setPts({}); setMsg(""); }} disabled={busy} className="btn-ghost">Tap again</button>
        {rig && <button onClick={reset} disabled={busy} className="btn-ghost">Remove setup</button>}
      </div>
      {msg && <p role="status" className="mt-2 text-sm text-paper/85">{msg}</p>}
    </div>
  );
}
