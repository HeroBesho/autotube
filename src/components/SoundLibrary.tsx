"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { KIND_LABEL, LICENCE_LABEL, type SoundRow } from "@/lib/sounds";

export type Facets = { total: number; kinds: Record<string, number>; categories: Record<string, Record<string, number>>; licences: Record<string, number> };
export type BuildInfo = {
  requestedAt: string | null;
  status: { state: "running" | "done" | "failed"; startedAt: string; finishedAt?: string; generated?: number; openverse?: number; skipped?: number; notes?: string[] } | null;
};

const fmtTime = (s: number | null) => (s == null ? "" : s < 60 ? `${s.toFixed(s < 10 ? 1 : 0)} s` : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`);
const fmtSize = (b: number | null) => (b == null ? "" : b < 1024 * 1024 ? `${Math.round(b / 1024)} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);
const BADGE: Record<string, string> = {
  original: "border-emerald-400/40 text-emerald-300",
  cc0: "border-emerald-400/40 text-emerald-300",
  pdm: "border-emerald-400/40 text-emerald-300",
  by: "border-amber-400/50 text-amber-300",
};
const BADGE_TEXT: Record<string, string> = { original: "Original", cc0: "CC0", pdm: "Public domain", by: "CC BY" };

export default function SoundLibrary({ facets, notReady, isAdmin, build }: { facets: Facets; notReady: boolean; isAdmin: boolean; build: BuildInfo | null }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const [category, setCategory] = useState("");
  const [licence, setLicence] = useState("");
  const [fav, setFav] = useState(false);
  const [rows, setRows] = useState<SoundRow[]>([]);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [playing, setPlaying] = useState<string | null>(null);
  const [fetching, setFetching] = useState<string | null>(null);
  const [detail, setDetail] = useState<SoundRow | null>(null);
  const [copied, setCopied] = useState("");
  const audio = useRef<HTMLAudioElement | null>(null);
  const urlCache = useRef<Map<string, { url: string; at: number }>>(new Map());
  const seq = useRef(0);

  const load = useCallback(
    async (offset: number) => {
      const my = ++seq.current;
      setLoading(true);
      setErr("");
      const sp = new URLSearchParams({ offset: String(offset) });
      if (q.trim()) sp.set("q", q.trim());
      if (kind) sp.set("kind", kind);
      if (category) sp.set("category", category);
      if (licence) sp.set("licence", licence);
      if (fav) sp.set("fav", "1");
      try {
        const res = await fetch(`/api/sounds?${sp}`);
        const data = await res.json().catch(() => ({}));
        if (my !== seq.current) return;
        if (!res.ok) { setErr(data.error ?? "Could not load the library."); setRows([]); setMore(false); return; }
        setRows((prev) => (offset ? [...prev, ...data.sounds] : data.sounds));
        setMore(Boolean(data.more));
      } catch {
        if (my === seq.current) setErr("Could not reach the server. Check your connection.");
      } finally {
        if (my === seq.current) setLoading(false);
      }
    },
    [q, kind, category, licence, fav]
  );

  // a new search starts when the words stop changing for a moment
  useEffect(() => {
    const t = setTimeout(() => void load(0), q ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  useEffect(() => () => { audio.current?.pause(); }, []);

  async function link(id: string, download: boolean): Promise<string | null> {
    const key = `${id}:${download ? "d" : "p"}`;
    const hit = urlCache.current.get(key);
    if (hit && Date.now() - hit.at < 50 * 60 * 1000) return hit.url;
    const res = await fetch(`/api/sounds/${id}${download ? "?download=1" : ""}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.url) { setErr(data.error ?? "This file is not available right now."); return null; }
    urlCache.current.set(key, { url: data.url, at: Date.now() });
    return data.url as string;
  }

  async function toggle(s: SoundRow) {
    if (playing === s.id) { audio.current?.pause(); setPlaying(null); return; }
    audio.current?.pause();
    setFetching(s.id);
    const url = await link(s.id, false);
    setFetching(null);
    if (!url) return;
    const a = audio.current ?? (audio.current = new Audio());
    a.src = url;
    a.onended = () => setPlaying((p) => (p === s.id ? null : p));
    a.onerror = () => { setPlaying(null); setErr("This sound could not be played."); };
    try { await a.play(); setPlaying(s.id); } catch { setPlaying(null); setErr("Your browser blocked playback. Press play again."); }
  }

  async function download(s: SoundRow) {
    const url = await link(s.id, true);
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function heart(s: SoundRow) {
    const on = !s.fav;
    setRows((r) => (fav && !on ? r.filter((x) => x.id !== s.id) : r.map((x) => (x.id === s.id ? { ...x, fav: on } : x))));
    const res = await fetch("/api/sounds/favorite", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: s.id, on }) });
    if (!res.ok) { setErr("Could not save your favourite."); void load(0); }
  }

  async function copy(text: string, what: string) {
    try { await navigator.clipboard.writeText(text); setCopied(what); setTimeout(() => setCopied(""), 1800); } catch { setErr("Copy is blocked here. Select the text and copy it by hand."); }
  }

  const cats = Object.entries(kind ? facets.categories[kind] ?? {} : Object.values(facets.categories).reduce<Record<string, number>>((acc, c) => { for (const [k, v] of Object.entries(c)) acc[k] = (acc[k] ?? 0) + v; return acc; }, {})).sort(([a], [b]) => a.localeCompare(b));
  const chip = (on: boolean) => `rounded-full border px-3 py-1.5 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-tally ${on ? "border-tally bg-tally/15 text-paper" : "border-ink-line text-mist hover:text-paper"}`;

  return (
    <div>
      <h1 className="font-display text-2xl font-bold tracking-tight">Sounds</h1>
      <p className="mt-2 max-w-2xl text-sm text-mist">
        Music, sound effects and ambience you can listen to and download. Every file shows its licence. Only licences that allow monetized videos are kept: original sounds made by AutoTube, CC0, public domain and CC BY (CC BY needs a credit line, which you can copy).
      </p>

      {isAdmin && <BuildCard build={build} onDone={() => router.refresh()} />}

      {notReady && <p role="alert" className="mt-4 text-sm text-amber-300">The sound library tables are missing. Run supabase/update-24-sound-library.sql in Supabase.</p>}
      {!notReady && facets.total === 0 && (
        <div className="panel mt-5 p-6 text-sm text-mist">
          The library is empty. {isAdmin ? "Press “Build / refresh library” above. The worker fills it the next time it runs." : "The owner still has to build it."}
        </div>
      )}

      {facets.total > 0 && (
        <>
          <div className="mt-5 flex flex-col gap-3">
            <label className="sr-only" htmlFor="sound-search">Search sounds</label>
            <input id="sound-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search: whoosh, happy, rain, boing…" className="field w-full max-w-xl" autoComplete="off" />
            <div className="flex flex-wrap gap-2" role="group" aria-label="Type">
              <button type="button" className={chip(kind === "")} onClick={() => { setKind(""); setCategory(""); }}>All ({facets.total})</button>
              {(["music", "sfx", "ambience"] as const).map((k) => (
                <button key={k} type="button" className={chip(kind === k)} aria-pressed={kind === k} onClick={() => { setKind(k); setCategory(""); }}>
                  {KIND_LABEL[k]} ({facets.kinds[k] ?? 0})
                </button>
              ))}
              <button type="button" className={chip(fav)} aria-pressed={fav} onClick={() => setFav((v) => !v)}>♥ Favourites</button>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap">
              <label className="min-w-0 text-xs text-mist">
                Category
                <select value={category} onChange={(e) => setCategory(e.target.value)} className="field mt-1 block w-full sm:min-w-[10rem]">
                  <option value="">All categories</option>
                  {cats.map(([c, n]) => (<option key={c} value={c}>{c} ({n})</option>))}
                </select>
              </label>
              <label className="min-w-0 text-xs text-mist">
                Licence
                <select value={licence} onChange={(e) => setLicence(e.target.value)} className="field mt-1 block w-full sm:min-w-[10rem]">
                  <option value="">Any allowed licence</option>
                  {Object.keys(LICENCE_LABEL).filter((l) => facets.licences[l]).map((l) => (<option key={l} value={l}>{LICENCE_LABEL[l]} ({facets.licences[l]})</option>))}
                </select>
              </label>
            </div>
          </div>

          {err && <p role="alert" className="mt-3 text-sm text-amber-300">{err}</p>}

          <ul className="mt-4 divide-y divide-ink-line rounded-2xl border border-ink-line bg-ink-raised" aria-live="polite">
            {rows.map((s) => (
              <li key={s.id} className="flex items-center gap-2 px-3 py-3 sm:gap-3 sm:px-4">
                <button type="button" onClick={() => void toggle(s)} aria-label={playing === s.id ? `Stop ${s.title}` : `Play ${s.title}`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-ink-line text-paper transition hover:border-tally focus-visible:outline focus-visible:outline-2 focus-visible:outline-tally">
                  {fetching === s.id ? <span className="text-xs">…</span> : playing === s.id ? (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5" y="4" width="5" height="16" rx="1" /><rect x="14" y="4" width="5" height="16" rx="1" /></svg>
                  ) : (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z" /></svg>
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 break-words text-sm font-semibold text-paper">{s.title}</p>
                  <p className="line-clamp-2 break-words text-xs text-mist">
                    {KIND_LABEL[s.kind]} · {s.category}
                    {s.duration_sec != null ? ` · ${fmtTime(s.duration_sec)}` : ""}
                    {s.bpm ? ` · ${s.bpm} BPM` : ""}
                    {s.creator && s.source !== "generated" ? ` · by ${s.creator}` : ""}
                  </p>
                </div>
                <button type="button" onClick={() => setDetail(s)} className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold ${BADGE[s.licence_code]}`} aria-label={`Licence for ${s.title}: ${LICENCE_LABEL[s.licence_code]}. Open details`}>
                  {BADGE_TEXT[s.licence_code]}
                </button>
                <button type="button" onClick={() => void heart(s)} aria-pressed={Boolean(s.fav)} aria-label={s.fav ? `Remove ${s.title} from favourites` : `Add ${s.title} to favourites`} className={`shrink-0 px-1 text-xl leading-none transition ${s.fav ? "text-rose-400" : "text-mist hover:text-paper"}`}>
                  {s.fav ? "♥" : "♡"}
                </button>
                <button type="button" onClick={() => void download(s)} aria-label={`Download ${s.title}`} className="btn-tally flex !h-11 !min-h-0 !w-11 shrink-0 items-center justify-center !rounded-full !p-0 sm:!w-auto sm:!px-4 sm:text-sm">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14" /></svg>
                  <span className="ml-2 hidden sm:inline">Download</span>
                </button>
              </li>
            ))}
            {!loading && rows.length === 0 && !err && <li className="px-4 py-6 text-sm text-mist">{fav ? "No favourites yet. Press ♡ on a sound to keep it here." : "Nothing matches. Try other words or clear a filter."}</li>}
            {loading && rows.length === 0 && <li className="px-4 py-6 text-sm text-mist">Loading…</li>}
          </ul>
          {more && (
            <button type="button" disabled={loading} onClick={() => void load(rows.length)} className="mt-4 rounded-full border border-ink-line px-5 py-2 text-sm font-semibold text-paper transition hover:border-tally">
              {loading ? "Loading…" : "Show more"}
            </button>
          )}
        </>
      )}

      {detail && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" onClick={() => setDetail(null)}>
          <div role="dialog" aria-modal="true" aria-label={`Licence for ${detail.title}`} onClick={(e) => e.stopPropagation()} className="max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-ink-line bg-ink-raised p-5 sm:rounded-3xl">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="break-words font-display text-lg font-bold">{detail.title}</h2>
                <p className="text-xs text-mist">{KIND_LABEL[detail.kind]} · {detail.category} · {detail.format.toUpperCase()}{detail.size_bytes ? ` · ${fmtSize(detail.size_bytes)}` : ""}</p>
              </div>
              <button type="button" onClick={() => setDetail(null)} className="shrink-0 rounded-full border border-ink-line px-3 py-1 text-sm text-mist hover:text-paper">Close</button>
            </div>
            <dl className="mt-4 space-y-3 text-sm">
              <div><dt className="text-xs font-semibold uppercase tracking-wide text-mist">Licence</dt><dd className="mt-0.5 text-paper">{detail.licence}</dd></div>
              <div><dt className="text-xs font-semibold uppercase tracking-wide text-mist">Monetized videos</dt><dd className="mt-0.5 text-paper">Allowed.{detail.licence_code === "by" ? " You must credit the creator (copy the line below into the video description)." : " No credit is needed."}</dd></div>
              <div><dt className="text-xs font-semibold uppercase tracking-wide text-mist">Made by</dt><dd className="mt-0.5 text-paper">{detail.creator ?? "Unknown"}{detail.source === "generated" ? "" : " (found through Openverse)"}</dd></div>
              {detail.licence_url && <div><dt className="text-xs font-semibold uppercase tracking-wide text-mist">Licence text</dt><dd className="mt-0.5 break-all"><a href={detail.licence_url} target="_blank" rel="noopener noreferrer" className="text-tally underline">{detail.licence_url}</a></dd></div>}
              {detail.source_url && <div><dt className="text-xs font-semibold uppercase tracking-wide text-mist">Original page</dt><dd className="mt-0.5 break-all"><a href={detail.source_url} target="_blank" rel="noopener noreferrer" className="text-tally underline">{detail.source_url}</a></dd></div>}
              {detail.attribution && (
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-mist">{detail.licence_code === "by" ? "Credit line" : "Note"}</dt>
                  <dd className="mt-0.5 break-words text-paper">{detail.attribution}</dd>
                  {detail.licence_code === "by" && <button type="button" onClick={() => void copy(detail.attribution!, "credit")} className="mt-2 rounded-full border border-ink-line px-3 py-1 text-xs font-semibold text-paper hover:border-tally">{copied === "credit" ? "Copied" : "Copy credit line"}</button>}
                </div>
              )}
            </dl>
            <p className="mt-4 text-xs text-mist">The licence was read from the source when the file was added. If a creator changes or withdraws a licence later, files you already used stay under the licence they had.</p>
          </div>
        </div>
      )}
    </div>
  );
}

