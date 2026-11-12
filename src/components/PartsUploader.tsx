"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { cutout } from "@/lib/cutout";

export type Part = { id: string; key: string; url: string };
const CHECKER = "repeating-conic-gradient(#d9d9d9 0% 25%, #f5f5f5 0% 50%) 50% / 12px 12px";
const SLOTS = [
  { key: "head", label: "Head", need: true, hint: "The whole head, facing forward. The head turns around the bottom of it." },
  { key: "body", label: "Chest / body", need: true, hint: "Chest and belly, without head and arms." },
  { key: "arm", label: "Arm", need: false, hint: "One arm hanging straight down, shoulder at the top. This is the arm that waves and points. The other arm is the same one flipped." },
  { key: "hand", label: "Hand", need: false, hint: "Optional: a hand, fingers pointing down. It is attached to the end of the arm." },
  { key: "legs", label: "Legs", need: false, hint: "Optional: legs and feet, under the chest." },
] as const;

// Upload the character as separate pieces; the website assembles a puppet that nods, waves and points.
export default function PartsUploader({ parts }: { parts: Part[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");

  async function upload(key: string, file: File | null) {
    if (!file) return;
    setBusy(key); setMsg("");
    try {
      const { canvas } = await cutout(file, 28, 900);
      const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, "image/png"));
      if (!blob) throw new Error("That image could not be read.");
      const form = new FormData();
      form.append("name", `__part_${key}`);
      form.append("description", `character part: ${key}`);
      form.append("image", blob, `${key}.png`);
      const res = await fetch("/api/emotes", { method: "POST", body: form });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Could not save it.");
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

  const have = (k: string) => parts.find((p) => p.key === k);
  const ready = have("head") && have("body");
  return (
    <div className="mt-6 rounded-xl border border-ink-line p-4">
      <h3 className="font-display text-lg font-bold tracking-tight">Build the character from separate pieces</h3>
      <p className="mt-1 max-w-[62ch] text-sm text-mist">Upload the head and the chest (at least), and an arm, a hand and legs if you have them. White backgrounds are removed. The pieces are joined for you, the head nods and turns, and the arm waves and points. {ready ? "Animated videos use these pieces instead of the full-body picture." : "Add a head and a chest to use this."}</p>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {SLOTS.map((s) => {
          const p = have(s.key);
          return (
            <li key={s.key} className="rounded-xl border border-ink-line p-3">
              <p className="text-sm font-semibold">{s.label}{s.need ? " *" : ""}</p>
              <div className="mt-2 flex h-24 items-center justify-center rounded-lg" style={{ background: CHECKER }}>
                {p ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={`${p.url}?v=1`} alt={s.label} className="max-h-full max-w-full object-contain" /> : <span className="text-xs text-neutral-600">empty</span>}
              </div>
              <p className="mt-2 text-xs text-mist">{s.hint}</p>
              <input type="file" accept="image/*" aria-label={`Upload ${s.label}`} disabled={!!busy} onChange={(e) => upload(s.key, e.target.files?.[0] ?? null)} className="field mt-2 w-full text-xs" />
              {p && <button onClick={() => remove(p.id)} disabled={!!busy} className="btn-ghost mt-2 px-3 py-1 text-xs">Remove</button>}
              {busy === s.key && <p className="mt-1 text-xs text-mist">Saving...</p>}
            </li>
          );
        })}
      </ul>
      {msg && <p role="alert" className="mt-3 text-sm text-rose-300">{msg}</p>}
    </div>
  );
}
