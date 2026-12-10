"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export type EditScene = {
  from: number; narration: string; emote: string; action: string; mark: string | null; subject: string | null; prompt: string; text: string; outro: boolean;
};

const EMOTES = ["neutral", "happy", "excited", "laughing", "sad", "angry", "shocked", "scared", "confused", "thinking", "love", "proud", "sleepy", "cool", "nervous"];
const ACTIONS = ["none", "enter", "wave", "point", "present", "kick", "throw", "hold", "pet", "jump", "no"];
const MARK_LABEL: Record<string, string> = { "": "No mark", x: "Red X (wrong)", circle: "Red circle", arrow: "Red arrow" };

export default function ScriptEditor({ id, title: t0, description: d0, initial }: { id: string; title: string; description: string; initial: EditScene[] }) {
  const router = useRouter();
  const [title, setTitle] = useState(t0);
  const [description, setDescription] = useState(d0);
  const [scenes, setScenes] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const set = (i: number, patch: Partial<EditScene>) => setScenes((all) => all.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  const move = (i: number, d: number) =>
    setScenes((all) => {
      const j = i + d;
      if (j < 0 || j >= all.length) return all;
      const next = [...all];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  async function save(approve: boolean) {
    setBusy(true);
    setMsg(null);
    const res = await fetch(`/api/videos/${id}/plan`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title, description, approve,
        scenes: scenes.map((s) => ({ from: s.from, narration: s.narration, emote: s.emote, action: s.action, mark: s.mark, subject: s.subject, prompt: s.prompt, text: s.text })),
      }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setMsg({ ok: false, text: data.error ?? "Could not save." });
    if (approve) {
      router.push("/studio/library");
      router.refresh();
    } else setMsg({ ok: true, text: "Saved." });
  }

  return (
    <div className="space-y-4">
      <div className="panel space-y-3 p-5">
        <label className="block text-sm font-medium">Title</label>
        <input className="field" maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} />
        <label className="block text-sm font-medium">Description</label>
        <textarea className="field" rows={3} maxLength={4000} value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>

      {scenes.map((s, i) => (
        <div key={s.from} className="panel space-y-3 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">Scene {i + 1}</h3>
            {s.outro && <span className="rounded-full bg-ink-line px-2.5 py-0.5 text-xs">Like and subscribe</span>}
            <span className="ml-auto flex gap-2">
              <button type="button" className="btn-ghost" disabled={i === 0} onClick={() => move(i, -1)}>Up</button>
              <button type="button" className="btn-ghost" disabled={i === scenes.length - 1} onClick={() => move(i, 1)}>Down</button>
              <button type="button" className="btn-ghost" disabled={scenes.length <= 3 || s.outro} onClick={() => setScenes((all) => all.filter((_, k) => k !== i))}>Remove</button>
            </span>
          </div>
          <label className="block text-sm text-mist">What he says</label>
          <textarea className="field" rows={2} maxLength={400} value={s.narration} onChange={(e) => set(i, { narration: e.target.value })} />
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-sm text-mist">Feeling
              <select className="field mt-1" value={s.emote} onChange={(e) => set(i, { emote: e.target.value })}>
                {EMOTES.map((x) => <option key={x}>{x}</option>)}
              </select>
            </label>
            <label className="text-sm text-mist">Action
              <select className="field mt-1" value={s.action} onChange={(e) => set(i, { action: e.target.value })}>
                {ACTIONS.map((x) => <option key={x}>{x}</option>)}
              </select>
            </label>
            <label className="text-sm text-mist">Mark on screen
              <select className="field mt-1" value={s.mark ?? ""} onChange={(e) => set(i, { mark: e.target.value || null })}>
                {Object.entries(MARK_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
          </div>
          {!s.outro && (
            <>
              <label className="block text-sm text-mist">The picture that pops in (draw this)</label>
              <input className="field" maxLength={160} value={s.subject ?? ""} onChange={(e) => set(i, { subject: e.target.value || null })} placeholder="for example: planet Earth with a long wall winding across it" />
              <label className="block text-sm text-mist">The backdrop behind it</label>
              <input className="field" maxLength={400} value={s.prompt} onChange={(e) => set(i, { prompt: e.target.value })} />
            </>
          )}
        </div>
      ))}

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-primary" disabled={busy} onClick={() => save(true)}>{busy ? "Saving..." : "Make the video"}</button>
        <button type="button" className="btn-ghost" disabled={busy} onClick={() => save(false)}>Save changes</button>
        <p role="status" className={`text-sm ${msg?.ok ? "text-tally" : "text-live"}`}>{msg?.text}</p>
      </div>
    </div>
  );
}
