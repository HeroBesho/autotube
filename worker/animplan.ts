// The storyboard of an animated video: who is on stage, what is there, and what everybody does beat by beat.
// The writer (a free AI) only decides the story. This file checks every word of its answer, repairs what it can and refuses what it cannot,
// so the animation engine (worker/anim) only ever receives a storyboard it understands.
import type { EntertainmentType } from "../src/lib/animation";

export type Cast = { id: string; name: string; skin: string; shirt: string; pants: string; hair: string; hairColor: string; start: number; face: string };
export type Prop = { id: string; kind: string; x: number; z: number; hidden?: boolean; food?: string; h?: number; text?: string; from?: string; each?: string; color?: string; x2?: number; speed?: number };
export type Act = { gap?: number; who: string; do: string; to?: number | string; prop?: string; target?: string; face?: string; from?: number; until?: number; bites?: number; dir?: string };
export type Beat = { line: string; caption: string; cam: { shot: string; focus: string | number }; acts: Act[]; t0?: number; t1?: number };
export type Puppet = { w: number; h: number; box: { x: number; y: number; w: number; h: number }; body: string; head: string; neck: { x: number; y: number; r: number }; limbs: { src: string; x: number; y: number; r: number; baseAngle: number; side: 1 | -1 }[] };
export type Board = { puppet?: Puppet; title: string; style: "ai" | "roblox"; setting: string; cast: Cast[]; crowd: { count: number } | null; props: Prop[]; beats: Beat[]; total?: number; face?: string };

export const SETTINGS = ["meadow", "town", "room", "night"];
// pictures that explain things; they match ICON_KINDS in worker/anim/core.js
export const ICON_KINDS = ["pc", "computer", "server", "router", "cloud", "globe", "phone", "bulb", "gear", "rocket", "book", "wifi", "chip", "lock", "folder"];
export const PROP_KINDS = ["tree", "house", "ladder", "chest", "food", "disco", "balloons", "sign", "hole", "shovel", "cable", ...ICON_KINDS];
export const FOODS = ["pie", "cake", "pizza"];
export const HAIRS = ["cap", "pony", "short", "long", "bald", "beanie"];
export const ACTOR_ACTS = ["walk", "run", "wave", "jump", "dance", "cheer", "clap", "laugh", "surprised", "scared", "think", "point", "sad", "shrug", "sit", "dig", "eat", "climb", "fall", "face"];
export const PROP_ACTS = ["appear", "vanish", "open", "rise", "grow", "shake"];
const SHOTS = ["wide", "medium", "close"];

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
    if (!opts.allowTreasure && ["chest", "hole", "shovel", "food"].includes(kind)) continue; // buried treasure and pie only when the idea is about them
    let id = slug(o.id) || `${kind}${props.length + 1}`;
    while (props.some((x) => x.id === id) || cast.some((c) => c.id === id) || ["crowd", "all", "stage"].includes(id)) id += "2";
    const prop: Prop = { id, kind, x: num(o.x, 50, 2, 98), z: num(o.z, kind === "tree" || kind === "house" ? 0.55 : 0.2, 0, 0.9) };
    if (o.hidden === true || kind === "chest") prop.hidden = true;
    if (kind === "food") { prop.food = FOODS.includes(String(o.food)) ? String(o.food) : "pie"; prop.hidden = true; }
    if (kind === "ladder") prop.h = num(o.h, 120, 60, 170);
    if (kind === "sign") prop.text = text(o.text, 14);
    if (ICON_KINDS.includes(kind)) { prop.text = text(o.text, 12); prop.hidden = o.hidden === true; }
    if (kind === "cable") {
      prop.x2 = num(o.x2, Math.min(98, prop.x + 30), prop.x + 10, 98); prop.hidden = o.hidden === true; prop.z = num(o.z, 0.15, 0, 0.5);
      if (/^#[0-9a-fA-F]{6}$/.test(String(o.color ?? ""))) prop.color = String(o.color);
    }
    if (kind === "shovel") prop.hidden = true;
    props.push(prop);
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
  for (const b of (Array.isArray(r.beats) ? r.beats : []).slice(0, 10)) {
    const o = (b ?? {}) as Record<string, unknown>;
    const line = text(o.line, 240);
    if (!line) continue;
    const cam = (o.cam ?? {}) as Record<string, unknown>;
    const shot = SHOTS.includes(String(cam.shot)) ? String(cam.shot) : "medium";
    let focus: string | number = "all";
    if (typeof cam.focus === "number") focus = num(cam.focus, 50, 0, 100);
    else { const f = resolveWho(cam.focus); if (f && f !== "stage" && f !== "all" && f !== "crowd") focus = f; }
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
      if (act === "face" && !out.face) continue;
      if (who === "crowd" && ["dig", "eat"].includes(act)) continue;
      acts.push(out);
    }
    beats.push({ line, caption: text(o.caption, 46) || shortCaption(line), cam: { shot, focus }, acts });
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
  return { title: text(r.title, 80), style, setting, cast, crowd, props, beats };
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
  return { title: text(words.title, 80), style, setting: party ? "night" : "town", cast, crowd: { count: ladder ? 8 : 10 }, props, beats };
}

