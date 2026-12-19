// Animated videos made entirely by code: a moving pixel scene, the full-body character moved with motion expressions
// (bounce, shake, tilt, squash) and little pixel marks (sweat, hearts, exclamation...) that follow the character's head.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { join } from "node:path";
import { createWriteStream } from "node:fs";
import { writePng } from "./rig";
import { sceneLayers, isSmooth, SMOOTH_SPRITES, GROUND_AT, type PixelArt } from "./codeart";
import type { Rig, Limb } from "./rig";
import { expressionShapes } from "./fx";
import { motionPlan, type Motion, type Plan } from "./motion";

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
  const f = new Function("t", "sin", "abs", "pow", "max", "min", "PI", "clip", "gte", `return (${expr});`) as (...a: number[]) => number;
  const clip = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
  const gte = (a: number, b: number) => (a >= b ? 1 : 0);
  return (t) => f(t, Math.sin as unknown as number, Math.abs as unknown as number, Math.pow as unknown as number, Math.max as unknown as number, Math.min as unknown as number, Math.PI, clip as unknown as number, gte as unknown as number);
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
export const ACTIONS = ["none", "enter", "wave", "point", "present", "kick", "throw", "hold", "pet", "jump", "no"] as const;
export type Action = (typeof ACTIONS)[number];
export type AnimAct = { action: Action; point?: { x: number; y: number }; rig?: Rig | null; photo?: string | null; sticker?: { file: string; w: number; h: number } | null; faceTrack?: string | null; motion?: Motion | null; loopSlide?: number | null; photoFg?: string | null; clip?: string | null; camera?: "push" | "pull" | "pan" | "punch" | null; confetti?: boolean; mark?: "x" | "circle" | "arrow" | null }; // loopSlide: this is the last scene of a looping Short: the character leaves the way he comes in, so the end matches the start // photo: a real photo behind the character instead of the drawn scene

// How the head turns for each feeling (degrees, clockwise), around the neck.
const HEAD: Record<string, string> = {
  neutral: "1.5*sin(2*PI*t*0.5)", happy: "5*sin(2*PI*t*1.7)", excited: "8*sin(2*PI*t*2.4)", laughing: "-7*abs(sin(2*PI*t*3))",
  sad: "-9+1.2*sin(2*PI*t/2.8)", angry: "2.5*sin(2*PI*t*13)", shocked: "-11*pow(max(0,1-t/0.4),2)", scared: "3*sin(2*PI*t*17)",
  confused: "10*sin(2*PI*t*0.7)", thinking: "8+2*sin(2*PI*t*0.5)", love: "6*sin(2*PI*t*0.65)", proud: "-5", sleepy: "11*sin(2*PI*t*0.35)",
  cool: "-3", nervous: "2.5*sin(2*PI*t*9)",
};
const norm180 = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;

