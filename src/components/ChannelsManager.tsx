"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FAMILIES, type FamilyId } from "@/lib/families";

type Row = { id: string; name: string; niche: string | null; videos: number; published: number; families: FamilyId[]; views: number; likes: number; avg: number; best: { title: string; views: number } | null; last: string | null; autopilot: boolean; nextRun: string | null };
const ago = (iso: string | null) => { if (!iso) return "never"; const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000); return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`; };

export default function ChannelsManager({ rows: allRows, activeId, max }: { rows: Row[]; activeId: string; max: number }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<FamilyId[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  // Open, rename, about and delete show their result at once; the server catches up and the change is undone if it refuses.
  const [active, setActive] = useState(activeId);
  useEffect(() => setActive(activeId), [activeId]);
  const [gone, setGone] = useState<string[]>([]);
  const [edits, setEdits] = useState<Record<string, { name?: string; niche?: string | null }>>({});
  const rows = allRows.filter((r) => !gone.includes(r.id)).map((r) => ({ ...r, ...edits[r.id] }));

  async function quiet(url: string, method: string, body: unknown, undo: () => void) {
    setMsg("");
    const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).catch(() => null);
    if (!r?.ok) {
      undo();
      const j = (await r?.json().catch(() => ({}))) as { error?: string } | undefined;
      setMsg(j?.error ?? "Something went wrong.");
    } else router.refresh();
  }

  async function call(url: string, method: string, body?: unknown) {
    setBusy(true);
    setMsg("");
    const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).catch(() => null);
    const j = (await r?.json().catch(() => ({}))) as { error?: string };
    setBusy(false);
    if (!r?.ok) setMsg(j.error ?? "Something went wrong.");
    else router.refresh();
    return r?.ok ?? false;
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((c) => (
          <div key={c.id} className={`rounded-2xl border p-5 ${c.id === active ? "border-tally" : "border-ink-line"}`}>
            <div className="font-display text-lg font-extrabold">{c.name}</div>
            <div className="text-sm text-mist">{c.families.length ? c.families.map((f) => FAMILIES.find((x) => x.id === f)?.label).filter(Boolean).join(" · ") : c.niche || "No kind of videos chosen"}</div>
            <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
              {[["Published", c.published], ["Views", c.views], ["Likes", c.likes]].map(([k, v]) => (
                <div key={k as string} className="rounded-lg border border-ink-line px-2 py-2">
                  <dd className="font-display text-lg font-extrabold">{v}</dd>
                  <dt className="text-xs text-mist">{k}</dt>
                </div>
              ))}
            </dl>
            <ul className="mt-3 space-y-1 text-sm text-mist">
              <li>Average {c.avg} views per video · last upload {ago(c.last)}</li>
              {c.best && <li>Best video: {c.best.title} ({c.best.views} views)</li>}
              <li>Autopilot {c.autopilot ? `on${c.nextRun ? `, next video ${new Date(c.nextRun).toLocaleString()}` : ""}` : "off (turn it on in Studio while this channel is open)"}</li>
            </ul>
            <div className="mt-4 flex flex-wrap gap-2">
              {c.id === active ? (
                <span className="text-sm font-semibold text-tally">Working here</span>
              ) : (
                <button
                  onClick={() => {
                    const before = active;
                    setActive(c.id);
                    void quiet("/api/channels/select", "POST", { id: c.id }, () => setActive(before));
                  }}
                  className="rounded-lg border border-ink-line px-3 py-1 text-sm font-semibold"
                >
                  Open
                </button>
              )}
              <button
                onClick={() => {
                  const n = window.prompt("New channel name", c.name);
                  if (!n) return;
                  const before = edits[c.id];
                  setEdits((e) => ({ ...e, [c.id]: { ...e[c.id], name: n } }));
                  void quiet(`/api/channels/${c.id}`, "PATCH", { name: n }, () => setEdits((e) => ({ ...e, [c.id]: before ?? {} })));
                }}
                className="rounded-lg border border-ink-line px-3 py-1 text-sm"
              >
                Rename
              </button>
              <button
                onClick={() => {
                  const niche = window.prompt("What is this channel about? (for example: space facts, football, cat videos)", c.niche ?? "");
                  if (niche === null) return;
                  const audience = window.prompt("Who watches it? (optional, for example: teenagers who love games)", "");
                  const before = edits[c.id];
                  setEdits((e) => ({ ...e, [c.id]: { ...e[c.id], niche } }));
                  void quiet(`/api/channels/${c.id}`, "PATCH", { niche, ...(audience ? { audience } : {}) }, () => setEdits((e) => ({ ...e, [c.id]: before ?? {} })));
                }}
                className="rounded-lg border border-ink-line px-3 py-1 text-sm"
              >
                About
              </button>
              {rows.length > 1 && (
                <button
                  onClick={() => {
                    if (!window.confirm(`Delete "${c.name}" and everything in it?`)) return;
                    setGone((g) => [...g, c.id]);
                    void quiet(`/api/channels/${c.id}`, "DELETE", undefined, () => setGone((g) => g.filter((x) => x !== c.id)));
                  }}
                  className="rounded-lg border border-ink-line px-3 py-1 text-sm text-red-400"
                >
                  Delete
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      {rows.length < max ? (
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await call("/api/channels", "POST", { name, families: picked })) {
              setName("");
              setPicked([]);
            }
          }}
        >
          <div className="flex flex-wrap items-end gap-3">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Channel name" maxLength={40} required className="rounded-lg border border-ink-line bg-ink px-3 py-2" />
            <button disabled={busy} className="rounded-lg bg-tally px-4 py-2 font-semibold text-ink">
              {busy ? "Adding..." : "Add channel"}
            </button>
          </div>
          <fieldset>
            <legend className="text-sm text-mist">What will this channel make? (the niche is the one already set on your account)</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {FAMILIES.map((f) => {
                const on = picked.includes(f.id);
                return (
                  <label key={f.id} className={`cursor-pointer rounded-lg border px-3 py-2 text-sm transition ${on ? "border-tally bg-tally/10 text-tally" : "border-ink-line"}`}>
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={on}
                      onChange={() => setPicked((p) => (p.includes(f.id) ? p.filter((x) => x !== f.id) : [...p, f.id]))}
                    />
                    {f.label}
                  </label>
                );
              })}
            </div>
          </fieldset>
        </form>
      ) : (
        <p className="text-sm text-mist">Your plan allows {max} channel{max === 1 ? "" : "s"}. Upgrade your plan for more.</p>
      )}
      {msg && <p className="text-sm text-red-400">{msg}</p>}
    </div>
  );
}
