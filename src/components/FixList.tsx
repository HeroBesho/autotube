"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import DrawingPreview from "@/components/DrawingPreview";

export type FixItem = { id: string; area: string; verdict: string; item_ref: string | null; prompt: string | null; note: string | null; status: string; user_email: string | null; created_at: string; payload: { shapes?: Record<string, unknown>[]; image?: string; style?: string } | null };

// The admin's list of everything people pressed Wrong on, to fix whenever there is time.
export default function FixList({ items }: { items: FixItem[] }) {
  const router = useRouter();
  // Mark fixed / Reopen / Delete show at once; the server catches up and the change is undone if it fails.
  const [local, setLocal] = useState<Record<string, string | "deleted">>({});
  const [showFixed, setShowFixed] = useState(false);
  const shown = items.map((i) => ({ ...i, status: local[i.id] && local[i.id] !== "deleted" ? local[i.id] : i.status })).filter((i) => local[i.id] !== "deleted").filter((i) => (showFixed ? true : i.status === "open"));

  async function act(id: string, action: "fixed" | "reopen" | "delete") {
    setLocal((l) => ({ ...l, [id]: action === "delete" ? "deleted" : action === "fixed" ? "fixed" : "open" }));
    const res = await fetch("/api/admin/fixes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action }) }).catch(() => null);
    if (!res?.ok) {
      setLocal((l) => {
        const n = { ...l };
        delete n[id];
        return n;
      });
      return;
    }
    router.refresh();
  }

  return (
    <section className="panel mt-8 p-6" aria-labelledby="fixes-h">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="fixes-h" className="font-display text-xl font-bold tracking-tight">Fix list ({items.filter((i) => i.status === "open").length} open)</h2>
        <label className="flex items-center gap-2 text-sm text-mist"><input type="checkbox" checked={showFixed} onChange={(e) => setShowFixed(e.target.checked)} /> Show fixed ones</label>
      </div>
      <p className="mt-1 text-sm text-mist">Everything someone pressed Wrong on in the Training tab or the Library.</p>
      {shown.length === 0 ? (
        <p className="mt-4 text-sm text-mist">Nothing to fix.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {shown.map((i) => (
            <li key={i.id} className={`rounded-xl border p-4 ${i.status === "fixed" ? "border-emerald-400/30 opacity-70" : "border-rose-400/30"}`}>
              <div className="flex flex-wrap items-start gap-4">
                {i.payload?.shapes && i.payload.shapes.length > 0 && <div className="w-56 shrink-0"><DrawingPreview shapes={i.payload.shapes} size={224} animate={false} label="The drawing marked wrong" /></div>}
                {typeof i.payload?.image === "string" && i.payload.image.startsWith("data:image/") && (
                  <div className="w-56 shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={i.payload.image} alt="The painted picture marked wrong" className="w-full rounded-xl border border-ink-line" />
                  </div>
                )}
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-semibold">{i.area === "training" ? "Drawing" : "Video"}{i.item_ref ? `: ${i.item_ref}` : ""}</p>
                  {i.prompt && <p className="mt-1 text-mist">Asked for: {i.prompt}</p>}
                  {i.note && <p className="mt-1">Problem: {i.note}</p>}
                  <p className="mt-1 text-xs text-mist">{i.user_email ?? "unknown"} · {new Date(i.created_at).toLocaleString()}</p>
                </div>
                <div className="flex gap-2">
                  {i.status === "open" ? <button onClick={() => act(i.id, "fixed")} className="btn-tally px-3 py-1.5 text-xs">Mark fixed</button> : <button onClick={() => act(i.id, "reopen")} className="btn-ghost px-3 py-1.5 text-xs">Reopen</button>}
                  <button onClick={() => act(i.id, "delete")} className="btn-ghost px-3 py-1.5 text-xs">Delete</button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
