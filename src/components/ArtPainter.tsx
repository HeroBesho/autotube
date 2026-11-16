"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import FeedbackButtons from "@/components/FeedbackButtons";
import { cutout } from "@/lib/cutout";
import { ART_STYLES } from "@/lib/art-prompt";

const IDEAS = ["sword", "treasure chest", "game controller", "health potion", "dragon", "pizza slice", "rocket", "golden trophy"];
const STOP = new Set(["a", "an", "the", "of", "with", "and", "in", "on", "cute", "big", "small", "little", "very", "my", "some"]);
const CHECKER = { background: "repeating-conic-gradient(#2b2f40 0% 25%, #1d2030 0% 50%) 50% / 22px 22px" } as const;

const nameFrom = (s: string) =>
  (s.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => !STOP.has(w)).slice(0, 2).join("_").slice(0, 30) || "drawing";

async function dataUrlToFile(url: string): Promise<File> {
  const blob = await (await fetch(url)).blob();
  return new File([blob], "painted", { type: blob.type || "image/jpeg" });
}

// The picture, shrunk so its longest side is at most `max` pixels.
function fit(src: HTMLCanvasElement, max: number): HTMLCanvasElement {
  const k = Math.min(1, max / Math.max(src.width, src.height));
  if (k >= 1) return src;
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(src.width * k));
  out.height = Math.max(1, Math.round(src.height * k));
  const g = out.getContext("2d")!;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.drawImage(src, 0, 0, out.width, out.height);
  return out;
}

// WebP keeps the see-through background and is far smaller than PNG. Browsers that cannot make WebP give a PNG.
const toBlob = (c: HTMLCanvasElement) =>
  new Promise<Blob | null>((ok) => c.toBlob((b) => (b && b.type === "image/webp" ? ok(b) : c.toBlob((p) => ok(p), "image/png")), "image/webp", 0.92));

// A tiny flat copy for the admin's fix list.
function thumb(c: HTMLCanvasElement): string {
  const s = fit(c, 180);
  const out = document.createElement("canvas");
  out.width = s.width;
  out.height = s.height;
  const g = out.getContext("2d")!;
  g.fillStyle = "#cfd6ea";
  g.fillRect(0, 0, out.width, out.height);
  g.drawImage(s, 0, 0);
  return out.toDataURL("image/jpeg", 0.6);
}

