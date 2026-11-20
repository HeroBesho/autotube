"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { cutout } from "@/lib/cutout";
import { layoutParts, PART_KEYS, type Img, type Layout, type PartImgs, type PartKey } from "../../worker/parts-layout";

export type Part = { id: string; key: string; url: string };
const CHECKER = "repeating-conic-gradient(#d9d9d9 0% 25%, #f5f5f5 0% 50%) 50% / 12px 12px";
const SLOTS: { key: PartKey; label: string; need: boolean; hint: string }[] = [
  { key: "head", label: "Head", need: true, hint: "The whole head, facing forward. It nods and turns around the bottom of it." },
  { key: "body", label: "Chest / body", need: true, hint: "Chest and belly, without head and arms." },
  { key: "arm_l", label: "Left arm (shoulder)", need: false, hint: "The arm on the left of the picture, hanging down, shoulder at the top." },
  { key: "arm_r", label: "Right arm (shoulder)", need: false, hint: "The arm on the right of the picture. Skip it and the left arm is mirrored." },
  { key: "hand_l", label: "Left hand", need: false, hint: "Optional. Sticks to the end of the left arm and moves with it." },
  { key: "hand_r", label: "Right hand", need: false, hint: "Optional. Sticks to the end of the right arm." },
  { key: "legs", label: "Legs", need: false, hint: "Optional: legs and feet, under the chest." },
];
const PREVIEW_H = 360; // the preview is assembled at this height so it stays quick; the video uses the full size

async function loadImg(url: string, scale: number): Promise<{ img: Img; el: HTMLCanvasElement }> {
  const el = await new Promise<HTMLImageElement>((ok, bad) => {
    const i = new Image();
    i.crossOrigin = "anonymous";
    i.onload = () => ok(i);
    i.onerror = () => bad(new Error("load"));
    i.src = url;
  });
  const w = Math.max(1, Math.round(el.naturalWidth * scale)), h = Math.max(1, Math.round(el.naturalHeight * scale));
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(el, 0, 0, w, h);
  return { img: { w, h, px: g.getImageData(0, 0, w, h).data }, el: c };
}

