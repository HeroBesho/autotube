"use client";

import { useState } from "react";
import type { CustomCategory } from "@/lib/story";

// Settings editor: add your own categories and the things inside them. They are saved and show up in the story form.
export default function CustomCategories({ initial }: { initial: CustomCategory[] }) {
  const [cats, setCats] = useState<CustomCategory[]>(initial);
  const [name, setName] = useState("");
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function persist(next: CustomCategory[]) {
    setCats(next);
    setBusy(true);
    setMsg("");
    const res = await fetch("/api/settings/categories", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ customCategories: next }) });
    setBusy(false);
    setMsg(res.ok ? "Saved." : "Could not save. Try again.");
  }

  function addCategory() {
    const n = name.trim();
    if (!n || cats.some((c) => c.name.toLowerCase() === n.toLowerCase())) return;
    setName("");
    void persist([...cats, { name: n, items: [] }]);
  }

  function addItems(i: number) {
    const parts = (drafts[i] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    if (!parts.length) return;
    setDrafts((d) => ({ ...d, [i]: "" }));
    void persist(cats.map((c, k) => (k === i ? { ...c, items: Array.from(new Set([...c.items, ...parts])) } : c)));
  }

  return (
    <div>
      <div className="flex gap-2">
        <input className="field" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addCategory())} placeholder="New category, e.g. Minecraft" aria-label="New category name" />
        <button type="button" onClick={addCategory} disabled={busy || !name.trim()} className="btn-tally shrink-0">Add category</button>
      </div>

      <div className="mt-4 space-y-4">
        {cats.map((c, i) => (
          <div key={c.name} className="rounded-xl border border-ink-line p-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">{c.name}</h3>
              <button type="button" onClick={() => void persist(cats.filter((_, k) => k !== i))} className="text-xs text-live underline underline-offset-2">Delete category</button>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {c.items.map((it) => (
                <span key={it} className="inline-flex items-center gap-1 rounded-full border border-ink-line px-3 py-1 text-xs">
                  {it}
                  <button type="button" aria-label={`Remove ${it}`} onClick={() => void persist(cats.map((x, k) => (k === i ? { ...x, items: x.items.filter((y) => y !== it) } : x)))} className="text-mist hover:text-live">×</button>
                </span>
              ))}
              {!c.items.length && <span className="text-xs text-mist">Nothing in it yet.</span>}
            </div>
            <div className="mt-2 flex gap-2">
              <input className="field" maxLength={300} value={drafts[i] ?? ""} onChange={(e) => setDrafts((d) => ({ ...d, [i]: e.target.value }))} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addItems(i))} placeholder="Add things, separated by commas" aria-label={`Add things to ${c.name}`} />
              <button type="button" onClick={() => addItems(i)} disabled={busy} className="btn-ghost shrink-0">Add</button>
            </div>
          </div>
        ))}
      </div>
      <p role="status" className="mt-2 text-xs text-tally">{msg}</p>
    </div>
  );
}
