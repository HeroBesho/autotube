// Animated videos made entirely by code: a moving pixel scene, the full-body character moved with motion expressions
// (bounce, shake, tilt, squash) and little pixel marks (sweat, hearts, exclamation...) that follow the character's head.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { join } from "node:path";
import { createWriteStream } from "node:fs";
import { pixelPixels, GROUND_AT, type PixelArt } from "./codeart";

const run = promisify(execFile);

// ------------------------------------------------------------------ the character's emotions
// dx, dy are fractions of the character's height; rot is degrees; sx, sy are size multipliers. All use t (seconds).
type Marks = "excl" | "quest" | "hearts" | "sparks" | "vein" | "tears" | "sweat" | "zzz" | "dots" | "joy" | "none";
export type Emotion = { name: string; description: string; dx: string; dy: string; rot: string; sx: string; sy: string; marks: Marks };

const bounce = (f: number, h: number) => `-${h}*abs(sin(PI*t*${f}))`;
const land = (f: number, a: number) => `pow(1-abs(sin(PI*t*${f})),6)*${a}`;

export const EMOTIONS: Emotion[] = [
  { name: "neutral", description: "talking calmly, explaining a fact", dx: "0", dy: "0.004*sin(2*PI*t/2.4)", rot: "0.6*sin(2*PI*t/3)", sx: "1-0.006*sin(2*PI*t/2.4)", sy: "1+0.012*sin(2*PI*t/2.4)", marks: "none" },
  { name: "happy", description: "cheerful, good news, a nice moment", dx: "0", dy: bounce(1.7, 0.035), rot: "2*sin(2*PI*t*0.85)", sx: `1+${land(1.7, 0.03)}`, sy: `1-${land(1.7, 0.03)}`, marks: "sparks" },
  { name: "excited", description: "very hyped, amazing, cannot wait", dx: "0", dy: bounce(2.4, 0.07), rot: "3*sin(2*PI*t*1.2)", sx: `1+${land(2.4, 0.05)}`, sy: `1-${land(2.4, 0.05)}`, marks: "sparks" },
  { name: "laughing", description: "something funny, a joke, a funny fail", dx: "0", dy: bounce(6, 0.018), rot: "4*sin(2*PI*t*3)", sx: "1", sy: "1+0.02*sin(2*PI*t*6)", marks: "joy" },
  { name: "sad", description: "sad, disappointing, a loss, bad news", dx: "0", dy: "0.012+0.004*sin(2*PI*t/2.8)", rot: "-3.5+0.8*sin(2*PI*t/2.8)", sx: "1.01", sy: "0.975", marks: "tears" },
  { name: "angry", description: "angry, unfair, annoying, a rage moment", dx: "0.012*sin(2*PI*t*13)", dy: "0", rot: "0", sx: "1.03+0.02*sin(2*PI*t*5)", sy: "1", marks: "vein" },
  { name: "shocked", description: "surprised, a twist, unbelievable, a big reveal", dx: "0.004*sin(2*PI*t*20)*min(1,t*2)", dy: "-0.05*pow(max(0,1-t/0.3),2)", rot: "0", sx: "1+0.13*pow(max(0,1-t/0.3),2)", sy: "1+0.13*pow(max(0,1-t/0.3),2)", marks: "excl" },
  { name: "scared", description: "afraid, creepy, dangerous, a scary fact", dx: "0.009*sin(2*PI*t*17)", dy: "0", rot: "-3", sx: "0.97", sy: "0.97", marks: "sweat" },
  { name: "confused", description: "puzzled, a mystery, nobody knows why", dx: "0", dy: "0.004*sin(2*PI*t*1.4)", rot: "6*sin(2*PI*t*0.7)", sx: "1", sy: "1", marks: "quest" },
  { name: "thinking", description: "wondering, asking a question, working something out", dx: "0", dy: "0.006*sin(2*PI*t*0.8)", rot: "4+1.5*sin(2*PI*t*0.5)", sx: "1", sy: "1", marks: "dots" },
  { name: "love", description: "loves something, adorable, a favourite", dx: "0", dy: "0", rot: "3*sin(2*PI*t*0.65)", sx: "1+0.045*pow(abs(sin(PI*t*1.3)),3)", sy: "1+0.045*pow(abs(sin(PI*t*1.3)),3)", marks: "hearts" },
  { name: "proud", description: "proud, a record, a win, an achievement", dx: "0", dy: "-0.004", rot: "0", sx: "1.01", sy: "1.04+0.01*sin(2*PI*t/2.2)", marks: "sparks" },
  { name: "sleepy", description: "boring, tired, slow, takes forever", dx: "0", dy: "0.01", rot: "4*sin(2*PI*t*0.35)", sx: "1", sy: "0.985+0.012*sin(2*PI*t*0.35)", marks: "zzz" },
  { name: "cool", description: "confident, smooth, a pro tip, a smart trick", dx: "0", dy: "0.003*sin(2*PI*t*0.8)", rot: "1.5", sx: "1", sy: "1", marks: "none" },
  { name: "nervous", description: "worried, risky, a tense moment, awkward", dx: "0.006*sin(2*PI*t*9)", dy: "0", rot: "1.5*sin(2*PI*t*4.5)", sx: "1", sy: "1", marks: "sweat" },
];