function BuildCard({ build, onDone }: { build: BuildInfo | null; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const st = build?.status;
  async function go() {
    setBusy(true);
    setMsg("");
    const res = await fetch("/api/admin/sounds", { method: "POST" });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setMsg(data.error ?? "Could not ask for a build.");
    setMsg("Requested. The worker builds it the next time it runs (a few minutes), then reload this page.");
    onDone();
  }
  return (
    <div className="panel mt-5 p-4 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={go} disabled={busy || Boolean(build?.requestedAt)} className="btn-tally !px-4 !py-2 text-sm">
          {busy ? "Asking…" : build?.requestedAt ? "Waiting for the worker…" : "Build / refresh library"}
        </button>
        <span className="text-xs text-mist">Owner only. Adds the missing built-in sounds and CC0 / public-domain / CC BY recordings from Openverse. Nothing is ever deleted.</span>
      </div>
      {msg && <p role="status" className="mt-2 text-xs text-mist">{msg}</p>}
      {st && (
        <p className="mt-2 text-xs text-mist">
          Last build: <span className="font-semibold text-paper">{st.state === "running" ? "running" : st.state === "done" ? "finished" : "failed"}</span>
          {st.finishedAt ? ` at ${new Date(st.finishedAt).toLocaleString()}` : ` since ${new Date(st.startedAt).toLocaleString()}`}
          {st.generated != null ? ` · ${st.generated} built-in added` : ""}
          {st.openverse != null ? ` · ${st.openverse} from Openverse added, ${st.skipped ?? 0} skipped (wrong licence or too big)` : ""}
          {st.notes?.length ? ` · ${st.notes.slice(0, 3).join(" ")}` : ""}
        </p>
      )}
    </div>
  );
}