// Upload the character as separate pieces (and, if you like, the whole picture on the model box above); the site joins them
// into a puppet whose head nods and whose arms wave and point.
export default function PartsUploader({ parts, modelUrl }: { parts: Part[]; modelUrl: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [layout, setLayout] = useState<Layout | null>(null);
  const [state, setState] = useState<"idle" | "work" | "fail">("idle");
  const cv = useRef<HTMLCanvasElement>(null);
  const els = useRef<Partial<Record<PartKey, HTMLCanvasElement>>>({});
  const waving = useRef(0);

  const sig = parts.map((p) => `${p.key}:${p.id}`).sort().join("|") + "#" + (modelUrl ?? "");
  const hasCore = parts.some((p) => p.key === "head") && parts.some((p) => p.key === "body");

  // Assemble the preview whenever the pieces change.
  useEffect(() => {
    if (!hasCore) { setLayout(null); setState("idle"); return; }
    let dead = false;
    setState("work");
    const t = setTimeout(async () => {
      try {
        const loaded: Partial<Record<PartKey, { img: Img; el: HTMLCanvasElement }>> = {};
        let scale = 1;
        const head = parts.find((p) => p.key === "head")!;
        const probe = await loadImg(head.url, 1);
        const body = parts.find((p) => p.key === "body")!;
        const bprobe = await loadImg(body.url, 1);
        scale = Math.min(1, PREVIEW_H / Math.max(1, (probe.img.h + bprobe.img.h) * 1.4));
        for (const p of parts) {
          if (!(PART_KEYS as readonly string[]).includes(p.key)) continue;
          loaded[p.key as PartKey] = await loadImg(p.url, scale);
        }
        const model = modelUrl ? await loadImg(modelUrl, scale).catch(() => null) : null;
        if (dead) return;
        const imgs: PartImgs = {};
        els.current = {};
        for (const k of PART_KEYS) if (loaded[k]) { imgs[k] = loaded[k]!.img; els.current[k] = loaded[k]!.el; }
        const L = layoutParts(imgs, model?.img ?? null);
        if (dead) return;
        setLayout(L); setState("idle");
      } catch { if (!dead) setState("fail"); }
    }, 30);
    return () => { dead = true; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  // Draw the puppet; the arms and head move while "wave" is on.
  useEffect(() => {
    const c = cv.current;
    if (!layout || !c) return;
    c.width = layout.w; c.height = layout.h;
    const g = c.getContext("2d")!;
    let raf = 0;
    const t0 = performance.now();
    const draw = (now: number) => {
      const t = (now - t0) / 1000, on = waving.current > now;
      g.clearRect(0, 0, c.width, c.height);
      const drawPlace = (k: PartKey, rot: number, ox: number, oy: number) => {
        const pl = layout.places.find((p) => p.key === k), el = els.current[k];
        if (!pl || !el) return;
        g.save();
        g.translate(ox, oy); g.rotate(rot); g.translate(-ox, -oy);
        if (pl.flip) { g.translate(pl.x + pl.w, pl.y); g.scale(-1, 1); g.drawImage(el, 0, 0, pl.w, pl.h); }
        else g.drawImage(el, pl.x, pl.y, pl.w, pl.h);
        g.restore();
      };
      const armOf = (k: PartKey) => layout.shoulders.find((s) => s.keys.includes(k));
      for (const pl of layout.places) {
        if (pl.key === "head" && layout.neck) {
          const nod = on ? Math.sin(t * 5) * 0.06 : Math.sin(t * 1.4) * 0.015;
          drawPlace("head", nod, layout.neck.x, layout.neck.y);
        } else {
          const s = armOf(pl.key);
          if (s) {
            const up = on && s.side === 1 ? -2.4 + Math.sin(t * 9) * 0.35 : Math.sin(t * 1.6 + s.side) * 0.04;
            drawPlace(pl.key, s.side === 1 ? up : on ? 0 : up, s.x, s.y);
          } else drawPlace(pl.key, 0, 0, 0);
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [layout]);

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
  return (
    <div className="mt-6 rounded-xl border border-ink-line p-4">
      <h3 className="font-display text-lg font-bold tracking-tight">Build the character from separate pieces</h3>
      <p className="mt-1 max-w-[62ch] text-sm text-mist">
        Upload each piece on its own: head, chest, each arm (with the shoulder), each hand and the legs. White backgrounds are removed. If you also uploaded the whole character above, every piece is placed exactly where it sits in that picture; if not, the site attaches them the way a body goes together. The AI then makes the pieces move: the head nods and turns, the arms wave and point. Head and chest are the minimum. {hasCore ? "Animated videos use these pieces." : "Add a head and a chest to use this."}
      </p>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {SLOTS.map((s) => {
          const p = have(s.key);
          return (
            <li key={s.key} className="rounded-xl border border-ink-line p-3">
              <p className="text-sm font-semibold">{s.label}{s.need ? " *" : ""}</p>
              <div className="mt-2 flex h-24 items-center justify-center rounded-lg" style={{ background: CHECKER }}>
                {p ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={p.url} alt={s.label} className="max-h-full max-w-full object-contain" /> : <span className="text-xs text-neutral-600">empty</span>}
              </div>
              <p className="mt-2 text-xs text-mist">{s.hint}</p>
              <input type="file" accept="image/*" aria-label={`Upload ${s.label}`} disabled={!!busy} onChange={(e) => { upload(s.key, e.target.files?.[0] ?? null); e.target.value = ""; }} className="field mt-2 w-full text-xs" />
              {p && <button onClick={() => remove(p.id)} disabled={!!busy} className="btn-ghost mt-2 px-3 py-1 text-xs">Remove</button>}
              {busy === s.key && <p className="mt-1 text-xs text-mist">Saving...</p>}
            </li>
          );
        })}
      </ul>
      {msg && <p role="alert" className="mt-3 text-sm text-rose-300">{msg}</p>}
      {hasCore && (
        <div className="mt-5">
          <div className="flex items-center gap-3">
            <p className="text-sm font-semibold">Preview</p>
            <button onClick={() => { waving.current = performance.now() + 3000; }} disabled={!layout} className="btn-ghost px-3 py-1 text-xs">Wave</button>
            {state === "work" && <span className="text-xs text-mist">Putting the pieces together...</span>}
            {state === "fail" && <span className="text-xs text-rose-300">Could not build the preview.</span>}
          </div>
          <div className="mt-2 inline-block rounded-xl border border-ink-line p-2" style={{ background: CHECKER }}>
            <canvas ref={cv} className="block h-72 w-auto" />
          </div>
          <p className="mt-1 text-xs text-mist">A quick, smaller preview. If a piece looks misplaced, upload the whole character in the model box above and the pieces will snap to it.</p>
        </div>
      )}
    </div>
  );
}