export default function ArtPainter({ ready }: { ready: boolean }) {
  const router = useRouter();
  const [prompt, setPrompt] = useState("");
  const [style, setStyle] = useState<string>("cute");
  const [tweak, setTweak] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [forced, setForced] = useState(false); // the server said the key is missing (for example it was removed)
  const [raw, setRaw] = useState<string | null>(null);
  const [tol, setTol] = useState(34);
  const [cut, setCut] = useState<{ url: string; canvas: HTMLCanvasElement } | null>(null);
  const [showRaw, setShowRaw] = useState(false);
  const [meta, setMeta] = useState<{ subject: string; style: string; tweak: string } | null>(null);
  const [name, setName] = useState("");
  const [round, setRound] = useState(0);
  const job = useRef(0);

  // Cut the background out whenever a new picture arrives or the strength is changed (no new painting needed).
  useEffect(() => {
    if (!raw) return;
    const id = ++job.current;
    const t = setTimeout(async () => {
      try {
        const { canvas } = await cutout(await dataUrlToFile(raw), tol, 900);
        if (id === job.current) setCut({ url: canvas.toDataURL("image/png"), canvas });
      } catch {
        if (id === job.current) setErr("The picture could not be cut out. Paint it again.");
      }
    }, 120);
    return () => clearTimeout(t);
  }, [raw, tol]);

  async function paint(how: "new" | "tweak" | "again") {
    const keepOld = how !== "new" && meta !== null; // repaint the same subject (with the changes asked for so far)
    const subject = (keepOld ? meta.subject : prompt).trim();
    if (subject.length < 2) return setErr("Describe what you want painted.");
    // changes pile up: "make it blue", then "add a ribbon" gives a blue one with a ribbon
    const changes = keepOld ? [meta.tweak, how === "tweak" ? tweak.trim() : ""].filter(Boolean).join(", ").slice(0, 280) : "";
    setBusy(true);
    setErr("");
    try {
      const res = await fetch("/api/training/art", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: subject, style: keepOld ? meta.style : style, tweak: changes }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.setup) setForced(true);
        throw new Error(data.error ?? "The Drawing AI could not paint that.");
      }
      setRaw(data.image as string);
      setCut(null);
      setShowRaw(false);
      setMeta({ subject, style: keepOld ? meta.style : style, tweak: changes });
      setTweak("");
      if (!keepOld) setName(nameFrom(subject));
      setRound((n) => n + 1);
    } catch (e) {
      const m = e instanceof Error ? e.message : "";
      setErr(/failed to fetch|networkerror|load failed/i.test(m) ? "The connection dropped before the picture was ready. Press Paint again." : m || "The Drawing AI could not paint that.");
    }
    setBusy(false);
  }

  async function keep(): Promise<boolean> {
    if (!cut || !meta) return false;
    const out = fit(cut.canvas, 768);
    const blob = await toBlob(out);
    if (!blob) {
      setErr("Could not prepare the picture.");
      return false;
    }
    const fd = new FormData();
    fd.append("name", name || nameFrom(meta.subject));
    fd.append("prompt", meta.subject);
    fd.append("w", String(out.width));
    fd.append("h", String(out.height));
    fd.append("image", blob, blob.type === "image/webp" ? "art.webp" : "art.png");
    const res = await fetch("/api/training/art/save", { method: "POST", body: fd });
    if (!res.ok) {
      setErr((await res.json().catch(() => ({}))).error ?? "Could not save.");
      return false;
    }
    router.refresh();
    return true;
  }

  const payload = useMemo(() => (cut ? { image: thumb(cut.canvas), style: meta?.style } : undefined), [cut, meta?.style]);

  if (!ready || forced) {
    return (
      <section className="panel p-6">
        <h2 className="font-display text-xl font-bold tracking-tight">Paint real art (needs the free Drawing AI)</h2>
        <p className="mt-1 max-w-[62ch] text-sm text-mist">
          This uses a real image AI, the kind that makes proper pictures, instead of a text AI writing shapes. Add it once and it is free: about 170 pictures a day, no card.
        </p>
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-paper/85">
          <li>Open the API keys tab and find the box called <b>4. Drawing AI</b>.</li>
          <li>Follow its &quot;How to get this&quot; steps (about 3 minutes), paste the Account ID and the token, and press Save key.</li>
          <li>Come back here and press the button below.</li>
        </ol>
        <div className="mt-4 flex flex-wrap gap-3">
          <a href="/studio/keys" className="btn-tally">Open the API keys tab</a>
          <button
            onClick={() => {
              setForced(false);
              router.refresh();
            }}
            className="btn-ghost"
          >
            I added it
          </button>
        </div>
        {!ready && <p className="mt-2 text-xs text-mist">If it still says it is missing after you saved it, reload this page once.</p>}
      </section>
    );
  }

  return (
    <section className="panel p-6">
      <h2 className="font-display text-xl font-bold tracking-tight">Paint real art</h2>
      <p className="mt-1 max-w-[62ch] text-sm text-mist">
        A real image AI paints it, the background is cut away, and you decide. Right keeps it: the AI will put it in your videos whenever it fits. Wrong sends it to the fix list.
      </p>

      <label htmlFor="art-prompt" className="mt-4 block text-sm font-medium">What should it paint?</label>
      <div className="mt-1 flex flex-wrap gap-2">
        <input
          id="art-prompt"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && !busy && paint("new")}
          maxLength={300}
          placeholder="a golden trophy with a star, a pizza slice, a spaceship..."
          className="field min-w-[16rem] flex-1"
        />
        <select aria-label="Art style" value={style} onChange={(e) => setStyle(e.target.value)} className="field">
          {ART_STYLES.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        <button onClick={() => paint("new")} disabled={busy} className="btn-tally">{busy ? "Painting..." : "Paint it"}</button>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {IDEAS.map((i) => (
          <button key={i} type="button" onClick={() => setPrompt(i)} className="rounded-full border border-ink-line px-3 py-1 text-xs text-mist transition hover:border-tally hover:text-paper">
            {i}
          </button>
        ))}
      </div>
      {busy && <p role="status" className="mt-2 text-sm text-mist">Painting... this takes about 5 to 15 seconds.</p>}
      {err && <p role="alert" className="mt-2 text-sm text-rose-300">{err}</p>}

      {raw && (
        <div className="mt-5 grid gap-5 md:grid-cols-[auto_1fr]">
          <div className="w-full md:w-[22rem]">
            <div className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl border border-ink-line p-3" style={CHECKER}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={showRaw || !cut ? raw : cut.url} alt={meta ? `Painted ${meta.subject}` : "Painted picture"} className="max-h-full max-w-full object-contain" />
            </div>
            <label className="mt-2 flex items-center gap-2 text-xs text-mist">
              <input type="checkbox" checked={showRaw} onChange={(e) => setShowRaw(e.target.checked)} /> Show the original picture (before the background was removed)
            </label>
          </div>
          <div className="space-y-4">
            <div>
              <label htmlFor="art-name" className="text-sm text-mist">Name (the AI uses this to place it)</label>
              <input id="art-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} className="field mt-1 w-full max-w-xs" />
            </div>
            <FeedbackButtons
              key={round}
              area="training"
              itemRef={name || meta?.subject}
              prompt={meta?.subject}
              payload={payload}
              rightLabel="Right, save it"
              onRight={keep}
            />
            <div>
              <label htmlFor="art-tol" className="text-sm text-mist">Background removal strength (raise it if a white halo is left, lower it if parts of the picture vanish)</label>
              <input id="art-tol" type="range" min={8} max={90} value={tol} onChange={(e) => setTol(Number(e.target.value))} className="mt-1 block w-full max-w-xs" />
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => paint("again")} disabled={busy} className="btn-ghost">Paint another version</button>
            </div>
            <div>
              <label htmlFor="art-tweak" className="text-sm text-mist">Almost? Say what to change and it paints again</label>
              <div className="mt-1 flex flex-wrap gap-2">
                <input id="art-tweak" value={tweak} onChange={(e) => setTweak(e.target.value)} maxLength={300} placeholder="make it blue, add a ribbon, shinier..." className="field min-w-[14rem] flex-1" />
                <button onClick={() => paint("tweak")} disabled={busy || !tweak.trim()} className="btn-ghost">Repaint</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