export const EMOTION_NAMES = EMOTIONS.map((e) => e.name);

// The same expression text is given to ffmpeg and evaluated here (to place the marks), so they always agree.
type Fn = (t: number) => number;
const compile = (expr: string): Fn => {
  const f = new Function("t", "sin", "abs", "pow", "max", "min", "PI", `return (${expr});`) as (...a: number[]) => number;
  return (t) => f(t, Math.sin as unknown as number, Math.abs as unknown as number, Math.pow as unknown as number, Math.max as unknown as number, Math.min as unknown as number, Math.PI);
};
export const emotionByName = (n: string): Emotion => EMOTIONS.find((e) => e.name === n) ?? EMOTIONS[0];

// ------------------------------------------------------------------ marks
const MARK_ROWS: Record<string, string[]> = {
  excl: ["rr", "rr", "rr", "rr", "rr", "..", "rr", "rr"],
  quest: [".yyy.", "yy.yy", "...yy", "..yy.", ".yy..", ".yy..", ".....", ".yy.."],
  heart: [".rr.rr.", "rrrrrrr", "rrrrrrr", ".rrrrr.", "..rrr..", "...r..."],
  spark: ["..y..", "..y..", "yywyy", "..y..", "..y.."],
  vein: ["..r.r..", "..r.r..", "rrrrrrr", "..r.r..", "rrrrrrr", "..r.r..", "..r.r.."],
  drop: ["..U..", ".UUU.", "UUUUU", "UUUUU", ".UUU."],
  z: ["wwwww", "...w.", "..w..", ".w...", "wwwww"],
  dot: ["ww", "ww"],
};

type Sprite = { w: number; h: number; cells: [number, number, string][] };
const MARK_COLORS: Record<string, string> = { r: "#e52521", y: "#ffd600", w: "#ffffff", U: "#6fb5ff" };
const hexRgb = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

function drawMark(buf: Uint8Array, gw: number, gh: number, name: string, cx: number, cy: number, big = 1): void {
  const rows = MARK_ROWS[name];
  if (!rows) return;
  const sp: Sprite = { w: rows[0].length * big, h: rows.length * big, cells: [] };
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (MARK_COLORS[ch]) for (let a = 0; a < big; a++) for (let b = 0; b < big; b++) sp.cells.push([x * big + a, y * big + b, MARK_COLORS[ch]]); }));
  const ox = Math.round(cx - sp.w / 2), oy = Math.round(cy - sp.h / 2);
  const put = (x: number, y: number, hex: string) => {
    if (x < 0 || y < 0 || x >= gw || y >= gh) return;
    const [r, g, b] = hexRgb(hex);
    const p = (y * gw + x) * 4;
    buf[p] = r; buf[p + 1] = g; buf[p + 2] = b; buf[p + 3] = 255;
  };
  const filled = new Set(sp.cells.map(([x, y]) => `${x},${y}`));
  for (const [x, y] of sp.cells) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!filled.has(`${x + dx},${y + dy}`)) put(ox + x + dx, oy + y + dy, "#000000");
  for (const [x, y, c] of sp.cells) put(ox + x, oy + y, c);
}

