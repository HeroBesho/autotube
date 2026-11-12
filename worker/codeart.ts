// Pictures drawn by code: retro pixel scenes (built from the sprite library) and flat shape pictures
// (circles, rectangles, triangles). No AI and no downloads: this always works, and it is free.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { writeFile } from "node:fs/promises";
import { SPRITES, PALETTE, SPRITE_NAMES } from "./sprites";
import { kitShapes } from "./library";
import { BACKDROPS, EFFECTS, PIECES, PRIMITIVES, SKY_STOPS, backdrop, drawShapes, effect, fillSky, group, piece, primitive, type Shape } from "./vector";

const run = promisify(execFile);

export const MOVES = ["none", "walk", "jump", "bob", "fly", "slide"] as const;
export type PixelItem = { sprite: string; x: number; y: number; scale: number; flip: boolean; tint: string; move: (typeof MOVES)[number]; to: number; delay: number };
export type SceneObject = { z: "back" | "front"; raw: Record<string, unknown> };
export type PixelArt = {
  kind: "pixel"; smooth?: boolean; sky: string; ground: string; items: PixelItem[]; custom: { name: string; rows: string[] }[]; seed: number;
  backdrop: string; fx: string[]; objects: SceneObject[];
};
export type ShapeItem = { type: "circle" | "rect" | "tri" | "ellipse" | "line"; x: number; y: number; w: number; h: number; color: string; rotate: number };
export type ShapeArt = { kind: "shapes"; bg: string; shapes: ShapeItem[] };
export type CodeArt = PixelArt | ShapeArt;

export const SKIES = ["day", "sunset", "night", "space", "cave", "sea", "dawn", "storm"] as const;
export const GROUNDS = ["grass", "sand", "snow", "stone", "lava", "water", "road", "none"] as const;
export { BACKDROPS, EFFECTS, PIECES, PRIMITIVES };

const num = (v: unknown, lo: number, hi: number, d: number) => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

const COLOR_NAMES: Record<string, string> = {
  red: "#e52521", blue: "#2a52be", green: "#2faa3f", yellow: "#ffd600", orange: "#f7931e", purple: "#8e44ad", pink: "#ff7aa8",
  white: "#ffffff", black: "#111111", gray: "#9a9a9a", grey: "#9a9a9a", brown: "#8b4513", cyan: "#2de2e6", teal: "#1abc9c",
  navy: "#14213d", gold: "#ffc300", skin: "#fcb87b", sky: "#6fb5ff", lime: "#9be000", maroon: "#7b1e1e", beige: "#f1e0c5",
};
function color(v: unknown, d: string): string {
  const s = String(v ?? "").trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(s)) return s;
  if (/^#[0-9a-f]{3}$/.test(s)) return "#" + s.slice(1).split("").map((c) => c + c).join("");
  return COLOR_NAMES[s] ?? d;
}
const rgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const ALIAS: Record<string, string> = {
  mario: "plumber", luigi: "plumber", player: "plumber", hero: "plumber", goomba: "enemy", monster: "enemy", villain: "enemy", mob: "enemy",
  powerup: "mushroom", block: "qblock", questionblock: "qblock", ground: "brick", wall: "brick", moon: "star", planet: "sun", ship: "rocket",
  spaceship: "rocket", vehicle: "car", diamond: "gem", crystal: "gem", health: "heart", life: "heart", prize: "trophy", winner: "trophy",
  gamepad: "controller", console: "controller", joystick: "controller", weapon: "sword", fort: "castle", tower: "castle", plant: "tree", forest: "tree",
};