// Writes the raw frames and returns the pieces renderScene needs.
export async function prepareAnimScene(i: number, dir: string, g: AnimGeo, art0: PixelArt, emotion: string, side: "left" | "right" | "center", slideIn0: boolean, modelPath: string, sec: number, act: AnimAct = { action: "none" }): Promise<{
  raws: { path: string; w: number; h: number }[]; images: (string | { concat: string } | { loopVideo: string })[]; fps: number; chain: (b: number, p: number, fr: number, f: number, m: number, base: string) => { filters: string[]; out: string };
}> {
  // The thing the line is about (drawn on its own, background removed): it pops in, floats, and the character points at it.
  const portrait = g.H > g.W;
  const stk = act.sticker && act.sticker.w > 8 && act.sticker.h > 8 ? act.sticker : null;
  let skW = 0, skH = 0, skX = 0, skY = 0;
  if (stk) {
    const k = Math.min((g.W * 0.58) / stk.w, ((portrait ? 0.3 : 0.55) * g.H) / stk.h);
    skW = Math.max(8, Math.round((stk.w * k) / 2) * 2);
    skH = Math.max(8, Math.round((stk.h * k) / 2) * 2);
    skX = Math.round(g.W * (side === "left" ? 0.7 : side === "right" ? 0.3 : 0.5));
    skY = Math.round(g.H * (portrait ? (side === "center" ? 0.26 : 0.3) : 0.42));
    const moving = act.motion && act.motion !== "float";
    act = { ...act, action: act.action === "none" && i % 2 === 0 && !moving ? "point" : act.action, point: { x: (skX / g.W) * 100, y: (skY / g.H) * 100 } };
  }
  let art: PixelArt = { ...art0, smooth: true }; // everything around him is drawn smooth
  const vw = g.long ? 480 : 270;
  const vh = Math.round((vw * g.H) / g.W);
  const gw = g.long ? 112 : 72;
  const gh = Math.round((gw * g.H) / g.W);
  const cell = g.W / gw;
  const fps = 30;
  const frames = Math.max(2, Math.ceil(sec * fps) + 1);
  const em0 = emotionByName(emotion);
  // the character's own moves for what he does with the object: a kick leans and hops, a jump is two hops
  const KT = 1.0;
  const bump = (a: number, b: number) => `pow(sin(PI*clip((t-${a})/${b - a},0,1)),2)`;
  const em = act.action === "kick" ? { ...em0, rot: `(${em0.rot})-5*${bump(KT - 0.3, KT + 0.4)}`, dy: `(${em0.dy})-0.04*${bump(KT - 0.2, KT + 0.3)}` }
    : act.action === "no" ? { ...em0, rot: `(${em0.rot})+7*sin(2*PI*t*2.8)*min(1,t/0.2)` }
    : act.action === "jump" ? { ...em0, dy: `(${em0.dy})-0.1*abs(sin(PI*t*1.3))*gte(t,0.3)` }
    : em0;
  const rig = act.rig ?? null;
  const action: Action = act.action;
  // the character's size over time: pops in, or shrinks to a presenter in the corner
  const S0 = action === "enter" ? "(0.2+0.8*(1-pow(1-min(1,t/0.55),3))+0.1*sin(PI*min(1,t/0.55)))" : action === "present" ? "(1-0.36*min(1,t/0.5))" : "1";
  const loopOut = act.loopSlide != null ? `clip((t-${(sec - 0.55).toFixed(2)})/0.5,0,1)` : null;
  const S = loopOut ? `(${S0}*(1-0.8*${loopOut}))` : S0;
  const Sf = compile(S);
  const slideIn = slideIn0 || action === "enter";
  // something to point at: a glowing ring in front of the drawn scene (painted pictures and stickers need no marker)
  if (action === "point" && act.point && !act.photo && !stk) {
    const { x, y } = act.point;
    art = { ...art, objects: [...art.objects,
      { z: "front", raw: { type: "ring", x, y, w: 11, thick: 1.1, color: "#ffffff", glow: 8, glowColor: "#ff6a00", pulse: 0.16, delay: 0.45 } },
      { z: "front", raw: { type: "star", x, y, w: 5, color: "#ffffff", glow: 5, glowColor: "#ffe066", spin: 60, delay: 0.45 } }] };
  }
  const dxF = compile(em.dx), dyF = compile(em.dy), sxF = compile(em.sx), syF = compile(em.sy);

  // character size and place
  const size = await imageSize(modelPath);
  const maxH = g.H * (g.long ? 0.64 : 0.4);
  const maxW = g.W * (g.long ? 0.34 : 0.62);
  const sc = Math.min(maxH / size.h, maxW / size.w);
  const ch = Math.round((size.h * sc) / 2) * 2;
  const cw = Math.round((size.w * sc) / 2) * 2;
  const cxFrac = side === "left" ? (g.long ? 0.24 : 0.27) : side === "right" ? (g.long ? 0.76 : 0.73) : 0.5;
  let cx = Math.round(g.W * cxFrac);
  const feet = Math.round((art.ground === "none" ? 0.86 : GROUND_AT + 0.045) * g.H);

  const smooth = isSmooth(art);
  const hasFront = true; // the expression bubble and effects live in the front layer
  // arm and head turn expressions (degrees clockwise); an arm swings from where it hangs to the wave or point direction.
  // A character made of separate parts has two arms: waving uses the one on the right of the picture, pointing the one nearest to the target.
  const limbs: Limb[] = rig ? rig.limbs ?? (rig.arm && rig.shoulder ? [{ file: rig.arm, x: rig.shoulder.x, y: rig.shoulder.y, r: rig.shoulder.r, baseAngle: rig.shoulder.baseAngle, side: rig.shoulder.side }] : []) : [];
  let headDeg = HEAD[emotion] ?? "0";
  const limbDeg: string[] = [];
  let actor = -1; // the arm that waves or points; it is drawn in front of the head
  if (rig && limbs.length) {
    // keep the whole character, including a raised arm, inside the picture
    const half = [cw / 2, ...limbs.flatMap((l) => { const mid = (l.x / rig.w - 0.5) * cw, rs = (l.r * cw) / rig.w; return [mid - rs, mid + rs].map(Math.abs); })];
    const lo = Math.min(...limbs.map((l) => (l.x / rig.w - 0.5) * cw - (l.r * cw) / rig.w), -cw / 2);
    const hi = Math.max(...limbs.map((l) => (l.x / rig.w - 0.5) * cw + (l.r * cw) / rig.w), cw / 2);
    void half;
    const loC = 12 - lo, hiC = g.W - 12 - hi;
    cx = loC <= hiC ? Math.round(Math.min(hiC, Math.max(loC, cx))) : Math.round(g.W / 2);
  }
  // where the object goes and what it does (kick, throw, roll...): the character's hand follows it for hold, pet and throw
  let plan: Plan | null = null;
  if (stk && act.motion && act.motion !== "float") {
    plan = motionPlan(act.motion, { W: g.W, H: g.H, skX, skY, skW, skH, cx, feet, ch, cw, dir: skX < cx ? -1 : 1 });
    if (plan?.point && (action === "hold" || action === "pet" || action === "throw")) act = { ...act, point: plan.point };
  }
  if (rig && limbs.length) {
    actor = 0;
    const shoulderX = (l: Limb) => cx + (l.x / rig.w - 0.5) * cw;
    if (action === "wave" || action === "enter") actor = Math.max(0, limbs.findIndex((l) => l.side === 1));
    else if ((action === "point" || action === "hold" || action === "pet" || action === "throw") && act.point) {
      let bestD = Infinity;
      limbs.forEach((l, idx) => { const dd = Math.abs(shoulderX(l) - (act.point!.x / 100) * g.W); if (dd < bestD) { bestD = dd; actor = idx; } });
    }
    limbs.forEach((sh, idx) => {
      const idle = `1.4*sin(2*PI*t*0.7+${(idx * 1.9).toFixed(1)})`;
      if (idx !== actor && action !== "no") { limbDeg.push(idle); return; }
      let D = 0;
      if (action === "wave" || action === "enter" || action === "no") D = norm180((Math.atan2(-1, 0.4 * sh.side) * 180) / Math.PI - sh.baseAngle);
      else if ((action === "point" || action === "hold" || action === "pet" || action === "throw") && act.point) {
        const sy0 = feet - ch + (sh.y / rig.h) * ch;
        D = norm180((Math.atan2((act.point.y / 100) * g.H - sy0, (act.point.x / 100) * g.W - shoulderX(sh)) * 180) / Math.PI - sh.baseAngle);
      }
      if (action === "no") limbDeg.push(`min(1,t/0.3)*${D.toFixed(1)}+min(1,t/0.4)*24*sin(2*PI*t*3.2+${(idx * Math.PI).toFixed(2)})+${idle}`);
      else if (action === "wave") limbDeg.push(`min(1,t/0.35)*${D.toFixed(1)}+min(1,t/0.5)*16*sin(2*PI*t*2.6)+${idle}`);
      else if (action === "enter") limbDeg.push(`min(1,max(0,(t-0.5)/0.3))*(1-min(1,max(0,(t-2.2)/0.4)))*(${D.toFixed(1)}+16*sin(2*PI*t*2.6))+${idle}`);
      else if (action === "point") limbDeg.push(`min(1,t/0.4)*${D.toFixed(1)}+2*sin(2*PI*t*1.5)`);
      else if (action === "hold") limbDeg.push(`min(1,t/0.4)*${D.toFixed(1)}+2*sin(2*PI*t*1.1)`);
      else if (action === "pet") limbDeg.push(`min(1,t/0.4)*${D.toFixed(1)}+9*sin(2*PI*t*2.4)`);
      else if (action === "throw") {
        // arm goes up, swings toward the target at the throw, then comes down
        const up = norm180(-90 - sh.baseAngle);
        limbDeg.push(`${up.toFixed(1)}*clip((t-0.5)/0.35,0,1)*(1-clip((t-1.0)/0.25,0,1))+${D.toFixed(1)}*clip((t-1.0)/0.25,0,1)*(1-clip((t-1.5)/0.5,0,1))+${idle}`);
      }
      else limbDeg.push(idle);
    });
  }
  if (action === "no") headDeg = `(${headDeg})+min(1,t/0.2)*13*sin(2*PI*t*2.8)`;
  if (action === "wave" || action === "enter") headDeg = `(${headDeg})+4*sin(2*PI*t*1.3)`;
  // a big red X for the moment the line says something is wrong (it pops in, shakes, and stays)
  const MS0 = Math.round(Math.min(g.W * (act.mark === "x" ? 0.62 : 0.5), g.H * (act.mark === "x" ? 0.34 : 0.28)) / 2) * 2;
  // the circle goes around the picture that pops in, the arrow points at it from above; the X sits in the middle of the screen
  const MS = stk && act.mark === "circle" ? Math.max(120, Math.round((Math.max(skW, skH) * 1.2) / 2) * 2) : stk && act.mark === "arrow" ? Math.max(100, Math.round((Math.min(skH, g.W * 0.3) * 0.8) / 2) * 2) : MS0;
  const markX = Math.max(MS / 2 + 6, Math.min(g.W - MS / 2 - 6, stk && act.mark !== "x" ? skX : Math.round(g.W / 2)));
  const markFile = act.mark ? join(dir, `anim${i}.${act.mark}.png`) : null;
  if (markFile) await writePng(act.mark === "circle" ? redRing(400) : act.mark === "arrow" ? redArrow(400) : redCross(400), 400, 400, markFile);
  const bgPath = join(dir, `anim${i}.bg`), pxPath = join(dir, `anim${i}.px`), frPath = join(dir, `anim${i}.fr`), fxPath = join(dir, `anim${i}.fx`);
  const bgS = createWriteStream(bgPath), pxS = createWriteStream(pxPath), frS = createWriteStream(frPath), fxS = createWriteStream(fxPath);
  const emptyBg = Buffer.alloc(gw * gh * 4), emptyFr = Buffer.alloc(vw * vh * 4); // no popup layer without emoji: an empty picture of the same size
  const write = (s: ReturnType<typeof createWriteStream>, b: Buffer) => new Promise<void>((res) => (s.write(b) ? res() : s.once("drain", () => res())));
  for (let f = 0; f < frames; f++) {
    const t = f / fps;
    const sy = syF(t) * Sf(t);
    const slide = slideIn ? Math.pow(Math.max(0, 1 - t / 0.4), 2) * (side === "left" ? -0.6 : side === "right" ? 0.6 : action === "enter" ? 0.6 : 0) : 0;
    const hx = (cx + dxF(t) * ch + slide * g.W) / cell;
    const top = (feet - ch * sy + dyF(t) * ch) / cell;
    const hxPct = (hx / gw) * 100;
    const ex: ReturnType<typeof expressionShapes> = []; // no emoji bubbles: the face itself shows the feeling
    const L = sceneLayers(art, vw, vh, gw, gh, t, sec, true, ex);
    await write(bgS, Buffer.from(L.back.buffer));
    await write(pxS, Buffer.from(L.pix));
    await write(frS, L.front ? Buffer.from(L.front.buffer) : emptyFr);
    if (act.confetti) {
      // a burst of confetti that falls and sways, drawn in the effects layer (chunky squares, like the cartoon references)
      const fb = Buffer.alloc(gw * gh * 4);
      const PAL = [[255, 80, 90], [255, 209, 60], [70, 200, 255], [120, 230, 120], [255, 130, 220], [255, 150, 50]];
      for (let k = 0; k < 46; k++) {
        const r1 = Math.abs(Math.sin((k + 1) * 12.9898 + i * 7.1)), r2 = Math.abs(Math.sin((k + 1) * 78.233 + i * 3.3)), r3 = Math.abs(Math.sin((k + 1) * 37.719 + i));
        const born = 0.1 + r3 * 0.9, age = t - born;
        if (age < 0 || age > 2.4) continue;
        const x = Math.round(r1 * (gw - 1) + Math.sin(age * 4 + k) * 1.2);
        const y = Math.round(-2 + age * (gh * (0.3 + r2 * 0.35)));
        if (x < 0 || x >= gw || y < 0 || y >= gh) continue;
        const c = PAL[k % PAL.length];
        for (const [dx, dy] of k % 3 === 0 ? [[0, 0], [1, 0]] : [[0, 0]]) {
          const xx = x + dx; if (xx >= gw) continue;
          const o = (y * gw + xx) * 4; fb[o] = c[0]; fb[o + 1] = c[1]; fb[o + 2] = c[2]; fb[o + 3] = 255;
        }
      }
      await write(fxS, fb);
    } else {
      // ambient life: a few soft sparkles drift upward in every scene
      const fb = Buffer.alloc(gw * gh * 4);
      for (let k = 0; k < 14; k++) {
        const r1 = Math.abs(Math.sin((k + 1) * 91.7 + i * 5.3)), r2 = Math.abs(Math.sin((k + 1) * 43.1 + i * 2.1)), r3 = Math.abs(Math.sin((k + 1) * 17.9 + i));
        const y = Math.round(gh * (1 - ((t * (0.05 + r2 * 0.07) + r3) % 1)));
        const x = Math.round(r1 * (gw - 1) + Math.sin(t * 1.5 + k) * 1.5);
        if (x < 0 || x >= gw || y < 0 || y >= gh) continue;
        const o = (y * gw + x) * 4; const tw = 0.5 + 0.5 * Math.sin(t * 4 + k * 2);
        fb[o] = 255; fb[o + 1] = 244; fb[o + 2] = 200; fb[o + 3] = Math.round(130 + 110 * tw);
      }
      await write(fxS, fb);
    }
  }
  await Promise.all([bgS, pxS, frS, fxS].map((x) => new Promise((r) => x.end(r))));

  // A raised arm swings out of the picture the character was cut from: the canvas gets room on top and both sides, none at the bottom (feet stay put)
  const P = rig && limbs.length ? Math.ceil(Math.max(...limbs.map((l) => l.r))) : 0;
  const kw = (size.w + 2 * P) / size.w, kh = (size.h * 1.08 + P) / size.h;
  // ffmpeg filters for the character: pad to a roomy canvas, squash/stretch, tilt, then place with feet fixed
  const G = 1.2;
  const ch2 = Math.round((ch * 1.08) / 2) * 2, marg = ch2 - ch;
  const cwP = Math.round((cw * Math.max(1.5, kw * 1.15)) / 2) * 2, chP = Math.round((ch2 * Math.max(1.35, (kh / 1.08) * 1.2)) / 2) * 2;
  const a0 = Math.round((cwP / G) * 1.3), b0 = Math.round((chP / G) * 1.3);
  const slideDir = side === "left" ? -0.6 : side === "right" ? 0.6 : action === "enter" ? 0.6 : 0;
  const slIn = slideIn ? `pow(max(0,1-t/0.4),2)*${slideDir}*${g.W}` : "0";
  // the last scene of a looping Short: he slides out and shrinks, exactly mirroring how the first scene pops in
  const sl = act.loopSlide != null ? `${slIn}+pow(max(0,1-(${sec.toFixed(2)}-t)/0.4),2)*${act.loopSlide}*${g.W}` : slIn;
  const shakeAmp = emotion === "shocked" ? 14 : emotion === "angry" ? 6 : emotion === "scared" ? 5 : emotion === "laughing" || emotion === "excited" ? 4 : 0;
  const shakeLen = emotion === "shocked" ? 0.5 : emotion === "laughing" || emotion === "excited" ? 99 : 1.6;
  const shakeX = shakeAmp ? `${shakeAmp}*sin(t*55)*max(0,1-t/${shakeLen})` : "0";
  const shakeY = shakeAmp ? `${shakeAmp}*cos(t*47)*max(0,1-t/${shakeLen})` : "0";
  // the puppet: body, resting arms, head, and last the arm that waves or points, so the head never hides the hand
  const front = rig && (action === "wave" || action === "enter" || action === "point" || action === "hold" || action === "pet" || action === "throw" || action === "no") ? actor : -1;
  const rigFilters = (m: number, L: string, _bg = "bg"): string[] => {
    if (!rig) return [`[${m}:v]format=rgba[${L}M]`];
    const out: string[] = [`[${m}:v]format=rgba,pad=${rig.w + 2 * P}:${rig.h + P}:${P}:${P}:color=0x00000000[${L}rb]`];
    let cur = `${L}rb`;
    const limbStep = (idx: number, to: string) => {
      const lb = limbs[idx];
      out.push(`[${m + 1 + idx}:v]format=rgba,rotate=a='(${limbDeg[idx]})*PI/180':ow=${lb.r * 2}:oh=${lb.r * 2}:c=none[${L}ra${idx}]`);
      out.push(`[${cur}][${L}ra${idx}]overlay=x=${Math.round(lb.x - lb.r) + P}:y=${Math.round(lb.y - lb.r) + P}:eval=frame[${to}]`);
      cur = to;
    };
    limbs.forEach((_, idx) => { if (idx !== front) limbStep(idx, `${L}rc${idx}`); });
    out.push(`[${m + 1 + limbs.length}:v]format=rgba,rotate=a='(${headDeg})*PI/180':ow=${rig.neck.r * 2}:oh=${rig.neck.r * 2}:c=none[${L}rh]`);
    const afterHead = front >= 0 ? `${L}rhd` : `${L}M`;
    out.push(`[${cur}][${L}rh]overlay=x=${Math.round(rig.neck.x - rig.neck.r) + P}:y=${Math.round(rig.neck.y - rig.neck.r) + P}:eval=frame[${afterHead}]`);
    cur = afterHead;
    if (front >= 0) limbStep(front, `${L}M`);
    return out;
  };
  const N = Math.max(2, Math.ceil(sec * 30) + 1);
  const clipIn = Boolean(act.photo && act.clip);
  // a gentle camera roll, like a hand-held camera (the picture is enlarged 7% first so no corner shows)
  const ROLL = `scale=${Math.round((g.W * 1.07) / 2) * 2}:${Math.round((g.H * 1.07) / 2) * 2},rotate=a='${0.018 * (i % 2 ? -1 : 1)}*sin(2*PI*t/3.2)':ow=${g.W}:oh=${g.H}:c=black,`;
  // the camera the director chose for this scene: a slow push in, a pull out, a sideways pan, or a fast punch-in for a reveal (otherwise it alternates)
  const camEz = `(on/${Math.max(2, Math.ceil(sec * 30) + 1)})*(on/${Math.max(2, Math.ceil(sec * 30) + 1)})*(3-2*on/${Math.max(2, Math.ceil(sec * 30) + 1)})`;
  const camN = Math.max(2, Math.ceil(sec * 30) + 1);
  const cam = act.camera ?? null;
  const zoomOutDefault = i % 2 === 1 || act.loopSlide != null;
  const zBg = cam === "punch" ? `1+0.2*(1-pow(1-min(1,on/14),3))+0.03*on/${camN}` : cam === "pull" ? `1.2-0.2*${camEz}` : cam === "push" ? `1+0.2*${camEz}` : cam === "pan" ? "1.1" : `${zoomOutDefault ? "1.18-0.18" : "1+0.18"}*${camEz}`;
  const dAmp = cam === "pan" ? 0.11 : 0.035;
  const fgIn = Boolean(act.photo && act.photoFg && !clipIn);
  const zoomOut = i % 2 === 1 || act.loopSlide != null, driftDir = i % 3 === 0 ? 1 : -1;
  const chain = (b: number, px: number, fr: number, f: number, m: number, base: string) => {
    const L = `a${i}`;
    const filters = [
      ...(clipIn
        ? [`[${m + (rig ? limbs.length + 2 : 1)}:v]fps=30,setpts=PTS-STARTPTS,scale=${g.W}:${g.H}:force_original_aspect_ratio=increase,crop=${g.W}:${g.H},format=rgba[${L}bg]`]
        : act.photo
        ? // a picture behind the character: one slow, eased camera move (zoom + drift) made from a double-size copy so it never jitters
          [
            `[${m + (rig ? limbs.length + 2 : 1)}:v]trim=end_frame=1,setpts=PTS-STARTPTS,format=rgb24,` +
              `zoompan=z='${zBg}':x='iw/2-iw/zoom/2+${driftDir}*(on/${N}-0.5)*iw*${dAmp}':y='ih/2-ih/zoom/2':d=${N}:s=${g.W}x${g.H}:fps=30,` +
              `eq=brightness=-0.04:saturation=1.05,${fgIn ? "" : ROLL}format=rgba[${L}${fgIn ? "bgf" : "bg"}]`,
            ...(fgIn
              ? (() => {
                  // depth: what stands in front moves faster than what is far behind it (the two layers use the same easing, the front one a bigger zoom and a drift the other way)
                  const fi = m + (rig ? limbs.length + 2 : 1) + 1;
                  const ez = `(on/${N})*(on/${N})*(3-2*on/${N})`;
                  const zf = `1+(${zBg.replace(/on\//g, "on/")}-1)*1.8`;
                  const zp = (fmt: string) => `trim=end_frame=1,setpts=PTS-STARTPTS,scale=${g.W * 2}:${g.H * 2},format=${fmt},zoompan=z='${zf}':x='iw/2-iw/zoom/2-${driftDir}*(on/${N}-0.5)*iw*${dAmp * 1.5}':y='ih/2-ih/zoom/2':d=${N}:s=${g.W}x${g.H}:fps=30`;
                  return [
                    `[${fi}:v]format=rgba,split[${L}f1][${L}f2]`,
                    `[${L}f1]${zp("rgb24")},format=rgba[${L}fc]`,
                    `[${L}f2]alphaextract,${zp("gray")},format=gray[${L}fa]`,
                    `[${L}fc][${L}fa]alphamerge[${L}fg]`,
                    `[${L}bgf][${L}fg]overlay=0:0:eval=frame:shortest=0[${L}bgm]`,
                    `[${L}bgm]${ROLL}format=rgba[${L}bg]`,
                  ];
                })()
              : []),
          ]
        : [
            `[${b}:v]fps=30,scale=${g.W}:${g.H}:flags=${smooth ? "bilinear" : "neighbor"},format=rgba[${L}b]`,
            `[${px}:v]fps=30,format=rgba,${SMOOTH_SPRITES(g.W, g.H)},format=rgba[${L}p]`,
            `[${L}b][${L}p]overlay=0:0:eval=frame:shortest=0[${L}bg]`,
          ]),
      ...(stk
        ? (() => {
            const si = m + (rig ? limbs.length + 2 : 1) + (act.photo ? 1 : 0) + (fgIn ? 1 : 0);
            const t0 = 0.3;
            const pr = `min(1,max(0,(t-${t0})/0.5))`;
            // four ways to arrive and move, so the scenes do not all look alike: pop, slide in and bounce, drop from above, pulse
            const v = i % 4;
            const dir = skX < g.W / 2 ? -1 : 1;
            const pop = `(1+2.70158*pow(${pr}-1,3)+1.70158*pow(${pr}-1,2))`;
            const sc = v === 0 ? `${pop}*(1+0.018*sin(2*PI*t/2.2)*${pr})` : v === 3 ? `${pop}*(1+0.06*sin(2*PI*t/0.9)*${pr})` : `(1+0.045*sin(2*PI*t/2.2)*${pr})`;
            const xe =
              v === 1 ? `${skX}-overlay_w/2+${dir}*pow(1-${pr},2)*${Math.round(g.W * 0.8)}+${6 * (i % 2 ? 1 : -1)}*sin(2*PI*t/2.7)`
              : `${skX}-overlay_w/2+${(i % 2 ? 1 : -1) * 22}*sin(2*PI*t/3.1)`;
            const ye =
              v === 1 ? `${skY}-overlay_h/2-22*abs(sin(PI*t/1.1))*${pr}`
              : v === 2 ? `${skY}-overlay_h/2-pow(1-${pr},2)*${Math.round(g.H * 0.55)}+12*sin(2*PI*t/2.0)*${pr}`
              : `${skY}-overlay_h/2+30*sin(2*PI*t/2.4)`;
            const DK = Math.ceil((Math.hypot(skW, skH) * 1.35) / 2) * 2;
            if (plan) {
              // the object does what the line says (kick, throw, roll...): it pops in where it starts, then follows its path
              const D = Math.ceil((Math.hypot(skW, skH) * 1.5) / 2) * 2;
              const spin = plan.rot ? `rotate=a='(${plan.rot})*PI/180':ow=${D}:oh=${D}:c=none,` : "";
              return [
                `[${si}:v]format=rgba,scale=${skW}:${skH}:flags=bicubic,pad=${D}:${D}:(ow-iw)/2:(oh-ih)/2:color=0x00000000,${spin}scale=w='max(2,trunc(${D}*(${pop})/2)*2)':h='max(2,trunc(${D}*(${pop})/2)*2)':eval=frame:flags=bicubic[${L}sk]`,
                `[${L}bg][${L}sk]overlay=x='${plan.x}-overlay_w/2':y='${plan.y}-overlay_h/2':eval=frame:enable='gte(t,${t0})'[${L}bg2]`,
              ];
            }
            return [
              // alive, not a sliding picture: it sways, and squashes and stretches like a bouncing cartoon object
              `[${si}:v]format=rgba,scale=${skW}:${skH}:flags=bicubic,pad=${DK}:${DK}:(ow-iw)/2:(oh-ih)/2:color=0x00000000,rotate=a='${6 * (i % 2 ? -1 : 1)}*sin(2*PI*t/1.9+${i})*${pr}*PI/180':ow=${DK}:oh=${DK}:c=none,scale=w='max(2,trunc(${DK}*(${sc})*(1+0.06*sin(2*PI*t/1.1)*${pr})/2)*2)':h='max(2,trunc(${DK}*(${sc})*(1-0.06*sin(2*PI*t/1.1)*${pr})/2)*2)':eval=frame:flags=bicubic[${L}sk]`,
              `[${L}bg][${L}sk]overlay=x='${xe}':y='${ye}':eval=frame:enable='gte(t,${t0})'[${L}bg2]`,
            ];
          })()
        : []),
      ...rigFilters(m, L, stk ? "bg2" : "bg"),
      `[${L}M]pad=iw:ih+${Math.round((size.h * 0.08) / 2) * 2}:0:0:color=0x00000000,scale=${Math.round((cw * kw) / G / 2) * 2}:${Math.round((ch * kh) / G / 2) * 2},pad=${a0}:${b0}:(ow-iw)/2:oh-ih:color=0x00000000,` +
        `scale=w='trunc(${a0}*${G}*(${em.sx})/2)*2':h='trunc(${b0}*${G}*(${em.sy})/2)*2':eval=frame,crop=${cwP}:${chP}:(iw-ow)/2:ih-oh,` +
        `rotate=a='(${em.rot})*PI/180':ow=${cwP}:oh=${chP}:c=none` + (S === "1" ? "" : `,scale=w='max(2,trunc(${cwP}*${S}/2)*2)':h='max(2,trunc(${chP}*${S}/2)*2)':eval=frame`) + `[${L}ch]`,
      // a soft contact shadow under the feet, so the character stands on the ground of the scene instead of floating on top of it
      `color=c=black:s=${Math.round((cw * 0.8) / 2) * 2}x${Math.round((cw * 0.14) / 2) * 2}:r=30,format=rgba,geq=r='0':g='0':b='0':a='110*max(0,1-pow((X-W/2)/(W/2),2)-pow((Y-H/2)/(H/2),2))'[${L}shd]`,
      `[${L}${stk ? "bg2" : "bg"}][${L}shd]overlay=x='${cx}-w/2+${sl}':y='${feet}-h*0.4':shortest=1[${L}bgs]`,
      `[${L}bgs][${L}ch]overlay=x='${cx}-w/2+(${em.dx})*${ch}+${sl}':y='${feet}-h+(${em.dy})*${ch}+${marg}*(${S})':eval=frame[${L}${markFile ? "o0" : "o"}]`,
      ...(markFile
        ? (() => {
            const xi = m + (rig ? limbs.length + 2 : 1) + (act.photo ? 1 : 0) + (fgIn ? 1 : 0) + (stk ? 1 : 0);
            const t0 = act.mark === "x" ? 0.3 : 0.9;
            const pr = `min(1,max(0,(t-${t0})/0.45))`;
            const pop = `(1+2.70158*pow(${pr}-1,3)+1.70158*pow(${pr}-1,2))`;
            const cy = stk && act.mark === "circle" ? skY : stk && act.mark === "arrow" ? Math.round(skY - skH / 2 - MS * 0.4) : Math.round(g.H * (portrait ? 0.3 : 0.42)) - (act.mark === "arrow" ? Math.round(MS * 0.85) : 0);
            return [
              `[${xi}:v]format=rgba,scale=w='max(2,trunc(${MS}*${pop}/2)*2)':h='max(2,trunc(${MS}*${pop}/2)*2)':eval=frame:flags=bicubic[${L}xm]`,
              `[${L}o0][${L}xm]overlay=x='${markX}-overlay_w/2${act.mark === "x" ? `+9*sin(t*45)*max(0,1-(t-0.3)/0.7)` : ""}':y='${cy}-overlay_h/2${act.mark === "arrow" ? "+14*sin(t*7)" : ""}':eval=frame:enable='gte(t,${t0})'[${L}o]`,
            ];
          })()
        : []),
      `[${f}:v]fps=30,scale=${g.W}:${g.H}:flags=neighbor,format=rgba[${L}fx]`,
      ...(hasFront ? [`[${fr}:v]fps=30,scale=${g.W}:${g.H}:flags=bilinear,format=rgba[${L}fr]`, `[${L}o][${L}fr]overlay=0:0:eval=frame[${L}o2]`] : []),
      `[${hasFront ? L + "o2" : L + "o"}][${L}fx]overlay=0:0:eval=frame[${L}z]`,
      // a shake on big feelings only (whole-pixel steps are fine at this size); no per-frame zoom, which rounds to whole pixels and jitters
      shakeAmp
        ? `[${L}z]pad=${g.W + 40}:${g.H + 40}:20:20:color=black,crop=${g.W}:${g.H}:'20+${shakeX}':'20+${shakeY}'[${base}]`
        : `[${L}z]null[${base}]`,
    ];
    return { filters, out: `[${base}]` };
  };
  return {
    raws: [
      { path: bgPath, w: smooth ? vw : gw, h: smooth ? vh : gh }, { path: pxPath, w: gw, h: gh },
      { path: frPath, w: hasFront ? vw : 16, h: hasFront ? vh : 16 }, { path: fxPath, w: gw, h: gh },
    ],
    images: [...(rig ? [rig.body, ...limbs.map((l) => l.file), act.faceTrack ? { concat: act.faceTrack } : rig.faceHeads?.[emotion] ?? rig.head] : [modelPath]), ...(act.photo ? [clipIn ? { loopVideo: act.clip as string } : act.photo] : []), ...(fgIn ? [act.photoFg as string] : []), ...(stk ? [stk.file] : []), ...(markFile ? [markFile] : [])], fps, chain,
  };
}