// where the head is (in grid cells) at time t; used to place marks
type Head = { x: number; top: number; w: number; h: number };

function marksFor(buf: Uint8Array, gw: number, gh: number, kind: Marks, head: Head, t: number): void {
  const { x, top, h } = head;
  const u = Math.max(1, h / 40); // one "unit" scales with the character's size in cells
  const cyc = (period: number, ph = 0) => (((t / period + ph) % 1) + 1) % 1;
  switch (kind) {
    case "excl": if (t > 0.05) drawMark(buf, gw, gh, "excl", x + 7 * u, top - 1 * u + Math.sin(t * 9) * 0.4, 1 + (u > 2.4 ? 1 : 0)); break;
    case "quest": drawMark(buf, gw, gh, "quest", x + 6 * u, top - 2 * u + Math.sin(t * 3) * 1, 1 + (u > 2.4 ? 1 : 0)); break;
    case "hearts": for (let k = 0; k < 3; k++) { const c = cyc(1.8, k / 3); drawMark(buf, gw, gh, "heart", x + (k - 1) * 6 * u + Math.sin(t * 2 + k) * 1.5, top + 2 * u - c * 12 * u, 1); } break;
    case "sparks": for (let k = 0; k < 4; k++) { if (Math.sin(t * 6 + k * 1.7) > -0.2) drawMark(buf, gw, gh, "spark", x + [-9, 9, -12, 11][k] * u, top + [3, 1, 14, 16][k] * u, 1); } break;
    case "vein": if (Math.sin(t * 8) > -0.4) drawMark(buf, gw, gh, "vein", x - 6 * u, top + 1 * u, 1 + (u > 2.4 ? 1 : 0)); break;
    case "tears": for (let k = 0; k < 2; k++) { const c = cyc(1.2, k * 0.35); drawMark(buf, gw, gh, "drop", x + (k ? 3 : -3) * u, top + (6 + c * 14) * u, 1); } break;
    case "sweat": { const c = cyc(1.4); drawMark(buf, gw, gh, "drop", x + 8 * u, top + (2 + c * 10) * u, 1); break; }
    case "zzz": for (let k = 0; k < 3; k++) { const c = cyc(2.4, k / 3); drawMark(buf, gw, gh, "z", x + 6 * u + c * 5 * u, top - c * 12 * u, 1); } break;
    case "dots": { const n = 1 + Math.floor(cyc(1.5) * 3); for (let k = 0; k < n; k++) drawMark(buf, gw, gh, "dot", x + (6 + k * 3) * u, top - 1 * u, 1); break; }
    case "joy": for (let k = 0; k < 2; k++) { const c = cyc(0.7, k * 0.5); drawMark(buf, gw, gh, "drop", x + (k ? 1 : -1) * (3 + c * 8) * u, top + (6 - c * 3) * u, 1); } break;
    default: break;
  }
}

// ------------------------------------------------------------------ one animated scene
async function imageSize(path: string): Promise<{ w: number; h: number }> {
  const { stdout } = await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0:s=x", path]);
  const [w, h] = stdout.trim().split("x").map(Number);
  return { w: w || 600, h: h || 900 };
}

export type AnimGeo = { W: number; H: number; long: boolean };