// ------------------------------------------------------------------ cleaning what the writer sends
export function normCodeArt(raw: unknown, kind: "pixel" | "shapes", seedText: string): CodeArt | undefined {
  const a = raw as Record<string, unknown> | null | undefined;
  if (!a || typeof a !== "object") return undefined;
  if (kind === "pixel") {
    const sky = (SKIES as readonly string[]).includes(String(a.sky)) ? String(a.sky) : "day";
    const ground = (GROUNDS as readonly string[]).includes(String(a.ground)) ? String(a.ground) : "grass";
    const custom: { name: string; rows: string[] }[] = [];
    for (const c of Array.isArray(a.custom) ? a.custom.slice(0, 3) : []) {
      const rows = Array.isArray((c as { rows?: unknown }).rows) ? ((c as { rows: unknown[] }).rows.map((r) => String(r)).slice(0, 20)) : [];
      const name = String((c as { name?: unknown }).name ?? "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 20);
      if (!name || rows.length < 4 || rows.some((r) => r.length < 4 || r.length > 20 || /[^.a-zA-Z]/.test(r) || [...r].some((ch) => ch !== "." && !PALETTE[ch]))) continue;
      custom.push({ name, rows });
    }
    const known = new Set([...SPRITE_NAMES, ...custom.map((c) => c.name)]);
    const items: PixelItem[] = [];
    for (const it of Array.isArray(a.items) ? a.items.slice(0, 12) : []) {
      const o = it as Record<string, unknown>;
      let name = String(o.sprite ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
      name = ALIAS[name] ?? name;
      if (!known.has(name)) name = [...known].find((k) => name && (k.includes(name) || name.includes(k))) ?? "";
      if (!name) continue;
      const x = num(o.x, 0, 100, 50);
      const move = MOVES.find((m) => m === String(o.move ?? "").toLowerCase()) ?? "none";
      items.push({ sprite: name, x, y: num(o.y, 0, 100, -1), scale: num(o.scale, 1, 2, 1) >= 1.5 ? 2 : 1, flip: o.flip === true, tint: o.color || o.tint ? color(o.color ?? o.tint, "") : "", move, to: num(o.to, 0, 100, x), delay: num(o.delay, 0, 20, 0) });
    }
    const objects: SceneObject[] = [];
    for (const ob of Array.isArray(a.objects) ? a.objects.slice(0, 18) : []) {
      const o = ob as Record<string, unknown>;
      const type = String(o.type ?? o.piece ?? "").toLowerCase();
      if (![...PIECES, ...PRIMITIVES, "group"].includes(type as never) && !kitShapes(type)) continue;
      objects.push({ z: o.z === "front" ? "front" : "back", raw: { ...o, type } });
    }
    const bd = (BACKDROPS as readonly string[]).includes(String(a.backdrop)) ? String(a.backdrop) : "none";
    const fx = (Array.isArray(a.fx) ? a.fx : typeof a.fx === "string" ? [a.fx] : []).map((f) => String(f)).filter((f) => (EFFECTS as readonly string[]).includes(f) && f !== "none").slice(0, 3);
    if (items.length === 0 && objects.length === 0 && bd === "none") return undefined;
    return { kind: "pixel", sky, ground, items: items.slice(0, 12), custom, seed: hash(seedText), backdrop: bd, fx, objects };
  }
  const shapes: ShapeItem[] = [];
  for (const s of Array.isArray(a.shapes) ? a.shapes.slice(0, 40) : []) {
    const o = s as Record<string, unknown>;
    const type = (["circle", "rect", "tri", "ellipse", "line"] as const).find((t) => t === String(o.type ?? o.shape).toLowerCase());
    if (!type) continue;
    shapes.push({ type, x: num(o.x, -20, 120, 50), y: num(o.y, -20, 120, 30), w: num(o.w, 0.5, 160, 10), h: num(o.h ?? o.w, 0.5, 160, 10), color: color(o.color, "#888888"), rotate: num(o.rotate, -360, 360, 0) });
  }
  if (shapes.length < 2) return undefined;
  return { kind: "shapes", bg: color(a.bg, "#6fb5ff"), shapes };
}

// ------------------------------------------------------------------ pixel scenes
type Sprite = { w: number; h: number; px: (string | null)[][] };
function sprite(rows: string[]): Sprite {
  const width = Math.max(16, ...rows.map((r) => r.length));
  const grid = rows.map((r) => [...r.padEnd(width, ".")].map((ch) => (ch !== "." && PALETTE[ch] ? PALETTE[ch] : null)));
  let x0 = 99, x1 = -1, y0 = 99, y1 = -1;
  grid.forEach((row, y) => row.forEach((c, x) => { if (c) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }));
  if (x1 < 0) return { w: 1, h: 1, px: [[null]] };
  return { w: x1 - x0 + 1, h: y1 - y0 + 1, px: grid.slice(y0, y1 + 1).map((r) => r.slice(x0, x1 + 1)) };
}

export const GROUND_AT = 0.76;
const SKY: Record<string, string[]> = {
  day: ["#5c94fc", "#6a9efc", "#78a8fc", "#86b2fd", "#94bcfd"],
  sunset: ["#4b2a6b", "#7b3a7e", "#b84a7a", "#f0705a", "#ffa550"],
  night: ["#050a24", "#081238", "#0c1a4d", "#122460", "#1a3070"],
  space: ["#000000", "#02020c", "#05051a", "#08082a", "#0a0a38"],
  cave: ["#1a1410", "#221a14", "#2a2018", "#32261c", "#3a2c20"],
  sea: ["#0a4f8f", "#0f5fa3", "#1470b7", "#1a82c9", "#2394d8"],
};
const GROUND: Record<string, { top: string; top2: string; a: string; b: string }> = {
  grass: { top: "#2faa3f", top2: "#1d7a2b", a: "#c8742c", b: "#8b4513" },
  sand: { top: "#f2dc8c", top2: "#d9bc5e", a: "#e6c77a", b: "#d2ad5a" },
  snow: { top: "#ffffff", top2: "#cfe6ff", a: "#a9c9ea", b: "#8fb2d6" },
  stone: { top: "#9a9a9a", top2: "#6e6e6e", a: "#7d7d7d", b: "#5a5a5a" },
  lava: { top: "#ffb300", top2: "#ff6a00", a: "#e52521", b: "#9b1c13" },
  water: { top: "#6fd0ff", top2: "#2394d8", a: "#1a82c9", b: "#1470b7" },
  road: { top: "#a8a8b4", top2: "#6a6a76", a: "#3a3a44", b: "#34343e" },
};
const darken = (hex: string, k: number) => {
  const [r, g, b] = rgb(hex);
  const h = (x: number) => Math.round(x * (1 - k)).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
};
// A scene with smooth pieces (sun, glow, backdrops, weather) gets a smooth sky; plain scenes keep the retro banded sky.
export const isSmooth = (art: PixelArt) => art.smooth === true || art.objects.length > 0 || art.backdrop !== "none" || art.fx.length > 0 || art.sky === "dawn" || art.sky === "storm";

// t = seconds into the scene, dur = length of the scene (both 0 for a still picture). Returns the grid and where the ground is.
export function pixelPixels(art: PixelArt, gw: number, gh: number, t = 0, dur = 1, scroll = false): Uint8Array {
  const buf = new Uint8Array(gw * gh * 4); // RGBA; the sky is see-through when smooth pieces are drawn behind
  const smooth = isSmooth(art);
  const set = (x: number, y: number, hex: string) => {
    if (x < 0 || y < 0 || x >= gw || y >= gh) return;
    const [r, g, b] = rgb(hex);
    const p = (y * gw + x) * 4;
    buf[p] = r; buf[p + 1] = g; buf[p + 2] = b; buf[p + 3] = 255;
  };
  let s = art.seed || 1;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);

  // sky in 5 hard bands, like old consoles
  const bands = SKY[art.sky] ?? SKY.day;
  if (!smooth) for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) set(x, y, bands[Math.min(4, Math.floor((y / gh) * 5))]);
  if (!smooth && (art.sky === "night" || art.sky === "space")) {
    for (let i = 0; i < Math.round(gw * gh * 0.012); i++) {
      const sx = Math.floor(rnd() * gw), sy = Math.floor(rnd() * gh * 0.8), yel = rnd() < 0.2, ph = rnd() * 6;
      if (Math.sin(t * 2.2 + ph) > -0.6) set(sx, sy, yel ? "#ffd600" : "#ffffff");
    }
  }
  if (!smooth && art.sky === "night") {
    const mx = Math.floor(gw * 0.8), my = Math.floor(gh * 0.2);
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) if (x * x + y * y <= 17 && (x - 2) * (x - 2) + (y - 1) * (y - 1) > 14) set(mx + x, my + y, "#fff1c9");
  }

  // ground
  const gd = GROUND[art.ground];
  const groundTop = gd ? Math.floor(gh * GROUND_AT) : gh;
  if (gd && !smooth) {
    for (let y = groundTop; y < gh; y++) for (let x = 0; x < gw; x++) {
      const d = y - groundTop;
      const xs = scroll ? x + Math.floor(t * 14) : x;
      const mid = Math.floor((gh - groundTop) * 0.55);
      if (art.ground === "road" && d === mid && ((xs >> 2) % 2 === 0)) { set(x, y, "#ffd600"); continue; }
      set(x, y, d === 0 ? gd.top : d === 1 ? gd.top2 : ((xs >> 1) + (d >> 1)) % 2 === 0 ? gd.a : gd.b);
    }
  }

  // a few clouds in a day or sunset sky when the writer did not place any
  if (!smooth && (art.sky === "day" || art.sky === "sunset") && !art.items.some((i) => i.sprite === "cloud")) {
    const c = sprite(SPRITES.cloud);
    for (let k = 0; k < 3; k++) {
      const bx = gw * (0.15 + 0.3 * k + rnd() * 0.1) - t * 2.2 * (1 + k * 0.4);
      const wrapped = ((bx % (gw + 30)) + gw + 30) % (gw + 30) - 15;
      put(c, Math.floor(wrapped), Math.floor(gh * (0.1 + rnd() * 0.15)), false, art.sky === "sunset" ? "#ffd9b0" : undefined);
    }
  }

  function put(sp: Sprite, cx: number, bottom: number, flip: boolean, tint?: string, scale = 1, recolor = "") {
    const w = sp.w * scale, h = sp.h * scale;
    const x0 = Math.round(cx - w / 2), y0 = Math.round(bottom - h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const sx = Math.floor(x / scale), sy = Math.floor(y / scale);
      const c = sp.px[sy][flip ? sp.w - 1 - sx : sx];
      if (!c) continue;
      let out = tint && c === "#ffffff" ? tint : c;
      if (recolor) out = c === "#e52521" ? recolor : c === "#9b1c13" ? darken(recolor, 0.35) : out;
      set(x0 + x, y0 + y, out);
    }
  }

  const customMap = new Map(art.custom.map((c) => [c.name, c.rows]));
  // draw back to front: things that float first, then by how low they stand
  const ordered = art.items.slice().sort((a, b) => a.y - b.y);
  for (const it of ordered) {
    const sp = sprite(customMap.get(it.sprite) ?? SPRITES[it.sprite]);
    const sc = it.scale;
    const prog = Math.min(1, Math.max(0, (t - it.delay) / Math.max(0.5, dur - it.delay - 0.3)));
    if (it.delay > 0 && t < it.delay) continue;
    const ease = prog * prog * (3 - 2 * prog);
    let ix = it.x, bob = 0, flip = it.flip;
    if ((it.move === "walk" || it.move === "fly" || it.move === "slide") && it.to !== it.x) {
      ix = it.x + (it.to - it.x) * (it.move === "slide" ? ease : prog);
      if (it.to < it.x) flip = !it.flip;
    }
    if (it.move === "walk") bob = Math.floor(t * 8) % 2 === 0 ? 0 : 1;
    if (it.move === "fly") bob = Math.round(Math.sin(t * 5) * 1.5);
    if (it.move === "bob") bob = Math.round(Math.sin(t * 3.2) * 1.5);
    if (it.move === "jump") bob = Math.round(Math.abs(Math.sin((Math.PI * t) / 0.9)) * gh * 0.16);
    const bottom0 = it.y < 0 ? (["cloud", "star", "sun", "coin", "heart", "rocket", "gem", "key", "crown", "ghost", "qblock"].includes(it.sprite) ? Math.floor(gh * 0.35) : groundTop + 1) : Math.floor((it.y / 100) * gh);
    const bottom = it.move === "jump" ? bottom0 - bob : bottom0 - (it.move === "walk" ? bob : 0) + (it.move === "fly" || it.move === "bob" ? bob : 0);
    put(sp, Math.floor((ix / 100) * gw), bottom, flip, undefined, sc, it.tint);
  }
  return buf;
}

