"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { cutout } from "@/lib/cutout";

export type Face = { id: string; emotion: string; url: string };
const CHECKER = "repeating-conic-gradient(#d9d9d9 0% 25%, #f5f5f5 0% 50%) 50% / 12px 12px";
const BASE = ["happy", "excited", "laughing", "sad", "angry", "shocked", "scared", "confused", "thinking", "love", "proud", "sleepy", "cool", "nervous", "neutral"];

// 15 faces, then 15 "mouth open" copies (the mouth moves with the voice) and one blink (eyes closed).
const FEELINGS = [...BASE, "blink", ...BASE.map((f) => `${f}_open`)];
const label = (k: string) => (k === "blink" ? "blink (eyes closed)" : k.endsWith("_open") ? `${k.slice(0, -5)} - mouth open` : k);

const load = (src: string) =>
  new Promise<HTMLImageElement>((ok, bad) => {
    const i = new Image();
    i.crossOrigin = "anonymous";
    i.onload = () => ok(i);
    i.onerror = () => bad(new Error("The picture could not be loaded."));
    i.src = src;
  });

// A reference picture for the AI: the picture on a white background, small enough for it (under 512 px).
async function reference(src: string): Promise<{ blob: Blob; w: number; h: number }> {
  const img = await load(src);
  const k = Math.min(1, 480 / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(16, Math.round(img.naturalWidth * k)), h = Math.max(16, Math.round(img.naturalHeight * k));
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, w, h);
  g.drawImage(img, 0, 0, w, h);
  const blob: Blob | null = await new Promise((r) => c.toBlob(r, "image/png"));
  if (!blob) throw new Error("The picture could not be read.");
  return { blob, w, h };
}