// ---------------------------------------------------------------- what the writer is told
export const STORYBOARD_GUIDE = `
STAGE: x runs 0 (left) to 100 (right). z is depth: 0 = front, 1 = far back (characters 0.1-0.4, trees and houses 0.5-0.8).
SETTINGS: meadow (grass, sun), town (street), night (street at night), room (inside a room).
CAST (1 to 3 people): {"id":"sam","name":"Sam","skin":"#f2b98a","shirt":"#e8531f","pants":"#2f5fb3","hair":"cap|pony|short|long|bald|beanie","hairColor":"#3a2412","start":18,"face":"left|right|camera"}.
CROWD: null, or {"count": 6-12} for a group of townspeople who act together with who:"crowd".
PROPS (up to 12, each with id, kind, x, z):
 - scenery: tree, house, sign (text up to 14 chars), balloons, disco, ladder (h = height 60-170; each:"crowd" gives every crowd member a ladder).
 - story objects: shovel (carried), hole (what a dig act opens), chest (starts buried: appear, rise, open), food (food: pie|cake|pizza, "from":"<chest id>" makes it fly out of the chest).
 - EXPLAINING PICTURES (these show what the narrator talks about, "text" is an optional short label, up to 12 characters): pc (a whole desktop computer: monitor, keyboard and tower; "text" shows on the screen), computer (a monitor), server (blinking rack), router (sends waves), cloud, globe (turning), phone, bulb (an idea), gear (turning), rocket, book, wifi, chip, lock, folder.
 - cable: runs along the ground inside a cut-away trench from x to "x2" with blocks of data moving along it ("color" optional). Use it to show cables, roads, pipes, wires, journeys.
 Props can start hidden ("hidden": true) and then "appear". Spread pictures out: keep at least 18 units between neighbours.
LAYOUT: the screen is tall (vertical), so use the stage like a stage: keep everything between x=8 and x=92, people at least 26 units apart, and a person stands BESIDE a picture (22+ units away, turned toward it, using "point"), never in front of it. Never describe a thing as lying around: a computer is a "pc" picture, not loose parts. Use one or two pictures per beat, not all of them at once.
ACTIONS for people (who = a cast id, "crowd" or "all"): walk or run (with "to": a number 0-100 or another id), wave, jump, dance, cheer, clap, laugh, surprised, scared, think, point (use it while explaining a picture), sad, shrug, sit, dig ("target": a hole id, "prop": the shovel id), eat ("prop": a food id, "bites": 3-5), climb ("prop": a ladder id), fall, face ("face":"left|right|camera|away|<id>").
ACTIONS for props (who = the prop id): appear, vanish, open (chest), rise (chest, out of the ground), grow, shake. who:"stage" with do:"confetti" throws confetti.
Every act can have "from" and "until" (0 to 1: the part of the beat it is active).
CAMERA per beat: {"shot":"wide|medium|close","focus":"all" | a cast id | a prop id | a number 0-100} (use close on the thing being explained, and vary the shots; the camera moves by itself).
RULES: what the viewer SEES must match what the narrator SAYS in that beat (say "the cable", show the cable). Use only the objects the idea needs: do NOT dig, bury treasure, open chests or eat pie unless the idea is about that. A person who digs or eats stands about 8-12 units left of the thing, so walk them there first. Only use ids you created. One clear thing per beat, end on a payoff. Never use real people or brands.
FORMAT of the answer (the values here are only placeholders, write your own story): {"title":"...","description":"...","tags":["..."],"setting":"room","cast":[{"id":"a","name":"A","skin":"#f2b98a","shirt":"#2b7fff","pants":"#1e293b","hair":"short","hairColor":"#26150b","start":15,"face":"right"}],"crowd":null,"props":[{"id":"p1","kind":"cloud","x":50,"z":0.6,"text":"..."}],"beats":[{"line":"spoken words","caption":"short caption","cam":{"shot":"wide","focus":"all"},"acts":[{"who":"a","do":"point"},{"who":"p1","do":"appear"}]}]}`;