// ------------------------------------------------------------------ layers
// A scene is drawn as three layers that are stacked by ffmpeg: smooth things behind, the pixel sprites, smooth effects in front.
export type Layers = { back: Uint8ClampedArray; pix: Uint8Array; front: Uint8ClampedArray | null; vw: number; vh: number; gw: number; gh: number };

const objShapes = (raw: Record<string, unknown>, ar: number, t: number): Shape[] =>
  raw.type === "group" ? group(raw, ar, t) : kitShapes(String(raw.type)) ? group({ ...raw, type: "group", shapes: kitShapes(String(raw.type)) }, ar, t) : (PIECES as readonly string[]).includes(String(raw.type)) ? piece(raw, ar) : ([primitive(raw, ar)].filter(Boolean) as Shape[]);

export function sceneShapes(art: PixelArt, ar: number, t: number, z: "back" | "front"): Shape[] {
  const out: Shape[] = [];
  if (z === "back") {
    if (art.backdrop !== "none") out.push(...backdrop(art.backdrop, t, art.seed, GROUND_AT * 100 - 2, ar));
    const gd = GROUND[art.ground];
    if (gd) {
      const top = GROUND_AT * 100 * ar, hh = (1 - GROUND_AT) * 100 * ar;
      out.push({ type: "rect", x: 50, y: top + hh / 2, w: 100, h: hh + 1, color: gd.top2, color2: gd.b, grad: "v" });
      out.push({ type: "rect", x: 50, y: top + 0.7, w: 100, h: 1.6, color: gd.top });
      if (art.ground === "road") for (let i = -1; i < 9; i++) out.push({ type: "rect", x: i * 14 + 4, y: top + hh * 0.55, w: 7, h: 0.9, color: "#ffd600", driftX: 12 });
    }
  }
  for (const o of art.objects) if (o.z === z) out.push(...objShapes(o.raw, ar, t));
  if (z === "front") for (const f of art.fx) out.push(...effect(f, t, art.seed, ar));
  return out;
}

