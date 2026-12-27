// The soundtrack of an animated video, made by code: music plus sound effects that follow what happens on stage.
// The same storyboard that drives the pictures (worker/anim/core.js) tells us when somebody walks, digs, eats, climbs or cheers.
import { readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import vm from "node:vm";
import type { Board } from "./animplan";

export const ANIM_DIR = join(process.cwd(), "worker", "anim");
const SR = 44100;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function loadCore(): any {
  const ctx = { window: {} as Record<string, unknown>, Math };
  vm.runInNewContext(readFileSync(join(ANIM_DIR, "core.js"), "utf8"), ctx);
  return ctx.window.AN;
}

const NOTE = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
let seed = 7;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const noise = (n: number) => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = rnd() * 2 - 1; return a; };
const len = (d: number) => Math.max(1, Math.floor(d * SR));
function lp(x: Float32Array, a: number) { const y = new Float32Array(x.length); let p = 0; for (let i = 0; i < x.length; i++) { p += a * (x[i] - p); y[i] = p; } return y; }
const hp = (x: Float32Array, a: number) => { const l = lp(x, a); const y = new Float32Array(x.length); for (let i = 0; i < x.length; i++) y[i] = x[i] - l[i]; return y; };
function gen(d: number, f: (t: number) => number) { const n = len(d), a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = f(i / SR); return a; }
const marimba = (f: number, d = 0.5) => gen(d, (t) => (Math.sin(2 * Math.PI * f * t) + 0.35 * Math.sin(2 * Math.PI * f * 4 * t) * Math.exp(-t * 25) + 0.15 * Math.sin(2 * Math.PI * f * 10 * t) * Math.exp(-t * 60)) * Math.exp(-t * 7) * Math.min(1, t / 0.002));
const thump = (g = 0.5) => { const n = noise(len(0.12)); const l = lp(n, 0.08); return gen(0.12, (t) => (Math.sin(2 * Math.PI * (110 - 400 * t) * t) * Math.exp(-t * 35) + l[Math.floor(t * SR)] * Math.exp(-t * 45)) * g); };
const kick = () => gen(0.28, (t) => Math.sin(2 * Math.PI * (130 * Math.exp(-t * 22) + 42) * t) * Math.exp(-t * 11) * 0.9);
const hat = (d = 0.05) => { const h = hp(noise(len(d)), 0.5); return gen(d, (t) => h[Math.floor(t * SR)] * Math.exp(-t * 70)); };
const clapSnd = () => { const h = hp(noise(len(0.14)), 0.25); return gen(0.14, (t) => h[Math.floor(t * SR)] * Math.exp(-t * 38) * 0.8); };
const crunch = (g = 0.5) => { const h = hp(noise(len(0.03)), 0.4); return gen(0.03, (t) => h[Math.floor(t * SR)] * Math.exp(-t * 90) * g); };

class Mix {
  L: Float32Array; R: Float32Array;
  constructor(public seconds: number) { this.L = new Float32Array(len(seconds)); this.R = new Float32Array(len(seconds)); }
  add(sig: Float32Array, t: number, g = 1, pan = 0) {
    const i0 = Math.floor(t * SR);
    if (i0 >= this.L.length || i0 + sig.length < 0) return;
    const gl = g * (1 - Math.max(0, pan)), gr = g * (1 + Math.min(0, pan));
    for (let k = Math.max(0, -i0); k < sig.length && i0 + k < this.L.length; k++) { this.L[i0 + k] += sig[k] * gl; this.R[i0 + k] += sig[k] * gr; }
  }
}

function music(m: Mix, total: number, mood: "happy" | "party") {
  const bpm = mood === "party" ? 124 : 112, beat = 60 / bpm, bar = beat * 4;
  const chords = mood === "party" ? [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]] : [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]];
  const bars = Math.ceil(total / bar) + 1;
  for (let b = 0; b < bars; b++) {
    const ch = chords[b % 4], t0 = b * bar;
    const pat = b % 2 === 0 ? [0, 1, 2, 1, 2, 1, 2, 1] : [0, 2, 1, 2, 0, 2, 1, 2];
    for (let k = 0; k < 8; k++) m.add(marimba(NOTE(ch[pat[k]] + (k % 4 === 3 ? 12 : 0) + 12), 0.5), t0 + (k * beat) / 2, mood === "party" ? 0.16 : 0.2, k % 2 ? 0.25 : -0.25);
    for (const k of mood === "party" ? [0, 1, 2, 3] : [0, 2]) m.add(gen(0.45, (t) => Math.sin(2 * Math.PI * NOTE(ch[0] - 24) * t) * Math.exp(-t * 5) * Math.min(1, t / 0.01)), t0 + k * beat, 0.32);
    for (let k = 0; k < 8; k++) if (k % 2) m.add(hat(), t0 + (k * beat) / 2, 0.05);
    if (mood === "party") { for (const k of [0, 1, 2, 3]) m.add(kick(), t0 + k * beat, 0.5); for (const k of [1, 3]) m.add(clapSnd(), t0 + k * beat, 0.28); for (let k = 0; k < 8; k++) m.add(hat(0.04), t0 + (k * beat) / 2 + beat / 4, 0.07); }
  }
}