// A thick red X with a white outline, as raw RGBA (size x size), for "no, that is wrong".
function redCross(S: number): Uint8Array {
  const px = new Uint8Array(S * S * 4);
  const m = S * 0.14, th = S * 0.075, ot = th + S * 0.025;
  const seg = (x: number, y: number, ax: number, ay: number, bx: number, by: number) => {
    const dx = bx - ax, dy = by - ay;
    const k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - (ax + k * dx), y - (ay + k * dy));
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const d = Math.min(seg(x, y, m, m, S - m, S - m), seg(x, y, S - m, m, m, S - m));
    const aOut = Math.max(0, Math.min(1, ot - d + 0.5));
    const aIn = Math.max(0, Math.min(1, th - d + 0.5));
    const o = (y * S + x) * 4;
    px[o] = Math.round(255 * (1 - aIn) + 229 * aIn);
    px[o + 1] = Math.round(255 * (1 - aIn) + 28 * aIn);
    px[o + 2] = Math.round(255 * (1 - aIn) + 28 * aIn);
    px[o + 3] = Math.round(255 * aOut);
  }
  return px;
}

function ringOrArrow(S: number, kind: "ring" | "arrow"): Uint8Array {
  const px = new Uint8Array(S * S * 4);
  const th = S * 0.04, ot = th + S * 0.02, c = S / 2;
  const seg = (x: number, y: number, ax: number, ay: number, bx: number, by: number) => {
    const dx = bx - ax, dy = by - ay;
    const k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - (ax + k * dx), y - (ay + k * dy));
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let d: number;
    if (kind === "ring") {
      // a slightly hand-drawn, wobbly ring
      const a = Math.atan2(y - c, x - c);
      d = Math.abs(Math.hypot(x - c, y - c) - (S * 0.42 + Math.sin(a * 3) * S * 0.012));
    } else {
      // an arrow pointing down: shaft and two head strokes
      d = Math.min(seg(x, y, c, S * 0.1, c, S * 0.88), seg(x, y, c, S * 0.9, c - S * 0.24, S * 0.62), seg(x, y, c, S * 0.9, c + S * 0.24, S * 0.62));
    }
    const t2 = kind === "arrow" ? th * 1.5 : th;
    const aOut = Math.max(0, Math.min(1, ot + (t2 - th) - d + 0.5));
    const aIn = Math.max(0, Math.min(1, t2 - d + 0.5));
    const o = (y * S + x) * 4;
    px[o] = Math.round(255 * (1 - aIn) + 229 * aIn);
    px[o + 1] = Math.round(255 * (1 - aIn) + 28 * aIn);
    px[o + 2] = Math.round(255 * (1 - aIn) + 28 * aIn);
    px[o + 3] = Math.round(255 * aOut);
  }
  return px;
}
function redRing(S: number): Uint8Array { return ringOrArrow(S, "ring"); }
function redArrow(S: number): Uint8Array { return ringOrArrow(S, "arrow"); }