// Gives see-through pixels the colour of their neighbours so smoothing the sprites later leaves no dark fringe.
function bleed(buf: Uint8Array, w: number, h: number): Uint8Array {
  const src = buf.slice();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = (y * w + x) * 4;
    if (src[p + 3]) continue;
    let r = 0, g = 0, b = 0, n = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      const q = (yy * w + xx) * 4;
      if (src[q + 3]) { r += src[q]; g += src[q + 1]; b += src[q + 2]; n++; }
    }
    if (n) { buf[p] = r / n; buf[p + 1] = g / n; buf[p + 2] = b / n; }
  }
  return buf;
}
// ffmpeg filter that scales the sprite layer up smoothly (xBR edge smoothing) and keeps the see-through parts.
export const SMOOTH_SPRITES = (w: number, h: number) =>
  `split[sa][sb];[sa]format=rgb24,xbr=3,scale=${w}:${h}:flags=bicubic[sr];[sb]alphaextract,format=rgb24,xbr=3,scale=${w}:${h}:flags=bicubic,format=gray[sk];[sr][sk]alphamerge`;

export function sceneLayers(art: PixelArt, vw: number, vh: number, gw: number, gh: number, t: number, dur: number, scroll: boolean, extra?: { back?: Shape[]; front?: Shape[] }): Layers {
  const ar = vh / vw;
  const back = new Uint8ClampedArray(vw * vh * 4);
  if (isSmooth(art)) {
    fillSky(back, vw, vh, SKY_STOPS[art.sky] ?? SKY_STOPS.day);
    if (art.sky === "night" || art.sky === "space") drawShapes(back, vw, vh, effect("stars", t, art.seed, ar), t);
    drawShapes(back, vw, vh, [...sceneShapes(art, ar, t, "back"), ...(extra?.back ?? [])], t);
  }
  const hasFront = art.fx.length > 0 || art.objects.some((o) => o.z === "front") || (extra?.front?.length ?? 0) > 0;
  const front = hasFront ? new Uint8ClampedArray(vw * vh * 4) : null;
  if (front) drawShapes(front, vw, vh, [...sceneShapes(art, ar, t, "front"), ...(extra?.front ?? [])], t);
  return { back, pix: bleed(pixelPixels(art, gw, gh, t, dur, scroll), gw, gh), front, vw, vh, gw, gh };
}

