"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { playSound } from "@/lib/sound";
import { ANIMATION_ABOUT, ANIMATION_LABEL, ROBLOX_ONLY_ITEMS, type AnimationKind } from "@/lib/animation";
import { BUILTIN_MUSIC, LONG_GROUPS, LONG_LENGTHS, SHORT_GROUPS, SHORT_LENGTHS, storyCost } from "@/lib/story";

type Emote = { id: string; name: string; url: string; description?: string };
type Track = { id: string; name: string };
type Background = { id: string; name: string; url: string };
type BgStyle = "plain" | "gradient" | "dots" | "shapes" | "rays" | "grid";
const BG_STYLES: { id: BgStyle; label: string }[] = [
  { id: "shapes", label: "Soft shapes" },
  { id: "gradient", label: "Gradient" },
  { id: "dots", label: "Dots" },
  { id: "rays", label: "Rays" },
  { id: "grid", label: "Grid paper" },
  { id: "plain", label: "Plain colour" },
];

const SWATCHES = ["#ffffff", "#f4f1ea", "#fff3b0", "#ffe3b0", "#2a0f0f", "#0b0b0b", "#ffd6e0", "#d4f5dd"];
const lum = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
};

const pill =
  "block rounded-lg border border-ink-line px-3 py-2 text-center text-sm transition peer-checked:border-tally peer-checked:bg-tally/10 peer-checked:text-tally peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-tally";

function Radio<T extends string | number>({ name, value, cur, set, children }: { name: string; value: T; cur: T; set: (v: T) => void; children: React.ReactNode }) {
  return (
    <label className="flex-1 cursor-pointer">
      <input type="radio" name={name} className="peer sr-only" checked={cur === value} onChange={() => set(value)} />
      <span className={pill}>{children}</span>
    </label>
  );
}

type Saved = Partial<{
  format: "short" | "long"; durationSec: number; categories: string[]; bg: string; music: string; musicVolume: "low" | "medium" | "high"; sfx: boolean;
  captions: "highlight" | "plain" | "none"; transition: "cut" | "fade"; zoom: boolean; moveCharacter: boolean;
  pictures: "ai" | "stock" | "mix" | "code" | "animated" | "drawn"; bgStyle: string; bgImage: string | null; viral: boolean; animation: AnimationKind;
}>;