// Writes the raw frames and returns the pieces renderScene needs.
export async function prepareAnimScene(i: number, dir: string, g: AnimGeo, art: PixelArt, emotion: string, side: "left" | "right" | "center", slideIn: boolean, modelPath: string, sec: number): Promise<{
  bgRaw: string; fxRaw: string; gw: number; gh: number; fps: number; chain: (b: number, f: number, m: number, base: string) => { filters: string[]; out: string };
}> {
  const gw = g.long ? 112 : 72;
  const gh = Math.round((gw * g.H) / g.W);
  const cell = g.W / gw;
  const fps = 12.5;
  const frames = Math.max(2, Math.ceil(sec * fps) + 1);
  const em = emotionByName(emotion);
  const dxF = compile(em.dx), dyF = compile(em.dy), sxF = compile(em.sx), syF = compile(em.sy);

  // character size and place
  const size = await imageSize(modelPath);
  const maxH = g.H * (g.long ? 0.64 : 0.4);
  const maxW = g.W * (g.long ? 0.34 : 0.62);
  const sc = Math.min(maxH / size.h, maxW / size.w);
  const ch = Math.round((size.h * sc) / 2) * 2;
  const cw = Math.round((size.w * sc) / 2) * 2;
  const cxFrac = side === "left" ? (g.long ? 0.24 : 0.27) : side === "right" ? (g.long ? 0.76 : 0.73) : 0.5;
  const cx = Math.round(g.W * cxFrac);
  const feet = Math.round((art.ground === "none" ? 0.86 : GROUND_AT + 0.045) * g.H);

  const bgPath = join(dir, `anim${i}.bg`), fxPath = join(dir, `anim${i}.fx`);
  const bgS = createWriteStream(bgPath), fxS = createWriteStream(fxPath);
  const write = (s: ReturnType<typeof createWriteStream>, b: Buffer) => new Promise<void>((res) => (s.write(b) ? res() : s.once("drain", () => res())));
  for (let f = 0; f < frames; f++) {
    const t = f / fps;
    await write(bgS, Buffer.from(pixelPixels(art, gw, gh, t, sec, true)));
    const fx = new Uint8Array(gw * gh * 4);
    const sy = syF(t);
    const slide = slideIn ? Math.pow(Math.max(0, 1 - t / 0.4), 2) * (side === "left" ? -0.6 : side === "right" ? 0.6 : 0) : 0;
    const hx = (cx + dxF(t) * ch + slide * g.W) / cell;
    const top = (feet - ch * sy + dyF(t) * ch) / cell;
    marksFor(fx, gw, gh, em.marks, { x: hx, top, w: cw / cell, h: (ch * sy) / cell }, t);
    await write(fxS, Buffer.from(fx));
  }
  await Promise.all([new Promise((r) => bgS.end(r)), new Promise((r) => fxS.end(r))]);

  // ffmpeg filters for the character: pad to a roomy canvas, squash/stretch, tilt, then place with feet fixed
  const G = 1.2;
  const cwP = Math.round((cw * 1.5) / 2) * 2, chP = Math.round((ch * 1.35) / 2) * 2;
  const a0 = Math.round((cwP / G) * 1.3), b0 = Math.round((chP / G) * 1.3);
  const sl = slideIn ? `pow(max(0,1-t/0.4),2)*${side === "left" ? -0.6 : side === "right" ? 0.6 : 0}*${g.W}` : "0";
  const chain = (b: number, f: number, m: number, base: string) => {
    const L = `a${i}`;
    const filters = [
      `[${b}:v]fps=25,scale=${g.W}:${g.H}:flags=neighbor,format=rgba[${L}bg]`,
      `[${m}:v]format=rgba,scale=${Math.round(cw / G / 2) * 2}:${Math.round(ch / G / 2) * 2},pad=${a0}:${b0}:(ow-iw)/2:oh-ih:color=0x00000000,` +
        `scale=w='trunc(${a0}*${G}*(${em.sx})/2)*2':h='trunc(${b0}*${G}*(${em.sy})/2)*2':eval=frame,crop=${cwP}:${chP}:(iw-ow)/2:ih-oh,` +
        `rotate=a='(${em.rot})*PI/180':ow=${cwP}:oh=${chP}:c=none[${L}ch]`,
      `[${L}bg][${L}ch]overlay=x='${cx}-${cwP / 2}+(${em.dx})*${ch}+${sl}':y='${feet}-${chP}+(${em.dy})*${ch}':eval=frame[${L}o]`,
      `[${f}:v]fps=25,scale=${g.W}:${g.H}:flags=neighbor,format=rgba[${L}fx]`,
      `[${L}o][${L}fx]overlay=0:0:eval=frame[${base}]`,
    ];
    return { filters, out: `[${base}]` };
  };
  return { bgRaw: bgPath, fxRaw: fxPath, gw, gh, fps, chain };
}