// A still picture: the three layers drawn once and stacked.
export async function renderPixel(art: PixelArt, w: number, h: number, out: string, tmp: string): Promise<void> {
  const gw = w > h * 1.4 ? 112 : 72;
  const gh = Math.max(20, Math.round((gw * h) / w));
  const L = sceneLayers(art, w, h, gw, gh, 0.4, 3, false);
  const base = tmp.replace(/\.ppm$/, "");
  const smooth = isSmooth(art);
  await writeFile(`${base}.back`, Buffer.from(L.back.buffer));
  await writeFile(`${base}.pix`, Buffer.from(L.pix));
  const inputs: string[] = [];
  const graph: string[] = [];
  let last = "";
  if (smooth) {
    inputs.push("-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${w}x${h}`, "-i", `${base}.back`);
    graph.push("[0:v]format=rgba[b0]");
    last = "b0";
  } else {
    inputs.push("-f", "lavfi", "-i", `color=c=black:s=${w}x${h},format=rgba`);
    graph.push("[0:v]format=rgba[b0]");
    last = "b0";
  }
  inputs.push("-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${gw}x${gh}`, "-i", `${base}.pix`);
  graph.push(`[1:v]format=rgba,${SMOOTH_SPRITES(w, h)},format=rgba[p0]`, `[${last}][p0]overlay=0:0[o1]`);
  last = "o1";
  if (L.front) {
    await writeFile(`${base}.front`, Buffer.from(L.front.buffer));
    inputs.push("-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${w}x${h}`, "-i", `${base}.front`);
    graph.push(`[2:v]format=rgba[f0]`, `[${last}][f0]overlay=0:0[o2]`);
    last = "o2";
  }
  await run("ffmpeg", ["-y", "-loglevel", "error", ...inputs, "-filter_complex", graph.join(";"), "-map", `[${last}]`, "-frames:v", "1", out], { maxBuffer: 1 << 26 });
}

// ------------------------------------------------------------------ shape pictures
// The writer draws on a canvas 100 wide and (100 * h / w) tall; each shape is placed by its centre.
export function shapePixels(art: ShapeArt, w: number, h: number): Uint8Array {
  const buf = new Uint8Array(w * h * 3);
  const [br, bg, bb] = rgb(art.bg);
  for (let i = 0; i < w * h; i++) { buf[i * 3] = br; buf[i * 3 + 1] = bg; buf[i * 3 + 2] = bb; }
  const u = w / 100;
  const SS = 3;
  for (const s of art.shapes) {
    const cx = s.x * u, cy = s.y * u, hw = (s.w * u) / 2, hh = (s.h * u) / 2;
    const rad = (s.rotate * Math.PI) / 180, cs = Math.cos(-rad), sn = Math.sin(-rad);
    const reach = Math.hypot(hw, hh) + 2;
    const x0 = Math.max(0, Math.floor(cx - reach)), x1 = Math.min(w - 1, Math.ceil(cx + reach));
    const y0 = Math.max(0, Math.floor(cy - reach)), y1 = Math.min(h - 1, Math.ceil(cy + reach));
    const [r, g, b] = rgb(s.color);
    const inside = (px: number, py: number) => {
      const dx = px - cx, dy = py - cy;
      const lx = dx * cs - dy * sn, ly = dx * sn + dy * cs;
      switch (s.type) {
        case "circle": { const rr = Math.min(hw, hh) || hw; return lx * lx + ly * ly <= rr * rr; }
        case "ellipse": return (lx * lx) / (hw * hw) + (ly * ly) / (hh * hh) <= 1;
        case "rect": return Math.abs(lx) <= hw && Math.abs(ly) <= hh;
        case "tri": { // apex on top, base at the bottom
          if (ly < -hh || ly > hh) return false;
          return Math.abs(lx) <= hw * ((ly + hh) / (2 * hh));
        }
        case "line": return Math.abs(lx) <= hw && Math.abs(ly) <= Math.max(1.5, Math.min(hh, 6 * u * 0.2));
      }
    };
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      let hit = 0;
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) if (inside(x + (sx + 0.5) / SS, y + (sy + 0.5) / SS)) hit++;
      if (!hit) continue;
      const a = hit / (SS * SS), p = (y * w + x) * 3;
      buf[p] = Math.round(buf[p] * (1 - a) + r * a); buf[p + 1] = Math.round(buf[p + 1] * (1 - a) + g * a); buf[p + 2] = Math.round(buf[p + 2] * (1 - a) + b * a);
    }
  }
  return buf;
}

export async function renderShapes(art: ShapeArt, w: number, h: number, out: string, tmp: string): Promise<void> {
  await writeFile(tmp, Buffer.concat([Buffer.from(`P6\n${w} ${h}\n255\n`), Buffer.from(shapePixels(art, w, h))]));
  await run("ffmpeg", ["-y", "-loglevel", "error", "-i", tmp, "-frames:v", "1", out]);
}

export async function renderCodeArt(art: CodeArt, w: number, h: number, out: string): Promise<void> {
  const tmp = out.replace(/\.png$/, ".ppm");
  if (art.kind === "pixel") await renderPixel(art, w, h, out, tmp);
  else await renderShapes(art, w, h, out, tmp);
}
