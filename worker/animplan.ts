// The storyboard of an animated video: who is on stage, what is there, and what everybody does beat by beat.
// The writer (a free AI) only decides the story. This file checks every word of its answer, repairs what it can and refuses what it cannot,
// so the animation engine (worker/anim) only ever receives a storyboard it understands.
import type { EntertainmentType } from "../src/lib/animation";
import { loadCore, loadLocs } from "./animsound";

export type Cast = { id: string; name: string; skin: string; shirt: string; pants: string; hair: string; hairColor: string; start: number; face: string; trait?: string };
export type Prop = { id: string; kind: string; on?: string; x: number; z: number; hidden?: boolean; food?: string; h?: number; text?: string; from?: string; each?: string; color?: string; x2?: number; speed?: number };
export type Act = { gap?: number; who: string; do: string; to?: number | string; prop?: string; target?: string; face?: string; from?: number; until?: number; bites?: number; dir?: string };
export type CamThen = { shot: string; focus?: string | number; at?: number; move?: string };
export type Cam = { shot: string; focus: string | number; move?: string; speed?: number; ease?: string; then?: CamThen };
export type Cut = { kind: string; text?: string; tag?: "real" | "imagine"; at?: number; until?: number };
export type Fx = { k: string; who?: string; at?: number; text?: string };
export type Beat = { line: string; caption: string; cam: Cam; acts: Act[]; t0?: number; t1?: number; speaker?: string; loc?: string; tod?: string; fx?: Fx[]; trans?: string; capAnim?: string; vt?: { a: number; b: number }; emo?: Record<string, string>; lip?: number[][]; cut?: Cut; capPos?: "top" };
export type Puppet = { w: number; h: number; box: { x: number; y: number; w: number; h: number }; body: string; head: string; neck: { x: number; y: number; r: number }; limbs: { src: string; x: number; y: number; r: number; baseAngle: number; side: 1 | -1 }[] };
export type Board = { puppet?: Puppet; title: string; style: "ai" | "roblox"; setting: string; cast: Cast[]; crowd: { count: number } | null; props: Prop[]; beats: Beat[]; total?: number; face?: string; loc?: string; tod?: string; mood?: string };