const SQ = (f: number, t: number) => Math.sign(Math.sin(2 * Math.PI * f * t)) * 0.4 + Math.sin(2 * Math.PI * f * t);
const fanfare = (m: Mix, t: number) => { for (let k = 0; k < 4; k++) m.add(gen(0.5, (x) => SQ(NOTE([72, 76, 79, 84][k]), x) * Math.exp(-x * 3)), t + k * 0.13, 0.11); for (const n of [72, 76, 79, 84]) m.add(gen(1.8, (x) => SQ(NOTE(n), x) * Math.exp(-x * 1.6)), t + 0.6, 0.09); for (let k = 0; k < 10; k++) m.add(marimba(NOTE(96 + ((k * 5) % 12)), 0.6), t + 0.9 + k * 0.1, 0.16, ((k % 3) - 1) * 0.5); };

/** Mixes the music and every effect for a storyboard whose beats already have t0/t1. */
export function makeSoundtrack(board: Board, total: number, opts: { music: boolean; sfx: boolean; mood?: "happy" | "party" }): { left: Float32Array; right: Float32Array } {
  seed = 7;
  const AN = loadCore();
  const m = new Mix(total + 0.5);
  if (opts.music) music(m, total, opts.mood ?? (board.setting === "night" ? "party" : "happy"));
  if (opts.sfx) {
    const M = AN.build(board);
    const panOf = (x: number) => Math.max(-0.6, Math.min(0.6, (x - 50) / 60));
    const seen = new Set<string>();
    const once = (key: string, t: number) => { const k = `${key}@${Math.round(t * 5)}`; if (seen.has(k)) return false; seen.add(k); return true; };
    for (const a of M.actors) for (const c of a.acts) {
      const crowd = Boolean(a.crowd), g = crowd ? 0.5 : 1, pan = crowd ? 0 : panOf(a.x0);
      const T0 = c.t0, T1 = c.t1;
      if ((c.type === "walk" || c.type === "run" || c.type === "carry") && c.xTo !== undefined && c.xTo !== c.xFrom && !crowd) { const step = c.type === "run" ? 0.24 : 0.36; for (let t = T0 + 0.1; t < T1 - 0.05; t += step) m.add(thump(c.type === "run" ? 0.3 : 0.35), t, 1, pan); }
      if (c.type === "dig" && !crowd) for (let k = 0; k < 12; k++) { const ti = T0 + 0.8 * k + 0.496; if (ti > T1 + 0.2) break; m.add(hp(noise(len(0.16)), 0.2).map((v, i, arr) => v * Math.sin((Math.PI * i) / arr.length) * 0.18) as Float32Array, ti - 0.28); const n = lp(noise(len(0.22)), 0.12); m.add(gen(0.22, (t) => n[Math.floor(t * SR)] * Math.exp(-t * 20) + Math.sin(2 * Math.PI * 70 * t) * Math.exp(-t * 25) * 0.6), ti, 0.8, pan); const f = lp(noise(len(0.35)), 0.05); m.add(gen(0.35, (t) => f[Math.floor(t * SR)] * Math.exp(-t * 10)), ti + 0.1, 0.35); }
      if (c.type === "eat") for (const b of AN.biteTimes(c) as number[]) { for (let k = 0; k < 4; k++) m.add(crunch(0.5), b + 0.02 + k * 0.045, 1, pan); m.add(gen(0.2, (t) => Math.sin(2 * Math.PI * (260 - 300 * t) * t) * Math.exp(-t * 20) * 0.4), b, 1, pan); m.add(gen(0.25, (t) => Math.sin(2 * Math.PI * (300 * t - 300 * t * t / 0.25 * 1)) * Math.sin(Math.PI * t / 0.25) * 0.3), b + 0.6, 1, pan); }
      if (c.type === "climb") { for (let t = T0; t < T1; t += 0.31) if (!crowd || once("climb", t)) m.add(gen(0.07, (x) => Math.sin(2 * Math.PI * 520 * x) * Math.exp(-x * 60) * 0.5 + 0.0), t, crowd ? 0.5 : 0.7, pan); }
      if (c.type === "jump" && (!crowd || once("jump", T0))) for (let t = T0; t < T1; t += 0.6) m.add(gen(0.22, (x) => Math.sin(2 * Math.PI * (300 + 700 * x / 0.22) * x) * Math.exp(-x * 9) * 0.5), t, g, pan);
      if (c.type === "clap" && (!crowd || once("clap", T0))) for (let t = T0; t < Math.min(T1, T0 + 2.2); t += crowd ? 0.13 : 0.27) m.add(clapSnd(), t + (crowd ? rnd() * 0.06 : 0), crowd ? 0.22 : 0.5, pan);
      if (c.type === "cheer" && (!crowd || once("cheer", T0))) { const n = lp(noise(len(1.1)), 0.18); m.add(gen(1.1, (t) => n[Math.floor(t * SR)] * Math.sin(Math.PI * Math.min(1, t / 1.1)) * (0.7 + 0.3 * Math.sin(t * 40))), T0, crowd ? 0.9 : 0.5, pan); if (!crowd) m.add(gen(0.45, (t) => Math.sin(2 * Math.PI * (500 + 500 * t / 0.45) * t) * Math.sin(Math.PI * t / 0.45) * 0.35), T0, 1, pan); }
      if (c.type === "laugh" && (!crowd || once("laugh", T0))) for (let k = 0; k < 7; k++) m.add(gen(0.11, (t) => { const f = 330 + k * 14 - t * 400; return (Math.sin(2 * Math.PI * f * t) + 0.4 * Math.sin(4 * Math.PI * f * t)) * Math.sin(Math.PI * t / 0.11) * 0.28; }), T0 + k * 0.14, crowd ? 0.7 : 1, pan);
      if ((c.type === "surprised" || c.type === "scared") && (!crowd || once("gasp", T0))) m.add(gen(0.3, (t) => { const n = hp(noise(1), 1)[0]; return (rnd() * 2 - 1) * 0.0 + n * 0 + Math.sin(2 * Math.PI * (400 + 900 * t / 0.3) * t) * Math.sin(Math.PI * t / 0.3) * 0.3; }), T0, g, pan);
      if (c.type === "sad" && !crowd) for (let k = 0; k < 3; k++) m.add(gen(0.5, (t) => { const f = 330 - k * 30; return (Math.sin(2 * Math.PI * f * t * (1 + 0.02 * Math.sin(t * 40))) * 0.6 + 0.2 * Math.sin(4 * Math.PI * f * t)) * Math.sin(Math.PI * Math.min(1, t / 0.5)) * 0.25; }), T0 + 0.15 + k * 0.5, 1, pan);
      if (c.type === "fall" && !crowd) { m.add(gen(0.7, (t) => Math.sin(2 * Math.PI * (1200 * t - 1100 * t * t / 0.7 * 0.5) * t * 0.5) * Math.sin(Math.PI * t / 0.7) * 0.3), T0, 1, pan); m.add(thump(0.8), T0 + 0.55, 1, pan); }
    }
    for (const p of M.props) {
      // actions on props are stored in the beats
      void p;
    }
    for (const b of M.beats) for (const act of (b.acts ?? []) as { who: string; do: string; from?: number; until?: number }[]) {
      const t = b.t0 + Math.max(0, Math.min(1, act.from ?? 0)) * b.dur;
      if (act.who === "stage" && act.do === "confetti") { fanfare(m, t); continue; }
      const prop = M.props.find((q: { id: string }) => q.id === act.who);
      if (!prop) continue;
      if (act.do === "appear") m.add(gen(0.25, (x) => Math.sin(2 * Math.PI * (900 * Math.exp(-15 * x) + 300) * x) * Math.exp(-x * 18) * 0.8), t, 0.7, panOf(prop.x));
      if (act.do === "rise") { const n = lp(noise(len(1.4)), 0.03); m.add(gen(1.4, (x) => n[Math.floor(x * SR)] * Math.pow(Math.sin(Math.PI * x / 1.4), 1.5) * 0.5), t - 0.1, 1, panOf(prop.x)); m.add(thump(1), t - 0.15, 0.9, panOf(prop.x)); }
      if (act.do === "open") {
        const d = 1.2, jit = 0.8; m.add(gen(d, (x) => { const f = 160 + 90 * Math.sin(Math.PI * x / d) + 14 * Math.sin(2 * Math.PI * 23 * x) + jit * (rnd() * 2 - 1); return Math.sin(2 * Math.PI * f * x) * Math.pow(Math.sin(Math.PI * x / d), 0.6) * 0.35 * (0.7 + 0.3 * Math.sin(2 * Math.PI * 31 * x)); }), t, 1, panOf(prop.x));
        [84, 88, 91, 96, 100].forEach((n, k) => m.add(marimba(NOTE(n), 0.9), t + 0.8 + k * 0.07, 0.3, -0.5 + k * 0.25));
      }
      if (act.do === "shake") for (let k = 0; k < 8; k++) m.add(crunch(0.5), t + k * 0.05);
    }
  }
  const L = m.L, R = m.R;
  const fade = (i: number) => Math.min(1, (L.length - i) / (0.6 * SR));
  let peak = 0.0001;
  for (let i = 0; i < L.length; i++) { L[i] *= fade(i); R[i] *= fade(i); peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); }
  const k = 0.89 / peak;
  for (let i = 0; i < L.length; i++) { L[i] = Math.tanh(L[i] * k * 1.1); R[i] = Math.tanh(R[i] * k * 1.1); }
  return { left: L, right: R };
}

export async function writeWav(file: string, s: { left: Float32Array; right: Float32Array }): Promise<void> {
  const n = s.left.length, buf = Buffer.alloc(44 + n * 4);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { buf.writeInt16LE(Math.round(s.left[i] * 31000), 44 + i * 4); buf.writeInt16LE(Math.round(s.right[i] * 31000), 46 + i * 4); }
  await writeFile(file, buf);
}
