"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import PartsUploader, { type Part } from "./PartsUploader";
import EmoteStudio, { type Face } from "./EmoteStudio";
import { cleanCanvas, cutout } from "@/lib/cutout";
import RigSetup, { type Rig } from "@/components/RigSetup";

type Emote = { id: string; name: string; url: string; description: string };
type Track = { id: string; name: string };
type Draft = { key: string; file: File; name: string; description: string; url: string; blob: Blob | null };

const CHECKER = "repeating-conic-gradient(#d9d9d9 0% 25%, #f5f5f5 0% 50%) 50% / 16px 16px";

type Background = { id: string; name: string; url: string };

type Model = { id: string; url: string };

export default function CharacterManager({ emotes: emotesAll, tracks: tracksAll, backgrounds: backgroundsAll, model: modelAll, parts, faces, rig }: { emotes: Emote[]; tracks: Track[]; backgrounds: Background[]; model: Model | null; parts: Part[]; faces: Face[]; rig?: Rig | null }) {
  const router = useRouter();
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [tol, setTol] = useState(28);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [trackMsg, setTrackMsg] = useState("");
  const [trackBusy, setTrackBusy] = useState(false);
  const trackName = useRef<HTMLInputElement>(null);
  const [bgMsg, setBgMsg] = useState("");
  const [bgBusy, setBgBusy] = useState(false);
  const [modelMsg, setModelMsg] = useState("");
  const [modelBusy, setModelBusy] = useState(false);
  // Deleted items disappear at once; the server catches up in the background and the item comes back if it refuses.
  const [gone, setGone] = useState<Set<string>>(new Set());
  const hide = (id: string, on: boolean) =>
    setGone((g) => {
      const n = new Set(g);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });
  const emotes = emotesAll.filter((e) => !gone.has(e.id));
  const tracks = tracksAll.filter((t) => !gone.has(t.id));
  const backgrounds = backgroundsAll.filter((b) => !gone.has(b.id));
  const model = modelAll && !gone.has(modelAll.id) ? modelAll : null;
  async function remove(url: string, id: string) {
    hide(id, true);
    try {
      const res = await fetch(url, { method: "DELETE" });
      if (!res.ok) throw new Error();
      router.refresh();
    } catch {
      hide(id, false);
      setMsg("Could not delete it. Try again.");
    }
  }

  async function build(files: File[], tolerance: number, keep?: Draft[]) {
    const out: Draft[] = [];
    for (const f of files) {
      try {
        const { canvas } = await cutout(f, tolerance);
        const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, "image/png"));
        const old = keep?.find((d) => d.file === f);
        out.push({
          key: old?.key ?? crypto.randomUUID(),
          file: f,
          name: old?.name ?? f.name.replace(/\.[^.]+$/, "").toLowerCase().replace(/[^a-z0-9 _-]/g, " ").trim().slice(0, 30),
          description: old?.description ?? "",
          url: blob ? URL.createObjectURL(blob) : "",
          blob,
        });
      } catch {
        setMsg(`${f.name} could not be read.`);
      }
    }
    return out;
  }

  async function pick(list: FileList | null) {
    if (!list?.length) return;
    setMsg("");
    const next = await build(Array.from(list).filter((f) => f.type.startsWith("image/")), tol);
    setDrafts((d) => [...d, ...next]);
  }

  async function retune(v: number) {
    setTol(v);
    setDrafts(await build(drafts.map((d) => d.file), v, drafts));
  }

  async function saveAll() {
    setBusy(true);
    setMsg("");
    let saved = 0;
    for (const d of drafts) {
      if (!d.blob || !d.name.trim()) continue;
      const form = new FormData();
      form.append("name", d.name);
      form.append("description", d.description);
      form.append("image", d.blob, "emote.png");
      const res = await fetch("/api/emotes", { method: "POST", body: form });
      if (res.ok) saved++;
      else {
        const data = await res.json().catch(() => ({}));
        setMsg(data.error ?? "One emote could not be saved.");
        break;
      }
    }
    setBusy(false);
    if (saved) {
      setDrafts([]);
      setMsg(`${saved} emote${saved > 1 ? "s" : ""} saved.`);
      router.refresh();
    }
  }

  async function saveDescription(id: string, description: string) {
    const res = await fetch(`/api/emotes/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ description }) });
    if (!res.ok) setMsg((await res.json().catch(() => ({}))).error ?? "Could not save the note.");
  }

  // Cleans stray lines and specks out of emotes saved earlier, and replaces the picture.
  async function cleanEmotes(list: Emote[]) {
    setBusy(true);
    setMsg("");
    let done = 0;
    for (const e of list) {
      try {
        const img = await new Promise<HTMLImageElement>((ok, bad) => {
          const i = new Image();
          i.crossOrigin = "anonymous";
          i.onload = () => ok(i);
          i.onerror = () => bad(new Error("load"));
          i.src = `${e.url}?v=${Date.now()}`;
        });
        const c = document.createElement("canvas");
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        c.getContext("2d")!.drawImage(img, 0, 0);
        const cleaned = cleanCanvas(c);
        const blob: Blob | null = await new Promise((r) => cleaned.toBlob(r, "image/png"));
        if (!blob) continue;
        const form = new FormData();
        form.append("image", blob, "emote.png");
        const res = await fetch(`/api/emotes/${e.id}`, { method: "PUT", body: form });
        if (res.ok) done++;
      } catch {
        /* skipped: this one could not be read */
      }
    }
    setBusy(false);
    setMsg(done ? `Cleaned ${done} emote${done > 1 ? "s" : ""}.` : "Nothing could be cleaned.");
    router.refresh();
  }

  // The full-body model used by animated videos: the white is removed, then it is saved under a special name.
  async function addModel(file: File | null) {
    if (!file) return;
    setModelMsg("");
    setModelBusy(true);
    try {
      const { canvas } = await cutout(file, tol, 1300);
      const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, "image/png"));
      if (!blob) throw new Error("That image could not be read.");
      const form = new FormData();
      form.append("name", "__model");
      form.append("description", "full body model");
      form.append("image", blob, "model.png");
      const res = await fetch("/api/emotes", { method: "POST", body: form });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Could not save the model.");
      await fetch("/api/character/rig", { method: "DELETE" }).catch(() => null);
      setModelMsg("Model saved. Tap the neck, shoulder and hand below to make him wave and point.");
      router.refresh();
    } catch (e) {
      setModelMsg(e instanceof Error ? e.message : "Could not save the model.");
    }
    setModelBusy(false);
  }

  function removeEmote(id: string) {
    void remove(`/api/emotes/${id}`, id);
  }

  async function addTrack(file: File | null) {
    if (!file) return;
    setTrackMsg("");
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (file.size > 25 * 1024 * 1024) return setTrackMsg("Keep the file under 25 MB.");
    setTrackBusy(true);
    try {
      const start = await fetch("/api/music/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ext }) });
      const s = await start.json();
      if (!start.ok) throw new Error(s.error);
      const up = await createClient().storage.from("music").uploadToSignedUrl(s.path, s.token, file);
      if (up.error) throw new Error("The upload failed. Try again.");
      const name = (trackName.current?.value || file.name.replace(/\.[^.]+$/, "")).slice(0, 40);
      const reg = await fetch("/api/music", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: s.path, name }) });
      if (!reg.ok) throw new Error((await reg.json()).error);
      if (trackName.current) trackName.current.value = "";
      setTrackMsg("Track added.");
      router.refresh();
    } catch (e) {
      setTrackMsg(e instanceof Error ? e.message : "Could not add the track.");
    }
    setTrackBusy(false);
  }

  // Shrinks a background photo to a JPEG that fits the video, then saves it.
  async function addBackground(file: File | null) {
    if (!file) return;
    setBgMsg("");
    setBgBusy(true);
    try {
      const url = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((ok, bad) => {
        const i = new Image();
        i.onload = () => ok(i);
        i.onerror = () => bad(new Error("That image could not be read."));
        i.src = url;
      });
      URL.revokeObjectURL(url);
      const k = Math.min(1, 1920 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * k);
      c.height = Math.round(img.naturalHeight * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      const blob: Blob | null = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
      if (!blob) throw new Error("That image could not be saved.");
      const form = new FormData();
      form.append("name", file.name.replace(/\.[^.]+$/, ""));
      form.append("image", blob, "background.jpg");
      const res = await fetch("/api/backgrounds", { method: "POST", body: form });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Could not save the background.");
      setBgMsg("Background added.");
      router.refresh();
    } catch (e) {
      setBgMsg(e instanceof Error ? e.message : "Could not add the background.");
    }
    setBgBusy(false);
  }

  function removeBackground(id: string) {
    void remove(`/api/backgrounds/${id}`, id);
  }

  function removeTrack(id: string) {
    void remove(`/api/music/${id}`, id);
  }

  return (
    <div className="space-y-6">
      <section className="panel p-6">
        <h2 className="font-display text-xl font-bold tracking-tight">Full-body model (for animated videos)</h2>
        <p className="mt-1 max-w-[62ch] text-sm text-mist">
          Upload one picture of your whole character on a white background. In animated videos the site makes all the emotions from it by itself: bouncing, shaking, tilting and squashing, plus little drawn marks like hearts, sweat and question marks. Your character is never redrawn, so it always looks like you made it.
        </p>
        {model && (
          <div className="mt-4 flex items-end gap-4">
            <div className="h-48 rounded-xl border border-ink-line p-2" style={{ background: CHECKER }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={model.url} alt="Your full-body model" className="h-full w-auto object-contain" />
            </div>
            <button onClick={() => removeEmote(model.id)} className="btn-ghost">Remove</button>
          </div>
        )}
        {model && !parts.some((p) => p.key === "head") && <RigSetup key={model.url} url={model.url} rig={rig ?? null} />}
        <PartsUploader parts={parts} modelUrl={model?.url ?? null} />
        <EmoteStudio headUrl={parts.find((p) => p.key === "head")?.url ?? null} faces={faces} />
        <div className="mt-4 rounded-xl border border-dashed border-ink-line p-4">
          <label htmlFor="model-file" className="text-sm font-semibold">{model ? "Replace the model" : "Upload the model"}</label>
          <input id="model-file" type="file" accept="image/*" disabled={modelBusy} onChange={(e) => addModel(e.target.files?.[0] ?? null)} className="field mt-1 w-full" />
          <p className="mt-1 text-xs text-mist">Feet at the bottom of the picture, head at the top, facing forward. Use the white removal strength slider in the emotes box below if a halo is left.</p>
          {modelMsg && <p className="mt-2 text-sm text-paper/85">{modelMsg}</p>}
        </div>
      </section>

      <section className="panel p-6">
        <h2 className="font-display text-xl font-bold tracking-tight">Your emotes</h2>
        <p className="mt-1 max-w-[62ch] text-sm text-mist">
          One picture per feeling. Give each a simple name like <em>happy</em>, <em>shocked</em>, <em>thinking</em> or <em>angry</em>, and write a short note on when to use it. The AI reads the names and
          notes and picks the right emote for each line. A white background is removed for you when you add a picture.
        </p>

        {emotes.length > 0 && (
          <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {emotes.map((e) => (
              <li key={e.id} className="rounded-xl border border-ink-line p-2 text-center">
                <div className="flex h-52 items-center justify-center rounded-lg" style={{ background: CHECKER }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={e.url} alt={e.name} className="max-h-52 max-w-full object-contain" />
                </div>
                <p className="mt-1 truncate text-xs font-semibold">{e.name}</p>
                <textarea
                  defaultValue={e.description}
                  rows={3}
                  maxLength={160}
                  aria-label={`When to use ${e.name}`}
                  placeholder="When to use it"
                  onBlur={(ev) => ev.target.value.trim() !== e.description && saveDescription(e.id, ev.target.value)}
                  className="field mt-1 w-full resize-none text-xs"
                />
                <button onClick={() => cleanEmotes([e])} disabled={busy} className="mr-3 text-xs underline underline-offset-2">
                  Clean up
                </button>
                <button onClick={() => removeEmote(e.id)} className="text-xs text-live underline underline-offset-2">
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )}
        {emotes.length > 1 && (
          <button onClick={() => cleanEmotes(emotes)} disabled={busy} className="btn-ghost mt-3">
            Clean up all emotes (removes stray lines and specks)
          </button>
        )}

        <div className="mt-5 rounded-xl border border-dashed border-ink-line p-4">
          <label htmlFor="emote-files" className="text-sm font-semibold">
            Add pictures (you can choose many at once)
          </label>
          <input id="emote-files" type="file" accept="image/*" multiple onChange={(e) => pick(e.target.files)} className="field mt-1 w-full" />

          {drafts.length > 0 && (
            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="tol" className="text-xs font-semibold">
                  White removal strength: {tol}
                </label>
                <input id="tol" type="range" min={4} max={80} value={tol} onChange={(e) => retune(Number(e.target.value))} className="w-full max-w-xs" />
                <p className="text-xs text-mist">If a grey halo is left around the character, move it right. If parts of the character disappear, move it left.</p>
              </div>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {drafts.map((d) => (
                  <li key={d.key} className="rounded-xl border border-ink-line p-2">
                    <div className="flex h-28 items-center justify-center rounded-lg" style={{ background: CHECKER }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {d.url && <img src={d.url} alt="" className="max-h-28 max-w-full object-contain" />}
                    </div>
                    <input
                      value={d.name}
                      maxLength={30}
                      onChange={(e) => setDrafts((all) => all.map((x) => (x.key === d.key ? { ...x, name: e.target.value } : x)))}
                      placeholder="emote name"
                      className="field mt-2 w-full"
                    />
                    <textarea
                      value={d.description}
                      rows={3}
                      maxLength={160}
                      onChange={(e) => setDrafts((all) => all.map((x) => (x.key === d.key ? { ...x, description: e.target.value } : x)))}
                      placeholder="When to use it, for example: a surprising or scary fact"
                      className="field mt-1 w-full resize-none text-xs"
                    />
                    <button onClick={() => setDrafts((all) => all.filter((x) => x.key !== d.key))} className="mt-1 text-xs text-mist underline underline-offset-2">
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
              <button onClick={saveAll} disabled={busy} className="btn-tally">
                {busy ? "Saving..." : `Save ${drafts.length} emote${drafts.length > 1 ? "s" : ""}`}
              </button>
            </div>
          )}
          {msg && <p role="status" className="mt-3 text-sm text-paper/85">{msg}</p>}
        </div>
      </section>

      <section className="panel p-6">
        <h2 className="font-display text-xl font-bold tracking-tight">Your backgrounds</h2>
        <p className="mt-1 max-w-[62ch] text-sm text-mist">Upload a photo or picture to use as the background of your videos. Pick it on the Story tab.</p>
        {backgrounds.length > 0 && (
          <ul className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-4">
            {backgrounds.map((b) => (
              <li key={b.id} className="rounded-xl border border-ink-line p-2 text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={b.url} alt={b.name} className="h-24 w-full rounded-lg object-cover" />
                <p className="mt-1 truncate text-xs font-semibold">{b.name}</p>
                <button onClick={() => removeBackground(b.id)} className="text-xs text-live underline underline-offset-2">
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )}
        <input type="file" accept="image/*" disabled={bgBusy} onChange={(e) => addBackground(e.target.files?.[0] ?? null)} className="field mt-4 w-full max-w-md" />
        {bgMsg && <p role="status" className="mt-2 text-sm text-paper/85">{bgMsg}</p>}
      </section>

      <section className="panel p-6">
        <h2 className="font-display text-xl font-bold tracking-tight">Background music</h2>
        <p className="mt-1 max-w-[62ch] text-sm text-mist">
          Add tracks you are allowed to use, for example from the free YouTube Audio Library. When you make a video you can pick one, or let the AI choose. If you add none,
          a soft built-in sound is used.
        </p>
        {tracks.length > 0 && (
          <ul className="mt-3 divide-y divide-ink-line rounded-xl border border-ink-line">
            {tracks.map((t) => (
              <li key={t.id} className="flex items-center justify-between px-3 py-2 text-sm">
                <span className="truncate">{t.name}</span>
                <button onClick={() => removeTrack(t.id)} className="text-xs text-live underline underline-offset-2">
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <input ref={trackName} maxLength={40} placeholder="Track name (for example: calm piano)" className="field" />
          <input type="file" accept="audio/*" disabled={trackBusy} onChange={(e) => addTrack(e.target.files?.[0] ?? null)} className="field" />
        </div>
        {trackMsg && <p role="status" className="mt-2 text-sm text-paper/85">{trackMsg}</p>}
      </section>
    </div>
  );
}