export const SETTINGS = ["meadow", "town", "room", "night"];
// pictures that explain things; they match ICON_KINDS in worker/anim/core.js
export const ICON_KINDS = ["pc", "computer", "server", "router", "cloud", "globe", "phone", "bulb", "gear", "rocket", "book", "wifi", "chip", "lock", "folder", "motor", "bee"];
// objects drawn in real size next to the people (a small phone, a cup, a table): a person can hold, take and put them down
export const REAL_KINDS = ["mobile", "cup", "table"];
export const HANDY_KINDS = ["mobile", "cup", "book"];
export const PROP_KINDS = ["tree", "house", "ladder", "chest", "food", "disco", "balloons", "sign", "hole", "shovel", "cable", ...ICON_KINDS, ...REAL_KINDS];
export const FOODS = ["pie", "cake", "pizza"];
export const HAIRS = ["cap", "pony", "short", "long", "bald", "beanie"];
export const ACTOR_ACTS = ["walk", "run", "wave", "jump", "dance", "cheer", "clap", "laugh", "surprised", "scared", "think", "point", "sad", "shrug", "sit", "dig", "eat", "climb", "fall", "face", "cry", "look", "angry", "smug", "tilt", "take", "hold", "put"];
export const PROP_ACTS = ["appear", "vanish", "open", "rise", "grow", "shake", "vibrate"];
export const TODS = ["day", "sunset", "night", "storm"];
export const TRANS = ["cut", "fade_black", "fade", "crossfade", "swipe", "slide", "zoom", "whip", "blur", "glitch", "match", "reveal"];
export const FX_KINDS = ["zoom", "shake", "freeze", "sweat", "question", "shock", "impact", "circle", "meanwhile", "speed", "flash", "bw", "anger", "slow"];
export const CAM_MOVES = ["none", "push", "pull", "pan_left", "pan_right", "tilt_up", "tilt_down", "drift"];
export const CAP_ANIMS = ["pop", "fade", "typewriter", "words", "bounce", "shake", "slide"];
/** The 24 faces the rig can draw (worker/anim/core.js A.EXPR); a beat says which one each person wears. */
export const EXPRESSIONS = ["neutral", "happy", "very_happy", "sad", "angry", "furious", "confused", "curious", "surprised", "shocked", "scared", "nervous", "embarrassed", "suspicious", "disgusted", "laughing", "crying", "thinking", "bored", "sleepy", "excited", "sarcastic", "smug", "unimpressed"];
const EXPR_ALIAS: Record<string, string> = { joy: "happy", smile: "happy", glad: "happy", delighted: "very_happy", ecstatic: "very_happy", upset: "sad", mad: "angry", rage: "furious", enraged: "furious", puzzled: "confused", interested: "curious", amazed: "surprised", stunned: "shocked", afraid: "scared", frightened: "scared", worried: "nervous", anxious: "nervous", shy: "embarrassed", ashamed: "embarrassed", doubtful: "suspicious", yuck: "disgusted", gross: "disgusted", laugh: "laughing", cry: "crying", tears: "crying", think: "thinking", tired: "sleepy", smirk: "smug", proud: "smug", deadpan: "unimpressed", meh: "unimpressed", sarcasm: "sarcastic" };
export const exprOf = (v: unknown): string | null => { const k = String(v ?? "").toLowerCase().trim().replace(/[\s-]+/g, "_"); return EXPRESSIONS.includes(k) ? k : EXPR_ALIAS[k] ?? null; };
/** A face that fits a line and the comedy around it, used when the writer did not choose one. */
function moodFace(line: string, acts: string[], fx: string[], trait?: string): string {
  const l = line.toLowerCase();
  if (acts.includes("cry")) return "crying";
  if (acts.includes("laugh") || /\b(ha ?ha|lol|hilarious)\b/.test(l)) return "laughing";
  if (acts.includes("angry") || fx.includes("anger")) return /!{2,}|\b(furious|hate|never|stop)\b/.test(l) ? "furious" : "angry";
  if (acts.includes("scared") || /\b(scared|afraid|help|run|danger|monster)\b/.test(l)) return trait === "nervous" ? "nervous" : "scared";
  if (/\b(no way|impossible|can't be|cannot be|what\?!|oh no)\b/.test(l)) return "shocked";
  if (acts.includes("surprised") || fx.includes("shock") || fx.includes("zoom")) return /\b(no way|impossible|what)\b/.test(l) ? "shocked" : "surprised";
  if (acts.includes("smug")) return "smug";
  if (acts.includes("sad") || /\b(sad|lost|missed|sorry|alone|gone)\b/.test(l)) return "sad";
  if (acts.includes("think") || acts.includes("look")) return "thinking";
  if (acts.includes("shrug") || acts.includes("tilt")) return "confused";
  if (/\b(why|how|what is|what if|imagine|did you know|ever wonder)\b|\?/.test(l)) return /\bdid you know|ever wonder|imagine\b/.test(l) ? "curious" : "confused";
  if (/\b(wow|amazing|awesome|incredible|yes|finally|won|love)\b|!/.test(l)) return "excited";
  if (/\b(really|sure|obviously|of course)\b/.test(l) || trait === "sarcastic") return "sarcastic";
  if (/\b(secret|weird|strange|suspicious|hmm)\b/.test(l)) return "suspicious";
  return /\b(good|great|nice|fun|happy|thanks|friend)\b/.test(l) ? "happy" : "neutral";
}
export const TRAITS = ["nervous", "overconfident", "serious", "dumb", "sarcastic", "dramatic"];
export const MOOD_IDS = ["happy", "party", "comedy", "suspense", "dramatic", "calm", "action"];
// shots come from the camera library of the engine itself (worker/anim/core.js), so the writer can never name one that does not exist
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let coreCache: any = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const core = (): any => (coreCache ??= loadCore());
const shotIds = (): string[] => core().SHOT_IDS as string[];
let locCache: ReturnType<typeof loadLocs> | null = null;
const locs = () => (locCache ??= loadLocs());
/** Turns whatever the writer called a place into one of the places of the library (or null). */
function resolveLoc(v: unknown): string | null {
  const s = String(v ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
  if (!s) return null;
  const L = locs();
  if (L[s]) return s;
  const toks = s.split("_").filter((w) => w.length > 2);
  let best: string | null = null, bs = 0;
  for (const id of Object.keys(L)) { const ws = id.split("_"); let sc = 0; for (const w of toks) { if (ws.includes(w) || ws.some((x) => x.length > 3 && x.slice(0, 5) === w.slice(0, 5))) sc += 2; else if (id.includes(w)) sc += 1; } if (sc > bs) { bs = sc; best = id; } }
  return bs >= 2 ? best : null;
}
const todOf = (v: unknown): string | null => { const s = String(v ?? "").toLowerCase(); if (TODS.includes(s)) return s; if (/morning|noon|afternoon|daytime|sunny|bright/.test(s)) return "day"; if (/evening|dusk|dawn|golden|sunset|sunrise/.test(s)) return "sunset"; if (/night|midnight|dark/.test(s)) return "night"; if (/storm|rain|thunder/.test(s)) return "storm"; return null; };

const hex = (v: unknown, d: string) => (typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v.trim()) ? v.trim() : d);
const num = (v: unknown, d: number, min: number, max: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d;
};
const slug = (s: unknown) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 20);
const text = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const pick = <T,>(a: readonly T[], i = Math.floor(Math.random() * a.length)): T => a[i % a.length];

const SKINS = ["#f2b98a", "#e9a77a", "#c98b5e", "#8d5a3b", "#ffd2b0"];
const SHIRTS = ["#e8531f", "#1f9fe8", "#2fb35a", "#7b3fe0", "#e8c21f", "#d93a7b"];
const PANTS = ["#2f5fb3", "#2b2b57", "#3a3a3a", "#6b4a2a"];

function cleanCast(raw: unknown): Cast[] {
  const list = Array.isArray(raw) ? raw.slice(0, 3) : [];
  const out: Cast[] = [];
  list.forEach((c, i) => {
    const o = (c ?? {}) as Record<string, unknown>;
    let id = slug(o.id) || slug(o.name) || `c${i + 1}`;
    while (out.some((x) => x.id === id) || ["crowd", "all", "stage"].includes(id)) id += i + 1;
    out.push({
      id, name: text(o.name, 20) || id,
      skin: hex(o.skin, pick(SKINS, i + 1)), shirt: hex(o.shirt, pick(SHIRTS, i * 2)), pants: hex(o.pants, pick(PANTS, i)),
      hair: HAIRS.includes(String(o.hair)) ? String(o.hair) : pick(HAIRS, i * 2), hairColor: hex(o.hairColor, ["#3a2412", "#d93a7b", "#e8c21f", "#1f1f1f"][i % 4]),
      start: num(o.start, 20 + i * 40, 0, 100), face: ["left", "right", "camera"].includes(String(o.face)) ? String(o.face) : i === 0 ? "right" : "left",
      ...(TRAITS.includes(String(o.trait)) ? { trait: String(o.trait) } : {}),
    });
  });
  if (!out.length) out.push({ id: "hero", name: "Hero", skin: SKINS[0], shirt: SHIRTS[0], pants: PANTS[0], hair: "cap", hairColor: "#3a2412", start: 25, face: "right" });
  return out;
}

/** Checks a storyboard the writer made for a funny story and returns one the engine can play. Throws when it is not usable. */
export function normalizeFunny(raw: unknown, style: "ai" | "roblox", opts: { allowTreasure?: boolean } = {}): Board {
  const r = (raw ?? {}) as Record<string, unknown>;
  const cast = cleanCast(r.cast);
  const crowdCount = Math.round(num((r.crowd as { count?: unknown } | null)?.count, 0, 0, 12));
  const crowd = crowdCount > 0 ? { count: crowdCount } : null;
  const setting = SETTINGS.includes(String(r.setting)) ? String(r.setting) : "meadow";

  const props: Prop[] = [];
  for (const p of (Array.isArray(r.props) ? r.props : []).slice(0, 12)) {
    const o = (p ?? {}) as Record<string, unknown>;
    const kind = String(o.kind ?? "");
    if (!PROP_KINDS.includes(kind)) continue;
    if (style === "roblox" && REAL_KINDS.includes(kind)) continue; // hands and tables are drawn only by the 2D cartoon look
    if (!opts.allowTreasure && ["chest", "hole", "shovel", "food"].includes(kind)) continue; // buried treasure and pie only when the idea is about them
    let id = slug(o.id) || `${kind}${props.length + 1}`;
    while (props.some((x) => x.id === id) || cast.some((c) => c.id === id) || ["crowd", "all", "stage"].includes(id)) id += "2";
    const prop: Prop = { id, kind, x: num(o.x, 50, 2, 98), z: num(o.z, kind === "tree" || kind === "house" ? 0.55 : 0.2, 0, 0.9) };
    if (o.hidden === true || kind === "chest") prop.hidden = true;
    if (kind === "food") { prop.food = FOODS.includes(String(o.food)) ? String(o.food) : "pie"; prop.hidden = true; }
    if (kind === "ladder") prop.h = num(o.h, 120, 60, 170);
    if (kind === "sign") prop.text = text(o.text, 14);
    if (ICON_KINDS.includes(kind)) { prop.text = text(o.text, 12); prop.hidden = o.hidden === true; }
    if (REAL_KINDS.includes(kind)) { prop.hidden = o.hidden === true; prop.z = num(o.z, 0.15, 0, 0.6); }
    if (kind === "cable") {
      prop.x2 = num(o.x2, Math.min(98, prop.x + 30), prop.x + 10, 98); prop.hidden = o.hidden === true; prop.z = num(o.z, 0.15, 0, 0.5);
      if (/^#[0-9a-fA-F]{6}$/.test(String(o.color ?? ""))) prop.color = String(o.color);
    }
    if (kind === "shovel") prop.hidden = true;
    props.push(prop);
  }
  // real-size objects: a table is drawn before what stands on it, and what is "on" a table shares its place
  props.sort((a, b) => Number(b.kind === "table") - Number(a.kind === "table"));
  for (const p of props) {
    if (!REAL_KINDS.includes(p.kind)) continue;
    const rawP = ((r.props as Record<string, unknown>[] | undefined) ?? []).find((q) => slug(q.id) === p.id);
    const onId = slug(rawP?.on);
    const tb = onId ? props.find((q) => q.id === onId && q.kind === "table") : undefined;
    if (tb && p.kind !== "table") { p.on = tb.id; p.x = tb.x; p.z = tb.z; }
  }
  // pictures standing too close would hide each other: spread them along the stage
  const pics = props.filter((p) => ICON_KINDS.includes(p.kind)).sort((a, b) => a.x - b.x);
  for (let i = 1; i < pics.length; i++) if (pics[i].x - pics[i - 1].x < 17 && Math.abs(pics[i].z - pics[i - 1].z) < 0.3) pics[i].x = Math.min(96, pics[i - 1].x + 17);
  // people stand BESIDE a picture, never in front of it, and not on top of each other
  const picsAll = props.filter((p) => ICON_KINDS.includes(p.kind));
  for (const c of cast) {
    for (const pic of picsAll) if (Math.abs(c.start - pic.x) < 24) c.start = num(pic.x + (c.start >= pic.x ? 1 : -1) * 26, c.start, 6, 94);
  }
  for (const c of cast) for (const pic of picsAll) if (Math.abs(c.start - pic.x) < 20) c.start = num(pic.x + (pic.x > 50 ? -1 : 1) * 26, c.start, 6, 94);
  const byStart = cast.slice().sort((a, b) => a.start - b.start);
  for (let i = 1; i < byStart.length; i++) if (byStart[i].start - byStart[i - 1].start < 26) byStart[i].start = Math.min(94, byStart[i - 1].start + 26);
  const propById = (id: string) => props.find((p) => p.id === id);
  for (const p of props) if (p.kind === "food") {
    const from = slug((((raw as Record<string, unknown>).props as Record<string, unknown>[] | undefined) ?? []).find((q) => slug(q.id) === p.id)?.from);
    if (from && propById(from)?.kind === "chest") p.from = from;
  }

  const castIds = cast.map((c) => c.id);
  const resolveWho = (w: unknown): string | null => {
    const s = String(w ?? "").trim();
    const sl = slug(s);
    if (sl === "crowd" || sl === "everyone" || sl === "people" || sl === "townspeople") return crowd ? "crowd" : null;
    if (sl === "all" || sl === "stage") return sl;
    if (castIds.includes(sl)) return sl;
    const byName = cast.find((c) => c.name.toLowerCase() === s.toLowerCase());
    if (byName) return byName.id;
    if (propById(sl)) return sl;
    if (["me", "i", "narrator", "hero", "main", "protagonist"].includes(sl)) return cast[0].id;
    return null;
  };
  const resolveRef = (v: unknown): string | null => {
    const sl = slug(v);
    if (castIds.includes(sl) || propById(sl)) return sl;
    return null;
  };

  const beats: Beat[] = [];
  const BEAT_COUNT_MAX = 14; void BEAT_COUNT_MAX;
  for (const b of (Array.isArray(r.beats) ? r.beats : []).slice(0, 14)) {
    const o = (b ?? {}) as Record<string, unknown>;
    const line = text(o.line, 240);
    if (!line) continue;
    const cam = (o.cam ?? {}) as Record<string, unknown>;
    const shot = shotIds().includes(String(cam.shot)) ? String(cam.shot) : "medium";
    const focusOf = (v: unknown): string | number => { if (typeof v === "number") return num(v, 50, 0, 100); const f = resolveWho(v); return f && f !== "stage" && f !== "all" && f !== "crowd" ? f : "all"; };
    const focus = focusOf(cam.focus);
    const acts: Act[] = [];
    for (const a of (Array.isArray(o.acts) ? o.acts : []).slice(0, 14)) {
      const ao = (a ?? {}) as Record<string, unknown>;
      const who = resolveWho(ao.who);
      const act = String(ao.do ?? "").toLowerCase().trim().replace(/^(is |starts? )/, "");
      if (!who) continue;
      const out: Act = { who, do: act };
      const from = num(ao.from, 0, 0, 0.95), until = num(ao.until, 1, 0.05, 1);
      out.from = from; out.until = Math.max(until, from + 0.05);
      if (who === "stage") { if (act !== "confetti") continue; acts.push(out); continue; }
      const isProp = Boolean(propById(who));
      if (isProp) { if (!PROP_ACTS.includes(act)) continue; acts.push(out); continue; }
      if (!ACTOR_ACTS.includes(act)) continue;
      if (typeof ao.to === "number") out.to = num(ao.to, 50, 0, 100);
      else { const t = resolveRef(ao.to); if (t) out.to = t; else if (typeof ao.to === "string" && Number.isFinite(Number(ao.to))) out.to = num(ao.to, 50, 0, 100); }
      const pr = resolveRef(ao.prop);
      if (pr && propById(pr)) out.prop = pr;
      const tg = resolveRef(ao.target);
      if (tg) out.target = tg;
      if (["left", "right", "camera", "away"].includes(String(ao.face))) out.face = String(ao.face);
      else { const f = resolveRef(ao.face); if (f && (castIds.includes(f) || ICON_KINDS.includes(propById(f)?.kind ?? ""))) out.face = f; }
      if (act === "point" && !out.face && tg && propById(tg)) out.face = tg;
      if (out.to !== undefined && typeof out.to === "string") { const tp = propById(out.to); if (tp && (ICON_KINDS.includes(tp.kind) || ["tree", "house", "sign"].includes(tp.kind))) out.gap = 24; }
      if (act === "eat") { const food = out.prop && propById(out.prop)?.kind === "food" ? out.prop : props.find((p) => p.kind === "food")?.id; if (!food) continue; out.prop = food; out.bites = Math.round(num(ao.bites, 4, 2, 6)); }
      if (act === "dig") { const hole = out.target && propById(out.target)?.kind === "hole" ? out.target : props.find((p) => p.kind === "hole")?.id; if (!hole) continue; out.target = hole; const sh = props.find((p) => p.kind === "shovel"); if (sh && !out.prop) out.prop = sh.id; }
      if (act === "climb") { const lad = out.prop && propById(out.prop)?.kind === "ladder" ? out.prop : props.find((p) => p.kind === "ladder")?.id; if (!lad) continue; out.prop = lad; if (ao.dir === "down") out.dir = "down"; }
      if (act === "take" || act === "hold" || act === "put") {
        const item = out.prop && HANDY_KINDS.includes(propById(out.prop)?.kind ?? "") ? out.prop : null;
        if (!item) continue;
        if (act === "put") { const tb = out.target && propById(out.target)?.kind === "table" ? out.target : props.find((q) => q.kind === "table")?.id; if (tb) out.target = tb; else delete out.target; }
        else delete out.target;
      }
      if (act === "face" && !out.face) continue;
      if (who === "crowd" && ["dig", "eat"].includes(act)) continue;
      acts.push(out);
    }
    const camOut: Cam = { shot, focus };
    if (CAM_MOVES.includes(String(cam.move))) camOut.move = String(cam.move);
    if (Number.isFinite(Number(cam.speed)) && cam.speed !== undefined) camOut.speed = num(cam.speed, 1, 0.5, 2);
    if (["smooth", "abrupt", "linear"].includes(String(cam.ease))) camOut.ease = String(cam.ease);
    const th = (cam.then ?? null) as Record<string, unknown> | null;
    if (th && shotIds().includes(String(th.shot))) camOut.then = { shot: String(th.shot), focus: focusOf(th.focus ?? focus), at: num(th.at, 0.6, 0.3, 0.8) };
    const beat: Beat = { line, caption: text(o.caption, 46) || shortCaption(line), cam: camOut, acts };
    const sp = resolveWho(o.speaker); if (sp && castIds.includes(sp)) beat.speaker = sp;
    const lc = resolveLoc(o.loc); if (lc) beat.loc = lc;
    const td = todOf(o.tod); if (td) beat.tod = td;
    if (TRANS.includes(String(o.trans))) beat.trans = String(o.trans);
    if (CAP_ANIMS.includes(String(o.capAnim))) beat.capAnim = String(o.capAnim);
    if (o.emo && typeof o.emo === "object") {
      const em: Record<string, string> = {};
      for (const [k, v] of Object.entries(o.emo as Record<string, unknown>)) { const who = resolveWho(k), ex = exprOf(v); if (who && castIds.includes(who) && ex) em[who] = ex; }
      if (Object.keys(em).length) beat.emo = em;
    }
    const cutRaw = (o.cut ?? o.cutaway) as Record<string, unknown> | undefined;
    if (cutRaw && typeof cutRaw === "object") {
      const ck = String(cutRaw.kind ?? "").toLowerCase();
      if (ICON_KINDS.includes(ck)) beat.cut = { kind: ck, ...(cutRaw.text ? { text: text(cutRaw.text, 12) } : {}), ...(cutRaw.tag === "imagine" || cutRaw.tag === "real" ? { tag: cutRaw.tag as "real" | "imagine" } : {}) };
    }
    const fxs: Fx[] = [];
    for (const f of (Array.isArray(o.fx) ? o.fx : []).slice(0, 2)) { const fo = (f ?? {}) as Record<string, unknown>; const k = String(fo.k ?? fo.kind ?? ""); if (!FX_KINDS.includes(k)) continue; const who = resolveWho(fo.who); fxs.push({ k, ...(who && castIds.includes(who) ? { who } : {}), at: num(fo.at, 0.5, 0, 0.95), ...(fo.text ? { text: text(fo.text, 14).toUpperCase() } : {}) }); }
    if (fxs.length) beat.fx = fxs;
    beats.push(beat);
  }
  if (beats.length < 3) throw new Error("The writer did not return a usable storyboard (fewer than 3 usable beats).");

  // Props that start hidden must appear before they are used, and a chest must rise out of the ground.
  for (const p of props) {
    if (!p.hidden || p.kind === "shovel") continue;
    const uses = (b: Beat) => b.acts.some((a) => a.who === p.id || a.prop === p.id || a.target === p.id);
    const first = beats.findIndex(uses);
    if (first < 0) continue;
    const fb = beats[first];
    if (!beats.some((b) => b.acts.some((a) => a.who === p.id && a.do === "appear"))) fb.acts.unshift({ who: p.id, do: "appear", from: 0, until: 0.15 });
    if (p.kind === "chest" && !beats.some((b) => b.acts.some((a) => a.who === p.id && a.do === "rise"))) fb.acts.push({ who: p.id, do: "rise", from: 0, until: 0.5 });
  }
  // A hole is never hidden: the dig acts open it.
  for (const p of props) if (p.kind === "hole") delete p.hidden;
  const board: Board = { title: text(r.title, 80), style, setting, cast, crowd, props, beats };
  const bl = resolveLoc(r.loc); if (bl) board.loc = bl;
  const bt = todOf(r.tod); if (bt) board.tod = bt;
  if (MOOD_IDS.includes(String(r.mood))) board.mood = String(r.mood);
  repairBoard(board);
  return board;
}


// ---------------------------------------------------------------- editing: variety, reactions, effects
const SHOT_POOL = ["medium", "close", "low", "over_shoulder", "high", "dolly_in", "tracking", "dutch", "medium_wide", "extreme_close", "orbit", "crane", "pov", "dolly_out", "birds_eye", "wide"];
const NEED_FOCUS = ["over_shoulder", "pov", "tracking", "orbit"];
const CHANGE_TRANS = ["crossfade", "fade_black", "swipe", "slide", "whip", "zoom", "reveal", "blur", "glitch", "fade"];
const REACTIONS = ["look", "think", "smug", "shrug", "tilt", "surprised", "laugh", "look"];
const wordsOf = (t: string) => t.trim().split(/\s+/).filter(Boolean);

function fxFor(line: string, last: boolean): { k: string; text?: string } | null {
  if (/\b(meanwhile|later|next day|hours later|minutes later|the next morning|that night)\b/i.test(line)) return { k: "meanwhile", text: /meanwhile/i.test(line) ? "MEANWHILE..." : "LATER..." };
  if (/\b(boom|bam|crash|bang|slam|smash|explod|punch|kick)/i.test(line)) return { k: "impact", text: "BAM!" };
  if (/\b(no way|oh no|uh oh|wait|what\?|impossible|can't be)\b/i.test(line)) return { k: "shock" };
  if (/\b(angry|furious|mad|so annoyed|hate)\b/i.test(line)) return { k: "anger" };
  if (/\b(sweat|nervous|awkward|scared|afraid|um+|uh+|worried)\b/i.test(line)) return { k: "sweat" };
  if (/\?/.test(line)) return { k: "question" };
  if (/\b(run|rush|fast|speed|hurry|race|zoom)\b/i.test(line)) return { k: "speed" };
  if (last) return { k: "impact", text: "BOOM!" };
  return null;
}

/** Makes the edit of a storyboard varied and complete: shots that are not repeated, transitions that fit the story, effects, caption styles and a reaction for everybody on stage. Deterministic. */

// ---------------------------------------------------------------- visual storytelling: every important thing a line names is SHOWN
// word the narrator says -> the picture that shows it. The real-size props (a small phone in a hand) count as showing "phone" too.
const SHOW_WORDS: { re: RegExp; kind: string; also?: string[] }[] = [
  { re: /\b(vibrat\w*|buzz\w*|motor)\b/i, kind: "motor" },
  { re: /\b(bees?|wasp)\b/i, kind: "bee" },
  { re: /\b(phones?|smartphones?|mobile|cell ?phone|iphone|android)\b/i, kind: "phone", also: ["mobile"] },
  { re: /\b(laptop|monitor|screen)\b/i, kind: "computer", also: ["pc"] },
  { re: /\b(computers?|pc|desktop|gaming pc)\b/i, kind: "pc", also: ["computer"] },
  { re: /\b(wi-?fi|internet|signal|network)\b/i, kind: "wifi", also: ["router"] },
  { re: /\b(router|modem)\b/i, kind: "router", also: ["wifi"] },
  { re: /\b(cloud|cloud storage)\b/i, kind: "cloud" },
  { re: /\b(servers?|data ?cent(er|re))\b/i, kind: "server" },
  { re: /\b(globe|world|earth|planet|countries|worldwide)\b/i, kind: "globe" },
  { re: /\b(idea|light ?bulb|bulb|brainstorm)\b/i, kind: "bulb" },
  { re: /\b(gears?|engine|mechanism|machine|cogs?)\b/i, kind: "gear" },
  { re: /\b(rockets?|launch\w*|spaceship)\b/i, kind: "rocket" },
  { re: /\b(chips?|processor|cpu|gpu|microchip)\b/i, kind: "chip" },
  { re: /\b(locks?|password|encrypt\w*|secure|security)\b/i, kind: "lock" },
  { re: /\b(folders?|files?|documents?)\b/i, kind: "folder" },
  { re: /\b(books?|pages?|reading)\b/i, kind: "book" },
];
function shownKinds(b: Board, i: number): Set<string> {
  const out = new Set<string>();
  for (const p of b.props) {
    const shown = !p.hidden || b.beats.slice(0, i + 1).some((x) => x.acts.some((a) => a.who === p.id && a.do === "appear"));
    if (shown) out.add(p.kind);
  }
  const c = b.beats[i].cut; if (c) out.add(c.kind);
  if (b.beats[i].acts.some((a) => a.do === "vibrate")) out.add("motor"); // a buzzing phone on screen shows the buzz
  return out;
}
/** What the line names but the picture does not show yet (muted, the story must still be understood). */
export function unshown(b: Board, i: number): { kind: string; imagine: boolean }[] {
  const line = b.beats[i].line, have = shownKinds(b, i), out: { kind: string; imagine: boolean }[] = [];
  const imagine = /\b(imagine|pretend|picture a|as if|like a|suppose|what if)\b/i.test(line);
  for (const w of SHOW_WORDS) { if (!w.re.test(line)) continue; if (have.has(w.kind) || (w.also ?? []).some((k) => have.has(k))) continue; if (out.some((x) => x.kind === w.kind)) continue; out.push({ kind: w.kind, imagine: imagine && /\b(bees?|wasp)\b/i.test(line) ? true : imagine }); }
  return out;
}
/** Adds a cut-away card (the real mechanism, or an imagined comparison that says so) for the most important thing a beat names and does not show. */
function addCutaways(b: Board) {
  let lastCut = -9;
  b.beats.forEach((bt, i) => {
    if (bt.cut) { lastCut = i; return; }
    const miss = unshown(b, i)[0];
    if (!miss) return;
    const prev = b.beats[i - 1]?.cut;
    if (i - lastCut < 2 && !(prev && prev.kind === miss.kind)) return; // the same card may carry on into the next beat, a different one waits
    bt.cut = { kind: miss.kind, ...(miss.kind === "bee" || miss.imagine ? { tag: "imagine" as const } : miss.kind === "motor" ? { tag: "real" as const } : {}) };
    if (prev && prev.kind === bt.cut.kind) { prev.until = 1; bt.cut.at = 0; }
    lastCut = i;
  });
}

// every important verb the line says is an action somebody does (the story works with the sound off)
const SHOW_VERBS: { re: RegExp; act: string }[] = [
  { re: /\b(run|runs|ran|running|sprint\w*|race[sd]?)\b/i, act: "run" }, { re: /\b(walk\w*|stroll\w*|went|goes|going to)\b/i, act: "walk" },
  { re: /\b(jump\w*|leap\w*|hop\w*)\b/i, act: "jump" }, { re: /\b(danc\w*)\b/i, act: "dance" }, { re: /\b(laugh\w*|giggl\w*|haha)\b/i, act: "laugh" },
  { re: /\b(cry|cries|cried|crying|sob\w*)\b/i, act: "cry" }, { re: /\b(wave[sd]?|waving|hello there|goodbye|bye)\b/i, act: "wave" },
  { re: /\b(point\w*)\b/i, act: "point" }, { re: /\b(sit|sits|sat|sitting)\b/i, act: "sit" }, { re: /\b(fall|falls|fell|falling|trip\w*)\b/i, act: "fall" },
  { re: /\b(cheer\w*|celebrat\w*|hooray|yay)\b/i, act: "cheer" }, { re: /\b(clap\w*|applaud\w*)\b/i, act: "clap" },
];
const FILLER_ACTS = ["idle", "look", "tilt", "think", "smug", "shrug"];
function addVerbActions(b: Board) {
  for (const bt of b.beats) {
    const who = bt.speaker && b.cast.some((c) => c.id === bt.speaker) ? bt.speaker : b.cast[0]?.id;
    if (!who) continue;
    for (const v of SHOW_VERBS) {
      if (!v.re.test(bt.line) || bt.acts.some((a) => a.do === v.act)) continue;
      if (bt.acts.some((a) => a.who === who && !FILLER_ACTS.includes(a.do) && !["walk", "run"].includes(a.do) || (a.who === who && a.do === "point"))) continue; // that person is already doing something real
      bt.acts = bt.acts.filter((a) => !(a.who === who && FILLER_ACTS.includes(a.do)));
      bt.acts.push({ who, do: v.act, from: 0.05, until: 0.95, ...(v.act === "run" || v.act === "walk" ? { to: Math.max(14, Math.min(80, (b.cast.find((c) => c.id === who)?.start ?? 40) + (who === b.cast[0].id ? 30 : -30))) } : {}) });
      break;
    }
  }
}


/** A person who takes or puts down something first walks up to it (a hand only reaches about an arm's length). */
function approachObjects(b: Board) {
  const pos = new Map<string, number>(b.cast.map((c) => [c.id, c.start]));
  for (const bt of b.beats) {
    const extra: Act[] = [];
    for (const a of bt.acts) {
      if (typeof a.to === "number" && (a.do === "walk" || a.do === "run")) pos.set(a.who, a.to);
      if (a.do !== "take" && a.do !== "put") continue;
      const item = b.props.find((p) => p.id === a.prop), tb = a.do === "put" && a.target ? b.props.find((p) => p.id === a.target) : item?.on ? b.props.find((p) => p.id === item.on) : item;
      if (!item || !tb) continue;
      const me = pos.get(a.who) ?? 40, tx = tb.x, stand = Math.max(14, Math.min(80, tx + (me <= tx ? -13 : 13)));
      if (Math.abs(me - stand) > 9 && !bt.acts.some((w) => w.who === a.who && (w.do === "walk" || w.do === "run"))) {
        extra.push({ who: a.who, do: "walk", to: stand, from: 0, until: 0.48 } as Act);
        a.from = Math.max(a.from ?? 0, 0.52); a.until = Math.max(a.until ?? 1, 0.95);
        pos.set(a.who, stand);
      }
    }
    bt.acts.push(...extra);
  }
}

/** Objects only move the way the story says: nothing is put down that was never held, nothing is taken twice without a put in between. */
function fixObjectFlow(b: Board) {
  const state = new Map<string, string | null>(); // prop id -> who holds it now
  for (const bt of b.beats) {
    bt.acts = bt.acts.filter((a) => {
      if (!a.prop || !["take", "hold", "put"].includes(a.do)) return true;
      const by = state.get(a.prop) ?? null;
      if (a.do === "put") { if (by !== a.who) return false; state.set(a.prop, null); return true; }
      if (by && by !== a.who) return false; // somebody else still holds it
      state.set(a.prop, a.who); return true;
    });
  }
}

export function repairBoard(b: Board): Board {
  const casts = b.cast.map((c) => c.id), n = b.beats.length;
  let curLoc = b.loc ?? "", sinceChange = 0;
  const lastTrans: string[] = [];
  b.beats.forEach((bt, i) => {
    const prev = b.beats[i - 1], prev2 = b.beats[i - 2];
    if (!bt.speaker || !casts.includes(bt.speaker)) bt.speaker = typeof bt.cam.focus === "string" && casts.includes(bt.cam.focus) && casts.length > 1 && i % 2 === 0 ? bt.cam.focus : casts[i % casts.length];
    // shots: never the same one twice in a row, and the shots that need a person (over the shoulder, point of view...) get one
    if (prev && prev.cam.shot === bt.cam.shot) {
      const avoid = [prev.cam.shot, prev2?.cam.shot, bt.cam.shot];
      const alt = SHOT_POOL.filter((x) => !avoid.includes(x) && shotIds().includes(x));
      bt.cam.shot = alt[(i * 3) % alt.length] ?? bt.cam.shot;
    }
    if (bt.cam.shot === "over_shoulder" && casts.length < 2) bt.cam.shot = "close";
    if (NEED_FOCUS.includes(bt.cam.shot) && !(typeof bt.cam.focus === "string" && casts.includes(bt.cam.focus))) bt.cam.focus = bt.speaker;
    // transitions
    if (bt.loc) { if (curLoc && bt.loc !== curLoc) sinceChange = 0; curLoc = bt.loc; }
    const changed = Boolean(bt.loc) && i > 0 && sinceChange === 0;
    sinceChange++;
    if (i === 0) bt.trans = "cut";
    else {
      if (bt.trans && bt.trans !== "cut" && lastTrans.slice(-2).includes(bt.trans)) bt.trans = undefined;
      if (!bt.trans) bt.trans = changed ? (CHANGE_TRANS.filter((x) => !lastTrans.slice(-2).includes(x))[(i * 5) % (CHANGE_TRANS.length - 2)] ?? "fade_black") : "cut";
    }
    lastTrans.push(bt.trans);
    // how the caption appears
    if (!bt.capAnim || bt.capAnim === prev?.capAnim) bt.capAnim = CAP_ANIMS.filter((x) => x !== prev?.capAnim && x !== prev2?.capAnim)[(i * 2) % (CAP_ANIMS.length - 2)] ?? "pop";
    // everybody on stage does something: whoever is not talking reacts to it
    if (!bt.acts.some((a) => a.who === "all")) {
      casts.forEach((id, k) => { if (id !== bt.speaker && !bt.acts.some((a) => a.who === id)) { const trait = b.cast[k]?.trait; const r = trait === "nervous" ? "scared" : trait === "dumb" ? "tilt" : trait === "sarcastic" ? "smug" : REACTIONS[(i + k) % REACTIONS.length]; bt.acts.push({ who: id, do: r, from: 0, until: 1 }); } });
    }
  });
  // faces: the speaker wears what the line says, everybody else reacts to it (a writer's own choice is kept)
  b.beats.forEach((bt, i) => {
    const em = { ...(bt.emo ?? {}) };
    b.cast.forEach((c, k) => {
      if (em[c.id]) return;
      const mine = bt.acts.filter((a) => a.who === c.id || a.who === "all").map((a) => a.do);
      const fx = (bt.fx ?? []).filter((f) => !f.who || f.who === c.id).map((f) => f.k);
      if (c.id === bt.speaker) em[c.id] = moodFace(bt.line, mine, fx, c.trait);
      else {
        const said = moodFace(bt.line, [], [], undefined);
        const react = moodFace("", mine, fx, c.trait);
        em[c.id] = react !== "neutral" ? react : said === "laughing" || said === "excited" || said === "happy" ? "happy" : said === "sad" || said === "crying" ? "sad" : said === "angry" || said === "furious" ? "scared" : said === "neutral" ? (i + k) % 3 === 0 ? "curious" : "neutral" : "curious";
      }
    });
    bt.emo = em;
  });
  // not enough transitions for a story this long: use quick ones inside a place as well
  const want = Math.max(2, Math.floor((n - 1) / 3));
  let have = b.beats.filter((x, i) => i > 0 && x.trans && x.trans !== "cut").length;
  const inside = ["match", "crossfade", "zoom", "whip", "blur"];
  for (let i = 2; i < n && have < want; i += 2) { const x = b.beats[i]; if (x.trans === "cut") { x.trans = inside.find((t) => t !== b.beats[i - 1].trans) ?? "match"; have++; } }
  // comedy effects: at least one for every three beats, at most two in a beat, not the same kind twice in a row
  const need = Math.max(1, Math.floor(n / 3));
  let total = b.beats.reduce((s, x) => s + (x.fx?.length ?? 0), 0);
  const cyc = ["sweat", "question", "shock", "zoom", "impact"];
  b.beats.forEach((bt, i) => {
    if (total >= need && !(i === n - 1 && !bt.fx?.length)) return;
    if ((bt.fx?.length ?? 0) >= 2) return;
    const f = fxFor(bt.line, i === n - 1);
    const lastKind = b.beats[i - 1]?.fx?.[0]?.k;
    let pick: { k: string; text?: string } | null = f && f.k !== lastKind ? f : null;
    if (!pick && total < need) pick = { k: cyc.filter((k) => k !== lastKind)[(i * 2) % (cyc.length - 1)] };
    if (!pick) return;
    bt.fx = [...(bt.fx ?? []), { k: pick.k, who: bt.speaker, at: pick.k === "impact" || pick.k === "shock" ? 0.45 : 0.3, ...(pick.text ? { text: pick.text } : {}) }];
    total++;
  });
  // slow motion for the payoff (once), unless the writer already used it
  if (n >= 4 && !b.beats.some((x) => x.fx?.some((f) => f.k === "slow"))) { const lb = b.beats[n - 1]; if ((lb.fx?.length ?? 0) < 2) lb.fx = [...(lb.fx ?? []), { k: "slow", who: lb.speaker, at: 0.8 }]; }
  for (const bt of b.beats) for (const f of bt.fx ?? []) { if (!f.who || !casts.includes(f.who)) f.who = bt.speaker; if (f.k === "meanwhile" && !f.text) f.text = "MEANWHILE..."; }
  fixObjectFlow(b);
  approachObjects(b);
  addVerbActions(b);
  addCutaways(b);
  return b;
}

// ---------------------------------------------------------------- quality control
export type Quality = { score: number; parts: Record<string, number>; issues: string[] };
const sim = (a: string, b: string) => { const x = new Set(a.toLowerCase().match(/[a-z\u0600-\u06ff]{3,}/g) ?? []), y = new Set(b.toLowerCase().match(/[a-z\u0600-\u06ff]{3,}/g) ?? []); if (!x.size || !y.size) return 0; let c = 0; x.forEach((w) => { if (y.has(w)) c++; }); return c / Math.min(x.size, y.size); };

// ---------------------------------------------------------------- picture check: repairs after the inspector (worker/anim/inspect.js) looked at real frames
export type LayoutIssue = { kind: string; who?: string; a?: string; b?: string; prop?: string; beat: number; t: number };
/** Repairs what the frame inspector found. Returns how many changes were made (0 = nothing more can be done automatically). */
export function fixLayout(b: Board, issues: LayoutIssue[]): number {
  let changed = 0;
  const seen = new Set<string>();
  const propOf = (id?: string) => b.props.find((p) => p.id === id);
  for (const is of issues) {
    const key = `${is.kind}|${is.beat}|${is.who ?? ""}|${is.a ?? ""}|${is.b ?? ""}|${is.prop ?? ""}`;
    if (seen.has(key)) continue; seen.add(key);
    const bt = b.beats[is.beat]; if (!bt) continue;
    if (is.kind === "actor_offscreen") {
      // first stop people from walking out of the frame, then show the whole stage
      let moved = 0;
      for (const bb of b.beats) for (const a of bb.acts) if (typeof a.to === "number" && (a.to > 80 || a.to < 14)) { a.to = Math.max(14, Math.min(80, a.to)); moved++; }
      if (moved) changed += moved;
      else if (bt.cam.shot !== "wide") { bt.cam.shot = "wide"; bt.cam.focus = "all"; delete bt.cam.then; changed++; }
    } else if (is.kind === "caption_covers_face") { if (bt.capPos !== "top") { bt.capPos = "top"; changed++; } }
    else if (is.kind === "card_covers_face") {
      if (bt.cam.shot !== "medium_wide" && bt.cam.shot !== "wide") { bt.cam.shot = "medium_wide"; changed++; } else if (bt.cut) { delete bt.cut; changed++; }
    } else if (is.kind === "text_outside") { if (bt.capAnim !== "fade") { bt.capAnim = "fade"; changed++; } }
    else if (is.kind === "props_overlap") {
      const p = propOf(is.b), q = propOf(is.a); if (p && q && !p.on) { p.x = Math.max(8, Math.min(92, p.x + (p.x >= q.x ? 16 : -16))); changed++; }
    } else if (is.kind === "person_in_front_of_picture") {
      const p = propOf(is.prop), c = b.cast.find((x) => x.id === is.who); if (p && c) { p.x = Math.max(8, Math.min(92, p.x + (p.x >= c.start ? 18 : -18))); changed++; }
    }
  }
  return changed;
}

/** Scores a storyboard from 0 to 100 with plain checks (these are rules, not a second opinion from an AI) and says what is weak, so the writer can fix it. */
export function qualityReport(b: Board): Quality {
  const issues: string[] = [], parts: Record<string, number> = {};
  const n = b.beats.length, first = b.beats[0], last = b.beats[n - 1];
  const clampP = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
  // hook
  let hook = 100; const fw = wordsOf(first.line);
  if (/^\s*(hello|hi|hey|welcome|what'?s up|good (morning|evening)|greetings)\b/i.test(first.line) || /\bguys\b/i.test(first.line)) { hook -= 55; issues.push('The first line is a greeting ("hello guys" style). Start in the middle of the action with a surprising line or question.'); }
  if (fw.length > 16) { hook -= 20; issues.push("The first line is too long for a hook (max 14 words). Make it short and punchy."); }
  if (!/[?!]|\b(never|secret|why|how|what|nobody|worst|best|crazy|wait|only|every|stop)\b|\d/i.test(first.line)) { hook -= 20; issues.push("The first line does not create curiosity. Use a question, a bold claim or something odd."); }
  parts.hook = clampP(hook);
  // places
  const used = new Set(b.beats.map((x) => x.loc).filter(Boolean)), nLoc = used.size || 1;
  let loc = 100;
  if (n >= 6 && nLoc < 2) { loc -= 35; issues.push("The whole story takes place in one location. Use at least 2 or 3 different places with the loc field."); }
  parts.locations = clampP(loc + (nLoc >= 3 ? 0 : 0));
  // camera
  const shots = new Set(b.beats.map((x) => x.cam.shot));
  let cam = 100;
  if (n >= 5 && shots.size < Math.min(5, Math.ceil(n * 0.55))) { cam -= 30; issues.push(`Only ${shots.size} different camera shots are used. Vary them (wide, close, low, over_shoulder, dolly_in, tracking, dutch...).`); }
  if (b.beats.some((x, i) => i && x.cam.shot === b.beats[i - 1].cam.shot)) cam -= 15;
  parts.camera = clampP(cam);
  // dialogue
  let dia = 100;
  for (let i = 1; i < n; i++) for (let j = 0; j < i; j++) if (sim(b.beats[i].line, b.beats[j].line) > 0.72) { dia -= 25; issues.push(`Beats ${j + 1} and ${i + 1} say almost the same thing. Every line must add something new.`); }
  const long = b.beats.filter((x) => wordsOf(x.line).length > 22).length;
  if (long) { dia -= 10 * long; issues.push(`${long} line(s) are longer than 22 words. Keep dialogue short and punchy (6-16 words).`); }
  if (b.cast.length > 1) { const sp = new Set(b.beats.map((x) => x.speaker)); if (sp.size < 2) { dia -= 20; issues.push("Only one character ever talks. Give each character their own lines and personality."); } }
  { const speakers = new Set(b.beats.map((x) => x.speaker)); const silent = b.cast.filter((c) => !speakers.has(c.id)); if (b.cast.length > 1 && silent.length) { dia -= 12 * silent.length; issues.push(`${silent.map((c) => c.name).join(" and ")} never speak${silent.length === 1 ? "s" : ""} and only stand there. Remove them: a story can have one person (or just a narrator), add a character only when the story needs them.`); } }
  parts.dialogue = clampP(dia);
  // visuals: what the narrator names must be on screen (the story has to work with the sound off)
  { const miss = b.beats.map((_, i) => unshown(b, i).length).filter((k) => k > 0).length; const cuts = b.beats.filter((x) => x.cut).length; let vis = 100 - miss * 18; if (cuts > Math.ceil(n * 0.45)) { vis -= 15; issues.push("Too many cut-away cards. Show things with props and actions, and use a card only for something that cannot be shown in the scene."); } if (miss) issues.push(`${miss} beat(s) name a thing that nothing on screen shows. Add a prop ("kind") or a "cut" card for every important noun, and an action for every important verb.`); parts.visuals = clampP(vis); }
  // animation
  const acting = b.beats.filter((x) => x.acts.some((a) => a.do && a.do !== "idle")).length;
  const anim = 100 - Math.max(0, (1 - acting / n) * 80);
  if (acting / n < 0.7) issues.push("Many beats have no action. Give characters something to do (walk, point, jump, react) in every beat.");
  parts.animation = clampP(anim);
  // humour and effects
  const fxn = b.beats.reduce((s, x) => s + (x.fx?.length ?? 0), 0), kinds = new Set(b.beats.flatMap((x) => (x.fx ?? []).map((f) => f.k)));
  parts.humor = clampP(40 + Math.min(40, fxn * 10) + Math.min(20, kinds.size * 7) + (b.beats.some((x) => /[!?]/.test(x.line)) ? 0 : -10));
  // captions
  const longCap = b.beats.filter((x) => x.caption.length > 46 || wordsOf(x.caption).length > 9).length;
  parts.captions = clampP(100 - longCap * 20);
  if (longCap) issues.push("Some captions are too long to read quickly. Keep them to 4-7 words.");
  // editing rhythm
  const tr = b.beats.filter((x, i) => i && x.trans && x.trans !== "cut").map((x) => x.trans), trSet = new Set(tr);
  let edit = 100;
  if (n >= 5 && trSet.size < 2) { edit -= 30; issues.push("The transitions between beats are not varied. Use different ones (fade_black, swipe, slide, zoom, whip, blur, glitch, match, reveal)."); }
  const durs = b.beats.map((x) => wordsOf(x.line).length); if (Math.max(...durs) - Math.min(...durs) < 3 && n >= 5) edit -= 10;
  parts.editing = clampP(edit);
  // ending
  let end = 100;
  if (wordsOf(last.line).length > 18) { end -= 25; issues.push("The last line is too long. End on a short, punchy payoff line."); }
  parts.ending = clampP(end);
  // consistency: the cast and the places are valid by construction, so it checks that every beat has a speaker that exists
  parts.consistency = b.beats.every((x) => !x.speaker || b.cast.some((c) => c.id === x.speaker)) ? 100 : 60;
  const w = { visuals: 1.2, hook: 2, locations: 1, camera: 1.2, dialogue: 1.5, animation: 1.2, humor: 1.2, captions: 0.8, editing: 1, ending: 1, consistency: 0.5 };
  let sum = 0, tw = 0;
  for (const k of Object.keys(w) as (keyof typeof w)[]) { sum += parts[k] * w[k]; tw += w[k]; }
  return { score: Math.round(sum / tw), parts, issues: Array.from(new Set(issues)).slice(0, 8) };
}

function shortCaption(line: string): string {
  const s = line.replace(/\s+/g, " ").trim();
  if (s.length <= 46) return s;
  const cut = s.slice(0, 46);
  return cut.slice(0, Math.max(20, cut.lastIndexOf(" "))) + "...";
}

/** The trending "In this town everyone ... except me" video, built from a fixed shape: the writer only supplies the words. */
export function buildTown(t: EntertainmentType, words: { lines: string[]; captions?: string[]; crowdAction?: string; title?: string }, style: "roblox"): Board {
  const lines = words.lines.map((l) => text(l, 200)).filter(Boolean);
  if (lines.length < 5) throw new Error("The writer did not return the 5 lines of the video.");
  const caps = (words.captions ?? []).map((c) => text(c, 46));
  const crowdAct = ["dance", "climb", "jump", "run", "laugh", "clap", "cheer", "wave"].includes(String(t.crowd || words.crowdAction)) ? String(t.crowd || words.crowdAction) : "dance";
  const party = t.scene === "party" || crowdAct === "dance";
  const ladder = crowdAct === "climb";
  const cast: Cast[] = [{ id: "me", name: "Me", skin: pick(SKINS), shirt: "#1f9fe8", pants: "#2b2b57", hair: "cap", hairColor: "#3a2412", start: 86, face: "left" }];
  const props: Prop[] = [{ id: "house", kind: "house", x: 94, z: 0.72 }];
  if (party) props.push({ id: "disco", kind: "disco", x: 36, z: 0.55 }, { id: "bal", kind: "balloons", x: 8, z: 0.3 });
  if (ladder) props.push({ id: "lad", kind: "ladder", each: "crowd", h: 105, x: 50, z: 0.3 }, { id: "myl", kind: "ladder", h: 55, x: 62, z: 0.12 });
  const crowdAction = (from: number, until: number): Act => (ladder ? { who: "crowd", do: "climb", prop: "lad", from, until } : { who: "crowd", do: crowdAct, from, until });
  const trial: Act[] = ladder
    ? [{ who: "me", do: "think", until: 0.25 }, { who: "me", do: "walk", to: 62, from: 0.25, until: 0.5 }, { who: "me", do: "climb", prop: "myl", from: 0.5, until: 0.82 }, { who: "me", do: "fall", from: 0.82 }]
    : [{ who: "me", do: crowdAct === "dance" || crowdAct === "jump" || crowdAct === "clap" || crowdAct === "wave" ? crowdAct : crowdAct === "run" ? "run" : "cheer", ...(crowdAct === "run" ? { to: 30 } : {}) }];
  const beats: Beat[] = [
    { line: lines[0], caption: caps[0] || shortCaption(lines[0]), cam: { shot: "wide", focus: "all" }, acts: [crowdAction(0.05, 1)] },
    { line: lines[1], caption: caps[1] || shortCaption(lines[1]), cam: { shot: "medium", focus: "me" }, acts: [{ who: "me", do: "sad" }, ladder ? { who: "crowd", do: "cheer" } : crowdAction(0, 1)] },
    { line: lines[2], caption: caps[2] || shortCaption(lines[2]), cam: { shot: "medium", focus: "me" }, acts: [...trial, { who: "crowd", do: crowdAct === "laugh" ? "clap" : "laugh", from: 0.4 }] },
    { line: lines[3], caption: caps[3] || shortCaption(lines[3]), cam: { shot: "medium", focus: "me" }, acts: [{ who: "me", do: "surprised", until: 0.45 }, { who: "me", do: "jump", from: 0.45 }, { who: "crowd", do: "surprised", until: 0.5 }, { who: "crowd", do: "cheer", from: 0.5 }] },
    { line: lines[4], caption: caps[4] || shortCaption(lines[4]), cam: { shot: "wide", focus: "all" }, acts: [{ who: "all", do: "cheer" }, { who: "stage", do: "confetti", from: 0.15 }] },
  ];
  return repairBoard({ title: text(words.title, 80), style, setting: party ? "night" : "town", cast, crowd: { count: ladder ? 8 : 10 }, props, beats, mood: party ? "party" : "comedy" });
}

// ---------------------------------------------------------------- what the writer is told
const BASE_GUIDE = `
STAGE: x runs 0 (left) to 100 (right). z is depth: 0 = front, 1 = far back (characters 0.1-0.4, trees and houses 0.5-0.8).
@@LOCATIONS@@
CAST (1 to 3 people): {"id":"sam","name":"Sam","skin":"#f2b98a","shirt":"#e8531f","pants":"#2f5fb3","hair":"cap|pony|short|long|bald|beanie","hairColor":"#3a2412","start":18,"face":"left|right|camera","trait":"nervous|overconfident|serious|dumb|sarcastic|dramatic"}. Give every person a DIFFERENT trait: it changes how they stand, look and move, so they feel like different characters.
CROWD: null, or {"count": 6-12} for a group of townspeople who act together with who:"crowd".
PROPS (up to 12, each with id, kind, x, z):
 - scenery: tree, house, sign (text up to 14 chars), balloons, disco, ladder (h = height 60-170; each:"crowd" gives every crowd member a ladder).
 - story objects: shovel (carried), hole (what a dig act opens), chest (starts buried: appear, rise, open), food (food: pie|cake|pizza, "from":"<chest id>" makes it fly out of the chest).
 - EXPLAINING PICTURES (these show what the narrator talks about, "text" is an optional short label, up to 12 characters): pc (a whole desktop computer: monitor, keyboard and tower; "text" shows on the screen), computer (a monitor), server (blinking rack), router (sends waves), cloud, globe (turning), phone, bulb (an idea), gear (turning), rocket, book, wifi, chip, lock, folder.
 - REAL-SIZE OBJECTS (drawn at the real size next to a person, use them for everyday things): mobile (a small phone), cup, table ("table" first, then "cup"/"mobile" with "on":"<table id>" so they stand on it). A person can "take" (reach and pick it up: "prop":"<id>"), "hold" (carries it the whole time), and "put" (sets it down, "prop" and "target":"<table id>"). A mobile can also "vibrate" (who = its id: it shakes, lights up and buzzes). Put things in hands and on tables instead of showing a big picture when the story is about an everyday object.
 - PICTURES for hidden things (a cut-away CARD, not a prop): see CUT-AWAYS below. More explaining pictures: motor (a small motor with a spinning off-centre weight: how a phone vibrates), bee (an imagined cartoon).
 - cable: runs along the ground inside a cut-away trench from x to "x2" with blocks of data moving along it ("color" optional). Use it to show cables, roads, pipes, wires, journeys.
 Props can start hidden ("hidden": true) and then "appear". Spread pictures out: keep at least 18 units between neighbours.
LAYOUT: the screen is tall (vertical), so use the stage like a stage: keep everything between x=8 and x=92, people at least 26 units apart, and a person stands BESIDE a picture (22+ units away, turned toward it, using "point"), never in front of it. Never describe a thing as lying around: a computer is a "pc" picture, not loose parts. Use one or two pictures per beat, not all of them at once.
ACTIONS for people (who = a cast id, "crowd" or "all"): walk or run (with "to": a number 0-100 or another id), wave, jump, dance, cheer, clap, laugh, surprised, scared, think, point (use it while explaining a picture), sad, shrug, sit, dig ("target": a hole id, "prop": the shovel id), eat ("prop": a food id, "bites": 3-5), climb ("prop": a ladder id), fall, face ("face":"left|right|camera|away|<id>"), and faces: cry, look (looks around), angry, smug, tilt (head tilt, confused). Use faces to react to what others say.
ACTIONS for props (who = the prop id): appear, vanish, open (chest), rise (chest, out of the ground), grow, shake, vibrate (a mobile only). who:"stage" with do:"confetti" throws confetti.
Every act can have "from" and "until" (0 to 1: the part of the beat it is active).
@@CAMERA@@
VISUAL STORYTELLING (the story must be understood with the sound OFF and no captions): every important noun the narrator says is visible (a prop, an object in a hand, or a cut-away card); every important verb is an action somebody does; relationships are shown (who holds what, what sits on what, who looks at whom). When the inside or the reason of something is explained, add a CUT-AWAY CARD to that beat: "cut": {"kind": motor|bee|gear|chip|wifi|cloud|server|router|globe|bulb|lock|folder|book|pc|computer|phone|rocket, "text": "label up to 12 characters", "tag": "real" (the real mechanism) | "imagine" (an imagined comparison, drawn with the words IMAGINATION - NOT REAL)}. Never show an invented comparison as if it were the truth: a bee inside a phone is "imagine", the motor with the off-centre weight is "real". At most one card every other beat.
SCENE CAST: choose how many people the STORY needs. One person talking to the viewer (or acting alone with an object) is often best: keep that one person and do NOT add a second one only to have company. Two people for a conversation or a conflict, three or a crowd only when the story is about a group. Every person in the cast must speak or matter. If the user gave a character, that person is always in the story.
RULES: what the viewer SEES must match what the narrator SAYS in that beat (say "the cable", show the cable). Use only the objects the idea needs: do NOT dig, bury treasure, open chests or eat pie unless the idea is about that. A person who digs or eats stands about 8-12 units left of the thing, so walk them there first. Only use ids you created. One clear thing per beat, end on a payoff. Never use real people or brands.
@@STORY@@
FORMAT of the answer (the values here are only placeholders, write your own story): {"title":"...","description":"...","tags":["..."],"mood":"comedy","loc":"city_street","tod":"day","cast":[{"id":"a","name":"A","skin":"#f2b98a","shirt":"#2b7fff","pants":"#1e293b","hair":"short","hairColor":"#26150b","start":15,"face":"right","trait":"nervous"}],"crowd":null,"props":[{"id":"p1","kind":"cloud","x":50,"z":0.6,"text":"..."}],"beats":[{"line":"spoken words","caption":"short caption","speaker":"a","loc":"city_street","tod":"day","cam":{"shot":"wide","focus":"all","move":"push","speed":1,"ease":"smooth"},"trans":"cut","capAnim":"pop","emo":{"a":"curious"},"fx":[{"k":"sweat","who":"a","at":0.4}],"acts":[{"who":"a","do":"point"},{"who":"p1","do":"appear"}]}]}`;

function guide(): string {
  let outside = "", inside = "";
  try { const L = locs(); const ids = Object.keys(L); outside = ids.filter((k) => L[k].o).join(", "); inside = ids.filter((k) => !L[k].o).join(", "); } catch { outside = "meadow, city_street, park, beach, forest, desert"; inside = "bedroom, living_room, kitchen, classroom, office"; }
  const locations = `PLACES (each beat can name its place with "loc", and its time with "tod": day | sunset | night | storm; a beat keeps the place of the one before it unless it names a new one; set "loc" and "tod" on the board for the start). Pick places that fit the story and CHANGE place when the story moves.
 - outside and fantasy: ${outside}
 - inside: ${inside}
 A crowded scene = a place plus "crowd". A different mood = a different "tod" (sunset = warm and golden, night = dark with lights, storm = rain and lightning).`;
  const camera = `CAMERA per beat: {"shot": one of ${(() => { try { return shotIds().join("|"); } catch { return "wide|medium|close"; } })()}, "focus": a cast id | a prop id | "all" | a number 0-100, "move": none|push|pull|pan_left|pan_right|tilt_up|tilt_down|drift, "speed": 0.5-2, "ease": smooth|abrupt|linear, "then": {"shot":"close","focus":"<cast id>","at":0.6}}.
 Shots: extreme_close (a face, shock), close, medium, medium_wide, wide (shows the place), extreme_wide, low (hero looks powerful), high (looks small), birds_eye (from above), aerial (descends from the sky: great to OPEN a story), dutch (tilted: tension or madness), over_shoulder (conversations, needs 2 people), pov (what a character sees), tracking (follows somebody who walks or runs), dolly_in (slowly closer: a realisation), dolly_out (slowly away: an awkward end), whip_pan (fast sideways swing), orbit (circles a character), crane (rises: epic), reveal (uncovers something).
 Use at least 4 different shots in a story, never the same shot in two beats in a row, open with a wide, aerial or reveal shot, and use "then" for a quick reaction cut inside a beat (a close shot of the person who just heard something).`;
  const story = `STORY STRUCTURE (very important):
 1. HOOK (beat 1): start in the middle of the action with a surprising, funny or curious line (max 12 words). NEVER start with "hello", "hi guys", "welcome" or "today we will".
 2. SETUP (beats 2-3): who is there and what do they want. 3. DEVELOPMENT: it gets worse, funnier or more interesting; each beat adds something NEW. 4. PAYOFF: the punchline or the answer. 5. ENDING: a short last line that lands (max 10 words).
 DIALOGUE: short and punchy (6-16 words), natural speech, each person has their own voice and trait (the nervous one stammers and worries, the overconfident one brags and is wrong, the serious one is dry, the dumb one misunderstands, the sarcastic one jokes, the dramatic one exaggerates). Set "speaker" on every beat to the cast id of whoever talks. Never repeat a line or an idea.
 PICTURE: every beat changes something you can SEE (a new place, a new shot, an action, a reaction). Make the cast react with faces and actions (surprised, scared, laugh, cry, angry, smug, tilt, look, shrug), never stand still.
 COMEDY EFFECTS (up to 2 per beat in "fx", about one per 2-3 beats, vary them): {"k": zoom (sudden zoom on a face) | shake (camera shake) | freeze (freeze frame with a record scratch) | sweat (sweat drops) | question (big ?) | shock (shock lines and !) | impact (starburst, "text": BAM!) | circle (red circle and arrow around a person, "text") | meanwhile (a title card, "text": MEANWHILE...) | speed (speed lines) | slow (slow motion for the last moment of a beat, after the line was spoken: use it for the payoff, a fall or a catch, once per story) | flash | bw (black and white) | anger, "who": cast id, "at": 0-0.95 (when inside the beat)}.
 TRANSITIONS ("trans" = how the story moves INTO this beat): cut | fade_black (time passes) | crossfade (the two pictures melt into each other: time passing, memories, calm) | fade (dip to white) | swipe | slide | zoom | whip (fast, energetic) | blur (dream) | glitch (technology or chaos) | match | reveal (iris). Use a transition other than cut whenever the place changes, vary them and use at least 2 different ones.
 FACES ("emo": {"<cast id>": "<face>"}, the face each person wears in that beat, it changes from beat to beat): neutral | happy | very_happy | sad | angry | furious | confused | curious | surprised | shocked | scared | nervous | embarrassed | suspicious | disgusted | laughing | crying | thinking | bored | sleepy | excited | sarcastic | smug | unimpressed. The face must match the line and the story moment; the listener reacts with a face too.
 CAPTION STYLE ("capAnim"): pop | fade | typewriter | words (word by word) | bounce | shake (for shouting) | slide; vary them. CAPTION = the key words only (4-7 words, max 40 chars), written in CAPITALS only for the one word to emphasise.
 MOOD of the music ("mood"): happy | party | comedy | suspense | dramatic | calm | action.`;
  return BASE_GUIDE.replace("@@LOCATIONS@@", locations).replace("@@CAMERA@@", camera).replace("@@STORY@@", story);
}
export const STORYBOARD_GUIDE = guide();


