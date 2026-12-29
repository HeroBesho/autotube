"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { playSound } from "@/lib/sound";
import type { AnimationKind } from "@/lib/animation";
import { BUILTIN_MUSIC, LONG_GROUPS, LONG_LENGTHS, LOOKS, SHORT_GROUPS, SHORT_LENGTHS, forcedLookOf, lookOf, storyCost, type Look } from "@/lib/story";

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
  pictures: "ai" | "stock" | "mix" | "code" | "animated" | "drawn"; bgStyle: string; bgImage: string | null; viral: boolean; animation: AnimationKind; look: Look; useCharacter: boolean;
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
  const [look, setLook] = useState<Look>(lookOf({ look: sv.look, pictures: sv.pictures === "code" || sv.pictures === "animated" || sv.pictures === "drawn" || (sv.pictures as string) === "wan" ? "ai" : sv.pictures ?? "ai", animation: sv.animation ?? "character" }));
  const [useCharacter, setUseCharacter] = useState<boolean>(sv.useCharacter ?? (emotes.length > 0 || hasModel));
  const [bgStyle, setBgStyle] = useState<BgStyle>((sv.bgStyle as BgStyle) ?? "shapes");
  const [bgImage, setBgImage] = useState<string>(sv.bgImage && backgrounds.some((b) => b.id === sv.bgImage) ? sv.bgImage : "");
  const [viral, setViral] = useState(sv.viral !== false);
  const [reviewFirst, setReviewFirst] = useState(false);
  // how the older settings are still named on the server
  const pictures: "ai" | "stock" | "mix" = look === "real" ? "stock" : look === "mix" ? "mix" : "ai";
  const animation: AnimationKind = look === "roblox" ? "roblox" : look === "aianim" ? "ai" : "character";
  const [ideas, setIdeas] = useState<{ topic: string; angle: string; category: string }[]>([]);
  const [ideaBusy, setIdeaBusy] = useState(false);
  const [ideaNote, setIdeaNote] = useState("");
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
        body: JSON.stringify({ format, durationSec, categories, bg, music, musicVolume, sfx, captions, transition, zoom, moveCharacter, pictures, bgStyle, bgImage: bgImage || null, viral, animation, look, useCharacter }),
      }).catch(() => undefined);
    }, 900);
    return () => clearTimeout(id);
  }, [format, durationSec, categories, bg, music, musicVolume, sfx, captions, transition, zoom, moveCharacter, pictures, bgStyle, bgImage, viral, animation, look, useCharacter]);
  const [result, setResult] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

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
        body: JSON.stringify({ format, durationSec, categories, topic, bg, music, musicVolume, sfx, captions, transition, zoom, moveCharacter, pictures, viral, bgStyle, bgImage: bgImage || null, reviewFirst, animation, look, useCharacter }),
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

  // what the ticked categories force: ASMR is always real video, "In this town" is always Roblox animation
  const touched = groups.filter((g) => g.items.some((i) => categories.includes(i)));
  const forcedReal = touched.some((g) => forcedLookOf(g.name) === "real");
  const forcedRoblox = touched.some((g) => forcedLookOf(g.name) === "roblox");
  const onlyForced = touched.length > 0 && touched.every((g) => forcedLookOf(g.name));
  const needCharacter = useCharacter && emotes.length === 0 && !hasModel && !(onlyForced && forcedReal);

  return (
    <form onSubmit={submit} className="grid gap-6">
      <div className="panel space-y-5 p-6">
        {needCharacter && (
          <p className="rounded-lg border border-tally/40 p-3 text-sm text-paper/85">
            <span className="font-semibold text-tally">My character needs your emotes or full-body model.</span>{" "}
            <Link href="/studio/character" className="font-semibold text-tally underline underline-offset-2">Upload them on the Character tab</Link>, or turn off "Put my character in the video" below: the character is optional.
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
              <button type="button" onClick={() => setCategories(list)} className="underline underline-offset-2">All</button>
              <button type="button" onClick={() => setCategories([])} className="underline underline-offset-2">None</button>
            </span>
          </legend>
          <div className="space-y-3">
            {groups.map((gr) => {
              const n = gr.items.filter((i) => categories.includes(i)).length;
              const all = n === gr.items.length;
              const forced = forcedLookOf(gr.name);
              return (
                <div key={gr.name}>
                  <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
                    <input
                      type="checkbox"
                      ref={(el) => {
                        if (el) el.indeterminate = n > 0 && !all;
                      }}
                      checked={all}
                      onChange={() => setCategories((c) => (all ? c.filter((x) => !gr.items.includes(x)) : Array.from(new Set([...c, ...gr.items]))))}
                    />
                    {gr.name}
                    {forced && <span className="text-xs font-normal text-tally">{forced === "real" ? "always real video clips" : "always Roblox animation"}</span>}
                  </label>
                  {n > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2 pl-6">
                      {gr.items.map((c) => (
                        <label key={c} className="cursor-pointer">
                          <input type="checkbox" className="peer sr-only" checked={categories.includes(c)} onChange={() => toggle(c)} />
                          <span className="block rounded-full border border-ink-line px-3 py-1 text-xs transition peer-checked:border-tally peer-checked:bg-tally/10 peer-checked:text-tally peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-tally">{c}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <p className="mt-1 text-xs text-mist">{categories.length ? `${categories.length} ticked. Tick a category to tick everything inside it, then untick what you do not want.` : "Nothing ticked: the AI chooses from all of them."}</p>
        </fieldset>

        <div>
          <label htmlFor="topic" className="mb-1.5 block text-sm font-medium">Idea (optional)</label>
          <textarea id="topic" rows={2} maxLength={600} value={topic} onChange={(e) => setTopic(e.target.value)} className="field resize-none" placeholder="Leave empty and the AI picks a topic from your categories" />
          <label className="mt-2 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={viral} onChange={(e) => setViral(e.target.checked)} /> When empty, let the AI pick a viral topic that is trending now
            </label>
            <label className={`mt-2 items-center gap-2 text-sm ${look === "real" || look === "ai" || look === "mix" ? "flex" : "hidden"}`}>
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

        <fieldset className="rounded-xl border border-ink-line p-4">
          <legend className="px-1 text-sm font-semibold">How should your video look?</legend>
          <div className="mt-1 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {LOOKS.map((l) => (
              <label key={l.id} className="cursor-pointer">
                <input type="radio" name="look" className="peer sr-only" checked={look === l.id} onChange={() => setLook(l.id)} />
                <span className="block h-full rounded-xl border border-ink-line p-3 text-sm transition peer-checked:border-tally peer-checked:bg-tally/10 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-tally">
                  <span className="block font-semibold">{l.label}</span>
                  <span className="mt-1 block text-xs text-mist">{l.about}</span>
                </span>
              </label>
            ))}
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={useCharacter} onChange={(e) => setUseCharacter(e.target.checked)} /> Put my character in the video (optional)
          </label>
          <p className="mt-1 text-xs text-mist">
            {look === "roblox" || look === "aianim"
              ? "In the animations your character's head is placed on the main character, so the video keeps the same cartoon style."
              : "With your character, it sits next to the pictures and reacts to each line. Without it, the pictures fill the video."}
          </p>
          {(forcedReal || forcedRoblox) && (
            <p className="mt-2 text-xs text-tally">
              {forcedReal && "ASMR videos always use real video clips. "}
              {forcedRoblox && 'The "In this town..." videos always use Roblox animation. '}
              {touched.length > 1 && "When you tick several categories, each video uses one of them and the look that category needs."}
            </p>
          )}
        </fieldset>

        {(look === "real" || look === "ai" || look === "mix") && (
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
    </form>
  );
}