export default function StoryForm({ emotes, tracks, backgrounds, ready, hasModel, saved, custom, price }: { price?: number; custom?: { name: string; items: string[] }[]; emotes: Emote[]; tracks: Track[]; backgrounds: Background[]; ready: boolean; hasModel: boolean; saved?: Saved }) {
  const sv: Saved = saved ?? {};
  const router = useRouter();
  const [format, setFormat] = useState<"short" | "long">("short"); // long videos were removed; shorts only
  const [durationSec, setDuration] = useState(typeof sv.durationSec === "number" && sv.durationSec <= 40 ? sv.durationSec as number : 30);
  const [categories, setCategories] = useState<string[]>(Array.isArray(sv.categories) ? sv.categories : []);
  const [topic, setTopic] = useState("");
  const [bg, setBg] = useState(typeof sv.bg === "string" ? sv.bg : "#ffffff");
  const [music, setMusic] = useState(typeof sv.music === "string" ? sv.music : "ai");
  const [musicVolume, setMusicVolume] = useState<"low" | "medium" | "high">(sv.musicVolume ?? "low");
  const [sfx, setSfx] = useState(sv.sfx !== false);
  const [captions, setCaptions] = useState<"highlight" | "plain" | "none">(sv.captions ?? "highlight");
  const [transition, setTransition] = useState<"cut" | "fade">(sv.transition ?? "cut");
  const [zoom, setZoom] = useState(sv.zoom !== false);
  const [moveCharacter, setMove] = useState(sv.moveCharacter !== false);
  const [pictures, setPictures] = useState<"ai" | "stock" | "mix" | "code" | "animated" | "drawn">(sv.pictures === "code" || sv.pictures === "stock" || sv.pictures === "animated" || (sv.pictures as string) === "wan" ? "drawn" : sv.pictures ?? "ai"); // the removed styles open as the new AI animation
  const [bgStyle, setBgStyle] = useState<BgStyle>((sv.bgStyle as BgStyle) ?? "shapes");
  const [bgImage, setBgImage] = useState<string>(sv.bgImage && backgrounds.some((b) => b.id === sv.bgImage) ? sv.bgImage : "");
  const [viral, setViral] = useState(sv.viral !== false);
  const [reviewFirst, setReviewFirst] = useState(false);
  const [animation, setAnimation] = useState<AnimationKind>(sv.animation === "ai" || sv.animation === "roblox" ? sv.animation : "character");
  const [ideas, setIdeas] = useState<{ topic: string; angle: string; category: string }[]>([]);
  const [ideaBusy, setIdeaBusy] = useState(false);
  const [ideaNote, setIdeaNote] = useState("");
  const [side, setSide] = useState<"left" | "right">("right");
  const [emoteId, setEmoteId] = useState(emotes[0]?.id ?? "");
  const [busy, setBusy] = useState(false);

  // Remember every choice. Saved on the account, so it is the same on every device and every visit.
  const firstSave = useRef(true);
  useEffect(() => {
    if (firstSave.current) {
      firstSave.current = false;
      return;
    }
    const id = setTimeout(() => {
      fetch("/api/story/defaults", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ format, durationSec, categories, bg, music, musicVolume, sfx, captions, transition, zoom, moveCharacter, pictures, bgStyle, bgImage: bgImage || null, viral, animation }),
      }).catch(() => undefined);
    }, 900);
    return () => clearTimeout(id);
  }, [format, durationSec, categories, bg, music, musicVolume, sfx, captions, transition, zoom, moveCharacter, pictures, bgStyle, bgImage, viral, animation]);
  const [result, setResult] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    try {
      const v = localStorage.getItem("story-bg");
      if (v && /^#[0-9a-f]{6}$/i.test(v)) setBg(v);
    } catch {
      /* optional */
    }
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem("story-bg", bg);
    } catch {
      /* optional */
    }
  }, [bg]);

  const mine = (custom ?? []).filter((c) => c.items.length).map((c) => ({ name: `${c.name} (mine)`, ytCategory: "27", items: c.items }));
  const groups = [...(format === "short" ? SHORT_GROUPS : LONG_GROUPS), ...mine];
  const list = groups.flatMap((g) => g.items);
  const lengths = format === "short" ? SHORT_LENGTHS : LONG_LENGTHS;
  const cost = storyCost({ format, durationSec }, price);

  function chooseFormat(f: "short" | "long") {
    setFormat(f);
    setDuration(f === "short" ? 30 : 480);
    setCategories([]);
  }

  // A picture of how a scene will look: your colour, a framed photo, your character and the caption.
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const g = c.getContext("2d");
    if (!g) return;
    const vertical = format === "short";
    const W = vertical ? 360 : 640;
    const H = vertical ? 640 : 360;
    c.width = W;
    c.height = H;
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    const dark = lum(bg) < 0.5;
    const ink = dark ? "#fff" : "#111";
    const bgPhoto = backgrounds.find((x) => x.id === bgImage);
    const draw = (img?: HTMLImageElement, back?: HTMLImageElement) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, W, H);
      if (back) {
        const k = Math.max(W / back.naturalWidth, H / back.naturalHeight);
        g.drawImage(back, (W - back.naturalWidth * k) / 2, (H - back.naturalHeight * k) / 2, back.naturalWidth * k, back.naturalHeight * k);
      } else if (bgStyle !== "plain") {
        const lg = g.createLinearGradient(0, 0, 0, H);
        lg.addColorStop(0, dark ? "#ffffff22" : "#ffffff99");
        lg.addColorStop(1, dark ? "#00000066" : "#00000014");
        g.fillStyle = lg;
        g.fillRect(0, 0, W, H);
        g.fillStyle = dark ? "#ffffff14" : "#00000010";
        if (bgStyle === "dots" || bgStyle === "grid") for (let y = 10; y < H; y += 26) for (let x = 10; x < W; x += 26) g.fillRect(x, y, 3, 3);
        else for (const [cx, cy, r] of [[W * 0.15, H * 0.2, 40], [W * 0.85, H * 0.45, 55], [W * 0.3, H * 0.7, 35], [W * 0.75, H * 0.85, 45]]) { g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); }
      }
      const pw = vertical ? W - 24 : 360;
      const ph = vertical ? 250 : 230;
      const px = vertical ? 12 : side === "right" ? 24 : W - 24 - pw;
      const py = 30;
      g.fillStyle = "rgba(0,0,0,.18)";
      g.fillRect(px + 4, py + 6, pw + 10, ph + 10);
      g.fillStyle = "#fff";
      g.fillRect(px, py, pw + 10, ph + 10);
      const grad = g.createLinearGradient(px, py, px + pw, py + ph);
      grad.addColorStop(0, "#ff5a36");
      grad.addColorStop(1, "#ffc933");
      g.fillStyle = grad;
      g.fillRect(px + 5, py + 5, pw, ph);
      g.fillStyle = "rgba(255,255,255,.85)";
      g.font = "bold 14px system-ui";
      g.textAlign = "center";
      g.fillText("PICTURE", px + 5 + pw / 2, py + 5 + ph / 2);
      if (img) {
        // The character stands on the bottom edge of the video; its lower part is cut off.
        const maxW = vertical ? 200 : 190;
        const maxH = vertical ? 260 : 300;
        const k = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
        const w = img.naturalWidth * k;
        const h = img.naturalHeight * k;
        const x = vertical ? (side === "right" ? W - 14 - w : 14) : side === "right" ? W - 20 - w : 20;
        g.drawImage(img, x, H - h * 0.86, w, h);
      }
      g.font = `bold ${vertical ? 17 : 15}px system-ui`;
      const hi = dark ? "#ffd400" : "#e53935";
      const words = ["Games", "load", "in", "the", "background"];
      const total = words.map((w) => g.measureText(w + " ").width).reduce((a, b) => a + b, 0);
      let x = W / 2 - total / 2;
      g.textAlign = "left";
      words.forEach((w, i) => {
        g.fillStyle = i === 2 && captions === "highlight" ? hi : ink;
        g.fillText(w, x, vertical ? py + ph + 44 : H - 28);
        x += g.measureText(w + " ").width;
      });
    };
    draw();
    const load = (url: string) =>
      new Promise<HTMLImageElement | undefined>((ok) => {
        const i = new Image();
        i.onload = () => ok(i);
        i.onerror = () => ok(undefined);
        i.src = url;
      });
    const e = emotes.find((x) => x.id === emoteId);
    Promise.all([e ? load(e.url) : Promise.resolve(undefined), bgPhoto ? load(bgPhoto.url) : Promise.resolve(undefined)]).then(([img, back]) => draw(img, back));
  }, [bg, side, emoteId, format, emotes, captions, bgStyle, bgImage, backgrounds]);

  function toggle(cat: string) {
    setCategories((c) => (c.includes(cat) ? c.filter((x) => x !== cat) : [...c, cat]));
  }

  async function findIdeas() {
    setIdeaBusy(true);
    setIdeaNote("");
    try {
      const res = await fetch("/api/story/trends", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ categories, format }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      setIdeas(d.ideas ?? []);
    } catch (err) {
      setIdeas([]);
      setIdeaNote(err instanceof Error ? err.message : "Could not find topics.");
    }
    setIdeaBusy(false);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch("/api/story/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ format, durationSec, categories, topic, bg, music, musicVolume, sfx, captions, transition, zoom, moveCharacter, pictures, viral, bgStyle, bgImage: bgImage || null, reviewFirst, animation }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not start the video.");
      setResult({ kind: "ok", text: reviewFirst ? `Queued for ${data.cost} credits. When the script is ready, open the Library and press Review script.` : `Queued for ${data.cost} credits.` });
      playSound("generate");
      setTimeout(() => playSound("credit"), 380);
      router.refresh();
    } catch (err) {
      setResult({ kind: "error", text: err instanceof Error ? err.message : "Something went wrong." });
    }
    setBusy(false);
  }

  const needCharacter = animation === "character" && emotes.length === 0 && !hasModel;
  const robloxOnly = (c: string) => ROBLOX_ONLY_ITEMS.includes(c);
  function pickAnimation(a: AnimationKind) {
    setAnimation(a);
    // the trending "In this town..." videos only exist as Roblox animation
    if (a !== "roblox") setCategories((c) => c.filter((x) => !robloxOnly(x)));
  }

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <div className="panel space-y-5 p-6">
        {needCharacter && (
          <p className="rounded-lg border border-tally/40 p-3 text-sm text-paper/85">
            <span className="font-semibold text-tally">My character needs your emotes or full-body model.</span>{" "}
            <Link href="/studio/character" className="font-semibold text-tally underline underline-offset-2">Upload them on the Character tab</Link>, or pick AI animation or Roblox animation at the bottom of this form: those need no upload.
          </p>
        )}
        {!ready && <p className="rounded-lg border border-live/40 p-3 text-sm text-live">Finish the API keys tab first (script writer and YouTube), or the video will stop.</p>}

        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Length</legend>
          <div className="flex gap-2">
            {lengths.map((d) => (
              <Radio key={d} name="len" value={d as number} cur={durationSec} set={setDuration}>
                {format === "short" ? `${d}s` : `${d / 60} min`}
              </Radio>
            ))}
          </div>
          <p className="mt-1 text-xs text-mist">
            {format === "short" ? "About 9 scenes for 30 seconds." : "Long videos take longer to make, often 15 to 30 minutes."}
          </p>
        </fieldset>

        <fieldset>
          <legend className="mb-1.5 flex items-center justify-between text-sm font-medium">
            <span>Categories (the AI uses one of the ticked ones)</span>
            <span className="space-x-3 text-xs font-normal">
              <button type="button" onClick={() => setCategories(list.filter((c) => animation === "roblox" || !robloxOnly(c)))} className="underline underline-offset-2">All</button>
              <button type="button" onClick={() => setCategories([])} className="underline underline-offset-2">None</button>
            </span>
          </legend>
          <div className="space-y-3">
            {groups.map((gr) => (
              <div key={gr.name}>
                <button
                  type="button"
                  onClick={() => setCategories((c) => { const ok = gr.items.filter((i) => animation === "roblox" || !robloxOnly(i)); return ok.every((i) => c.includes(i)) ? c.filter((x) => !ok.includes(x)) : Array.from(new Set([...c, ...ok])); })}
                  className="mb-1 text-xs font-semibold uppercase tracking-wide text-mist underline-offset-2 hover:underline"
                >
                  {gr.name}
                </button>
                <div className="flex flex-wrap gap-2">
                  {gr.items.map((c) => (
                    <label key={c} className={robloxOnly(c) && animation !== "roblox" ? "cursor-not-allowed opacity-45" : "cursor-pointer"} title={robloxOnly(c) && animation !== "roblox" ? "Roblox animation only: pick Roblox animation at the bottom of the form" : undefined}>
                      <input type="checkbox" className="peer sr-only" checked={categories.includes(c)} disabled={robloxOnly(c) && animation !== "roblox"} onChange={() => toggle(c)} />
                      <span className="block rounded-full border border-ink-line px-3 py-1 text-xs transition peer-checked:border-tally peer-checked:bg-tally/10 peer-checked:text-tally peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-tally">
                        {c}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-1 text-xs text-mist">{categories.length ? `${categories.length} ticked.` : "Nothing ticked: the AI chooses from all of them."}</p>
        </fieldset>

        <div>
          <label htmlFor="topic" className="mb-1.5 block text-sm font-medium">Idea (optional)</label>
          <textarea id="topic" rows={2} maxLength={600} value={topic} onChange={(e) => setTopic(e.target.value)} className="field resize-none" placeholder="Leave empty and the AI picks a topic from your categories" />
          <label className="mt-2 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={viral} onChange={(e) => setViral(e.target.checked)} /> When empty, let the AI pick a viral topic that is trending now
            </label>
            <label className={`mt-2 items-center gap-2 text-sm ${animation === "character" ? "flex" : "hidden"}`}>
              <input type="checkbox" checked={reviewFirst} onChange={(e) => setReviewFirst(e.target.checked)} /> Let me read and edit the script before the video is made
          </label>
          <button type="button" onClick={findIdeas} disabled={ideaBusy} className="btn-ghost mt-2">
            {ideaBusy ? "Searching trends..." : "Find viral topics now"}
          </button>
          {ideaNote && <p className="mt-2 text-xs text-live">{ideaNote}</p>}
          {ideas.length > 0 && (
            <ul className="mt-2 space-y-1.5">
              {ideas.map((i) => (
                <li key={i.topic}>
                  <button type="button" onClick={() => setTopic(i.topic)} className="w-full rounded-lg border border-ink-line px-3 py-2 text-left text-sm transition hover:border-tally">
                    <span className="font-medium">{i.topic}</span>
                    {i.angle && <span className="mt-0.5 block text-xs text-mist">{i.angle}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {animation === "character" && (
          <>
        <div>
          <label htmlFor="bg" className="mb-1.5 block text-sm font-medium">Background colour</label>
          <div className="flex flex-wrap items-center gap-2">
            {SWATCHES.map((s) => (
              <button type="button" key={s} onClick={() => setBg(s)} aria-label={`Colour ${s}`} className={`h-8 w-8 rounded-full border-2 ${bg === s ? "border-tally" : "border-ink-line"}`} style={{ background: s }} />
            ))}
            <input id="bg" type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="h-8 w-12 cursor-pointer rounded border border-ink-line bg-transparent" />
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="bgstyle" className="mb-1 block text-xs font-medium">Background style</label>
              <select id="bgstyle" value={bgStyle} disabled={Boolean(bgImage)} onChange={(e) => setBgStyle(e.target.value as BgStyle)} className="field">
                {BG_STYLES.map((b) => (
                  <option key={b.id} value={b.id}>{b.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="bgimg" className="mb-1 block text-xs font-medium">Or use my own photo</label>
              <select id="bgimg" value={bgImage} onChange={(e) => setBgImage(e.target.value)} className="field">
                <option value="">No, use the colour and style</option>
                {backgrounds.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
              {backgrounds.length === 0 && (
                <p className="mt-1 text-xs text-mist">
                  Add photos on the <Link href="/studio/character" className="underline underline-offset-2">Character tab</Link>.
                </p>
              )}
            </div>
          </div>
        </div>

        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Pictures</legend>
          <div className="flex flex-wrap gap-2">
            <Radio name="pic" value="ai" cur={pictures} set={setPictures}>AI-made pictures</Radio>
            <Radio name="pic" value="mix" cur={pictures} set={setPictures}>AI + stock photos</Radio>
            <Radio name="pic" value="drawn" cur={pictures} set={setPictures}>Painted scenes that move (+ sticker cutouts, your character)</Radio>
          </div>
          <p className="mt-1 text-xs text-mist">
            {pictures === "drawn"
              ? hasModel
                ? "Every scene is a picture painted by your free Drawing AI (or a free picture service) that moves: smooth camera moves, scene transitions and motion graphics drawn by code (arrows, circles, animated text, moving objects). The main subject of each scene is cut out by the free cutting AI (rembg) as a clean sticker with fine edges and placed into the scene, and your character acts on top. About one scene in three is a real photo. Free."
                : "Upload your full-body model, or a head and a chest, on the Character tab first."
              : "Facts, numbers and lists are drawn as clean graphics by the site itself."}
          </p>
        </fieldset>

          </>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="music" className="mb-1.5 block text-sm font-medium">Music</label>
            <select id="music" value={music} onChange={(e) => setMusic(e.target.value)} className="field">
              <option value="ai">AI picks (my tracks or the soft library)</option>
              <option value="builtin">Built-in soft sound</option>
              <optgroup label="Soft music library (made by the site)">
                {BUILTIN_MUSIC.map((m) => (
                  <option key={m} value={`lib:${m}`}>{m}</option>
                ))}
              </optgroup>
              <option value="none">No music</option>
              {tracks.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Music loudness</legend>
            <div className="flex gap-2">
              <Radio name="mv" value="low" cur={musicVolume} set={setMusicVolume}>Low</Radio>
              <Radio name="mv" value="medium" cur={musicVolume} set={setMusicVolume}>Medium</Radio>
              <Radio name="mv" value="high" cur={musicVolume} set={setMusicVolume}>High</Radio>
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Captions</legend>
            <div className="flex gap-2">
              <Radio name="cap" value="highlight" cur={captions} set={setCaptions}>Highlight word</Radio>
              <Radio name="cap" value="plain" cur={captions} set={setCaptions}>Plain</Radio>
              <Radio name="cap" value="none" cur={captions} set={setCaptions}>Off</Radio>
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Between scenes</legend>
            <div className="flex gap-2">
              <Radio name="tr" value="cut" cur={transition} set={setTransition}>Quick cut</Radio>
              <Radio name="tr" value="fade" cur={transition} set={setTransition}>Soft fade</Radio>
            </div>
          </fieldset>
        </div>

        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={sfx} onChange={(e) => setSfx(e.target.checked)} /> Sound effects</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={zoom} onChange={(e) => setZoom(e.target.checked)} /> Slow zoom on photos</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={moveCharacter} onChange={(e) => setMove(e.target.checked)} /> Character moves between sides</label>
        </div>

        <fieldset className="rounded-xl border border-ink-line p-4">
          <legend className="px-1 text-sm font-semibold">How should your video be animated?</legend>
          <div className="mt-1 grid gap-2 sm:grid-cols-3">
            {(["character", "ai", "roblox"] as AnimationKind[]).map((a) => (
              <label key={a} className="cursor-pointer">
                <input type="radio" name="anim" className="peer sr-only" checked={animation === a} onChange={() => pickAnimation(a)} />
                <span className="block h-full rounded-xl border border-ink-line p-3 text-sm transition peer-checked:border-tally peer-checked:bg-tally/10 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-tally">
                  <span className="block font-semibold">{ANIMATION_LABEL[a]}</span>
                  <span className="mt-1 block text-xs text-mist">{ANIMATION_ABOUT[a]}</span>
                </span>
              </label>
            ))}
          </div>
          {animation !== "character" && (
            <p className="mt-2 text-xs text-mist">
              {ANIMATION_LABEL[animation]} is made entirely by code, so the character, background and picture options above do not apply. Music, sound effects and captions still do.
              {animation === "roblox" ? " The trending \"In this town...\" videos (Entertainment) are made in this look only." : ' Pick "Roblox animation" to unlock the trending "In this town..." types.'}
            </p>
          )}
        </fieldset>

        <div className="flex flex-wrap items-center gap-4">
          <button type="submit" disabled={busy || needCharacter} className="btn-tally">{busy ? "Starting..." : `Make video (${cost} credits)`}</button>
          {result && (
            <p role="status" className={`text-sm ${result.kind === "ok" ? "text-tally" : "text-live"}`}>
              {result.text}{" "}
              {result.kind === "ok" && <Link href="/studio/library" className="underline underline-offset-2">Watch progress</Link>}
            </p>
          )}
        </div>
      </div>

      <aside className={`panel h-fit space-y-3 p-4 ${animation === "character" ? "" : "hidden"}`}>
        <p className="text-sm font-semibold">Look preview</p>
        <canvas ref={canvas} className="w-full rounded-lg border border-ink-line" />
        <div className="flex gap-2">
          <Radio name="side" value="left" cur={side} set={setSide}>Left</Radio>
          <Radio name="side" value="right" cur={side} set={setSide}>Right</Radio>
        </div>
        <select aria-label="Emote" value={emoteId} onChange={(e) => setEmoteId(e.target.value)} className="field">
          {emotes.map((e) => (
            <option key={e.id} value={e.id}>{e.name}</option>
          ))}
        </select>
        <p className="text-xs text-mist">This shows the layout, colour and caption style. The real photos and emotes are chosen per scene.</p>
      </aside>
    </form>
  );
}