// Ask the AI for a new face of the character, look at it, then save it or send it back to be fixed.
export default function EmoteStudio({ headUrl, faces }: { headUrl: string | null; faces: Face[] }) {
  const router = useRouter();
  // the picture the AI starts from: the saved base face for a "mouth open" copy, the calm face for a blink, otherwise the head
  const startFor = (key: string) => faces.find((f) => f.emotion === (key.endsWith("_open") ? key.slice(0, -5) : key === "blink" ? "neutral" : ""))?.url ?? headUrl!;
  const [queue, setQueue] = useState<{ key: string; raw: string; cut: string; canvas: HTMLCanvasElement }[]>([]);
  const [auto, setAuto] = useState(false);
  const [emotion, setEmotion] = useState("shocked");
  const [note, setNote] = useState("");
  const [fixNote, setFixNote] = useState("");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [shot, setShot] = useState<{ raw: string; cut: string; canvas: HTMLCanvasElement; w: number; h: number } | null>(null);

  async function ask(fix: boolean) {
    setMsg(""); setBusy("make");
    try {
      const ref = fix && shot ? await reference(shot.raw) : await reference(startFor(emotion));
      const base = fix && shot ? { w: shot.w, h: shot.h } : ref;
      const form = new FormData();
      form.append("image", ref.blob, "ref.png");
      form.append("emotion", emotion);
      form.append("note", fix ? fixNote : note);
      form.append("fix", fix ? "1" : "0");
      form.append("width", String(Math.min(1024, base.w * 2)));
      form.append("height", String(Math.min(1024, base.h * 2)));
      const res = await fetch("/api/training/emote", { method: "POST", body: form });
      const data = (await res.json().catch(() => ({}))) as { image?: string; error?: string };
      if (!res.ok || !data.image) throw new Error(data.error ?? "The AI could not make that face.");
      const blob = await (await fetch(data.image)).blob();
      const { canvas } = await cutout(new File([blob], "face.png", { type: blob.type || "image/png" }), 30, 900);
      setShot({ raw: data.image, cut: canvas.toDataURL("image/png"), canvas, w: ref.w, h: ref.h });
      if (fix) setFixNote("");
    } catch (e) { setMsg(e instanceof Error ? e.message : "Something went wrong."); }
    setBusy("");
  }

  async function save() {
    if (!shot) return;
    setBusy("save"); setMsg("");
    try {
      const blob: Blob | null = await new Promise((r) => shot.canvas.toBlob(r, "image/png"));
      if (!blob) throw new Error("The picture could not be read.");
      const form = new FormData();
      form.append("name", `__face_${emotion}`);
      form.append("description", `face: ${emotion}`);
      form.append("image", blob, `${emotion}.png`);
      const res = await fetch("/api/emotes", { method: "POST", body: form });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Could not save it.");
      setShot(null);
      router.refresh();
    } catch (e) { setMsg(e instanceof Error ? e.message : "Could not save it."); }
    setBusy("");
  }

  // Makes the next few missing faces one after another (a few at a time so the free daily quota lasts). Each one waits in a list for you to approve.
  async function makeMissing(count: number) {
    setMsg(""); setBusy("batch"); setAuto(true);
    const have = new Set([...faces.map((f) => f.emotion), ...queue.map((q) => q.key)]);
    const todo = FEELINGS.filter((k) => !have.has(k)).slice(0, count);
    if (!todo.length) setMsg("Every face is already made or waiting for your approval.");
    for (const key of todo) {
      try {
        const ref = await reference(startFor(key));
        const form = new FormData();
        form.append("image", ref.blob, "ref.png");
        form.append("emotion", key);
        form.append("note", "");
        form.append("fix", "0");
        form.append("width", String(Math.min(1024, ref.w * 2)));
        form.append("height", String(Math.min(1024, ref.h * 2)));
        const res = await fetch("/api/training/emote", { method: "POST", body: form });
        const data = (await res.json().catch(() => ({}))) as { image?: string; error?: string };
        if (!res.ok || !data.image) throw new Error(data.error ?? "The AI could not make that face.");
        const blob = await (await fetch(data.image)).blob();
        const { canvas } = await cutout(new File([blob], "face.png", { type: blob.type || "image/png" }), 30, 900);
        setQueue((q) => [...q, { key, raw: data.image!, cut: canvas.toDataURL("image/png"), canvas }]);
      } catch (e) {
        setMsg((e instanceof Error ? e.message : "Something went wrong.") + " Stopped here; continue later (the free quota refreshes daily).");
        break;
      }
    }
    setBusy(""); setAuto(false);
  }

  async function saveQueued(key: string) {
    const item = queue.find((q) => q.key === key);
    if (!item) return;
    setBusy(`q-${key}`); setMsg("");
    try {
      const blob: Blob | null = await new Promise((r) => item.canvas.toBlob(r, "image/png"));
      if (!blob) throw new Error("The picture could not be read.");
      const form = new FormData();
      form.append("name", `__face_${key}`);
      form.append("description", `face: ${key}`);
      form.append("image", blob, `${key}.png`);
      const res = await fetch("/api/emotes", { method: "POST", body: form });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Could not save it.");
      setQueue((q) => q.filter((x) => x.key !== key));
      router.refresh();
    } catch (e) { setMsg(e instanceof Error ? e.message : "Could not save it."); }
    setBusy("");
  }

  async function remove(id: string) {
    setBusy(id);
    await fetch(`/api/emotes/${id}`, { method: "DELETE" });
    setBusy("");
    router.refresh();
  }

  return (
    <div className="mt-6 rounded-xl border border-ink-line p-4">
      <h3 className="font-display text-lg font-bold tracking-tight">Emote studio: make your character&apos;s faces</h3>
      <p className="mt-1 max-w-[62ch] text-sm text-mist">
        Pick a feeling and the AI draws your character&apos;s head with that face. Look at the preview, then save it or tell the AI what to fix. In videos, the head changes to the face that matches each scene. Needs the head piece above and your Drawing AI (free, Cloudflare).
      </p>
      {!headUrl ? (
        <p className="mt-3 text-sm text-amber-300">Upload the head piece above first.</p>
      ) : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-[12rem_1fr_auto]">
            <label className="text-sm">
              <span className="font-semibold">Feeling</span>
              <select className="field mt-1 w-full" value={emotion} onChange={(e) => setEmotion(e.target.value)} disabled={!!busy}>
                {FEELINGS.map((f) => <option key={f} value={f}>{label(f)}{faces.some((x) => x.emotion === f) ? " (saved)" : ""}</option>)}
              </select>
            </label>
            <label className="text-sm">
              <span className="font-semibold">Details (optional)</span>
              <input className="field mt-1 w-full" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="for example: eyes very wide, mouth open like a big O" disabled={!!busy} />
            </label>
            <button onClick={() => ask(false)} disabled={!!busy} className="btn-primary self-end px-5 py-2">{busy === "make" ? "Drawing..." : "Make this face"}</button>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-ink-line p-3">
            <button onClick={() => makeMissing(4)} disabled={!!busy} className="btn-primary px-4 py-2">{auto ? "Drawing faces..." : "Make the next 4 missing faces"}</button>
            <span className="text-sm text-mist">{faces.length} of {FEELINGS.length} saved. Each new face waits below for you to approve. The mouth-open and blink faces make the face talk and blink in videos.</span>
          </div>
          {queue.length > 0 && (
            <ul className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {queue.map((q) => (
                <li key={q.key} className="rounded-xl border border-tally p-3">
                  <div className="flex h-44 items-center justify-center rounded-lg" style={{ background: CHECKER }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={q.cut} alt={q.key} className="max-h-44 max-w-full object-contain" />
                  </div>
                  <p className="mt-2 text-sm font-semibold">{label(q.key)}</p>
                  <div className="mt-1 flex gap-2">
                    <button onClick={() => saveQueued(q.key)} disabled={!!busy} className="btn-primary px-3 py-1 text-xs">Save</button>
                    <button onClick={() => setQueue((x) => x.filter((y) => y.key !== q.key))} disabled={!!busy} className="btn-ghost px-3 py-1 text-xs">Throw away</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {msg && <p role="alert" className="mt-3 text-sm text-rose-300">{msg}</p>}
          {shot && (
            <div className="mt-4 rounded-xl border border-ink-line p-3">
              <p className="text-sm font-semibold">Preview: {emotion}</p>
              <div className="mt-2 inline-block rounded-lg p-2" style={{ background: CHECKER }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={shot.cut} alt={`Preview of the ${emotion} face`} className="block max-h-80 max-w-full object-contain" />
              </div>
              <div className="mt-3 flex flex-wrap items-end gap-2">
                <button onClick={save} disabled={!!busy} className="btn-primary px-5 py-2">{busy === "save" ? "Saving..." : `Save as ${emotion}`}</button>
                <input className="field min-w-[14rem] flex-1" value={fixNote} maxLength={300} onChange={(e) => setFixNote(e.target.value)} placeholder="What should the AI fix? e.g. make the mouth smaller" disabled={!!busy} />
                <button onClick={() => ask(true)} disabled={!!busy || fixNote.trim().length < 3} className="btn-ghost px-4 py-2">Send to fix</button>
                <button onClick={() => setShot(null)} disabled={!!busy} className="btn-ghost px-4 py-2">Throw away</button>
              </div>
            </div>
          )}
        </>
      )}
      {faces.length > 0 && (
        <>
          <p className="mt-5 text-sm font-semibold">Saved faces</p>
          <ul className="mt-2 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {faces.map((f) => (
              <li key={f.id} className="rounded-xl border border-ink-line p-3">
                <div className="flex h-44 items-center justify-center rounded-lg" style={{ background: CHECKER }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.url} alt={f.emotion} className="max-h-44 max-w-full object-contain" />
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-sm font-semibold">{label(f.emotion)}</span>
                  <button onClick={() => remove(f.id)} disabled={!!busy} className="btn-ghost px-3 py-1 text-xs">Remove</button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
