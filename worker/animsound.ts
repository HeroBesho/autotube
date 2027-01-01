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

export type Mood = "happy" | "party" | "comedy" | "suspense" | "dramatic" | "calm" | "action";
export const MOODS: Mood[] = ["happy", "party", "comedy", "suspense", "dramatic", "calm", "action"];
// every mood: tempo, the four chords of the loop (MIDI notes), the order in which the chord notes are played, how loud, which bass beats, which drums
const MOOD_CFG: Record<Mood, { bpm: number; chords: number[][]; gain: number; bass: number[]; drums: "none" | "soft" | "pop" | "drive"; stac?: boolean; pad?: boolean; low?: boolean }> = {
  happy: { bpm: 112, chords: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]], gain: 0.2, bass: [0, 2], drums: "soft" },
  party: { bpm: 124, chords: [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]], gain: 0.16, bass: [0, 1, 2, 3], drums: "pop" },
  comedy: { bpm: 132, chords: [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]], gain: 0.22, bass: [0, 2], drums: "soft", stac: true },
  suspense: { bpm: 84, chords: [[57, 60, 64], [53, 56, 60], [52, 56, 59], [53, 57, 60]], gain: 0.13, bass: [0], drums: "none", pad: true, low: true },
  dramatic: { bpm: 96, chords: [[57, 60, 64], [55, 59, 62], [53, 57, 60], [52, 55, 59]], gain: 0.15, bass: [0], drums: "soft", pad: true },
  calm: { bpm: 76, chords: [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]], gain: 0.15, bass: [0], drums: "none", pad: true },
  action: { bpm: 150, chords: [[57, 60, 64], [60, 64, 67], [55, 59, 62], [53, 57, 60]], gain: 0.15, bass: [0, 1, 2, 3], drums: "drive" },
};
const pad = (f: number, d: number) => gen(d, (t) => (Math.sin(2 * Math.PI * f * t) + 0.5 * Math.sin(2 * Math.PI * f * 1.005 * t) + 0.25 * Math.sin(2 * Math.PI * f * 2 * t)) * Math.min(1, t / (d * 0.3)) * Math.min(1, (d - t) / (d * 0.3)) * 0.3);
// transposition and tempo of a music loop; the library uses it to make several versions of one mood
const VARIANT = { shift: 0, tempo: 1 };
function music(m: Mix, total: number, mood: Mood) {
  const C0 = MOOD_CFG[mood] ?? MOOD_CFG.happy;
  const C = VARIANT.shift || VARIANT.tempo !== 1 ? { ...C0, bpm: C0.bpm * VARIANT.tempo, chords: C0.chords.map((c) => c.map((n) => n + VARIANT.shift)) } : C0;
  const beat = 60 / C.bpm, bar = beat * 4;
  const bars = Math.ceil(total / bar) + 1;
  for (let b = 0; b < bars; b++) {
    const ch = C.chords[b % 4], t0 = b * bar;
    const pat = b % 2 === 0 ? [0, 1, 2, 1, 2, 1, 2, 1] : [0, 2, 1, 2, 0, 2, 1, 2];
    if (C.pad) for (const n of ch) m.add(pad(NOTE(n), bar * 1.05), t0, mood === "suspense" ? 0.12 : 0.1, (n % 3 - 1) * 0.3);
    if (mood === "suspense") {
      // a slow heartbeat and now and then a high, thin note
      for (const k of [0, 0.5]) { m.add(thump(0.9), t0 + k * beat * 2, 0.7); m.add(thump(0.6), t0 + k * beat * 2 + 0.22, 0.5); }
      if (b % 2 === 1) m.add(gen(1.6, (t) => Math.sin(2 * Math.PI * NOTE(ch[2] + 24) * t * (1 + 0.004 * Math.sin(t * 30))) * Math.sin(Math.PI * t / 1.6) * 0.3), t0 + beat, 0.1, 0.4);
    } else if (mood === "calm") {
      for (let k = 0; k < 8; k++) m.add(marimba(NOTE(ch[[0, 1, 2, 1][k % 4]] + 12), 0.9), t0 + k * beat / 2, C.gain * 0.8, k % 2 ? 0.3 : -0.3);
    } else if (mood === "dramatic") {
      for (let k = 0; k < 4; k++) m.add(marimba(NOTE(ch[k % 3] + 12), 0.8), t0 + k * beat, C.gain, 0);
      m.add(gen(0.9, (t) => Math.sin(2 * Math.PI * (58 - 14 * t) * t) * Math.exp(-t * 4) * 0.9), t0, 0.6);
    } else if (C.stac) {
      // comedy: short plucked notes on the off-beats and a bouncing bass
      for (let k = 0; k < 8; k++) if (k % 2 === 1) m.add(marimba(NOTE(ch[pat[k]] + 12), 0.16), t0 + (k * beat) / 2, C.gain * 1.1, k % 4 === 1 ? -0.3 : 0.3);
      for (const k of [0, 1, 2, 3]) m.add(gen(0.2, (t) => (Math.sin(2 * Math.PI * NOTE(ch[k % 2 ? 2 : 0] - 24) * t) + 0.4 * Math.sin(4 * Math.PI * NOTE(ch[k % 2 ? 2 : 0] - 24) * t)) * Math.exp(-t * 14) * 0.7), t0 + k * beat, 0.34);
    } else {
      for (let k = 0; k < 8; k++) m.add(marimba(NOTE(ch[pat[k]] + (k % 4 === 3 ? 12 : 0) + 12), mood === "action" ? 0.3 : 0.5), t0 + (k * beat) / 2, C.gain, k % 2 ? 0.25 : -0.25);
    }
    if (mood !== "calm" && mood !== "suspense" && !C.stac) for (const k of C.bass) m.add(gen(0.45, (t) => Math.sin(2 * Math.PI * NOTE(ch[0] - 24) * t) * Math.exp(-t * 5) * Math.min(1, t / 0.01)), t0 + k * beat, 0.32);
    if (C.drums !== "none") for (let k = 0; k < 8; k++) if (k % 2) m.add(hat(), t0 + (k * beat) / 2, C.drums === "soft" ? 0.05 : 0.06);
    if (C.drums === "pop" || C.drums === "drive") {
      for (const k of [0, 1, 2, 3]) m.add(kick(), t0 + k * beat, C.drums === "drive" ? 0.6 : 0.5);
      for (const k of [1, 3]) m.add(clapSnd(), t0 + k * beat, 0.28);
      for (let k = 0; k < 8; k++) m.add(hat(0.04), t0 + (k * beat) / 2 + beat / 4, 0.07);
      if (C.drums === "drive") for (let k = 0; k < 8; k++) m.add(gen(0.16, (t) => (Math.sin(2 * Math.PI * NOTE(ch[0] - 12) * t) + 0.5 * Math.sign(Math.sin(2 * Math.PI * NOTE(ch[0] - 12) * t))) * Math.exp(-t * 16) * 0.5), t0 + (k * beat) / 2, 0.22);
    }
  }
}

const SQ = (f: number, t: number) => Math.sign(Math.sin(2 * Math.PI * f * t)) * 0.4 + Math.sin(2 * Math.PI * f * t);
const fanfare = (m: Mix, t: number) => { for (let k = 0; k < 4; k++) m.add(gen(0.5, (x) => SQ(NOTE([72, 76, 79, 84][k]), x) * Math.exp(-x * 3)), t + k * 0.13, 0.11); for (const n of [72, 76, 79, 84]) m.add(gen(1.8, (x) => SQ(NOTE(n), x) * Math.exp(-x * 1.6)), t + 0.6, 0.09); for (let k = 0; k < 10; k++) m.add(marimba(NOTE(96 + ((k * 5) % 12)), 0.6), t + 0.9 + k * 0.1, 0.16, ((k % 3) - 1) * 0.5); };


// ---------------------------------------------------------------- sound effects for transitions, comedy effects and places
// Everything here is generated by code (no recordings, no downloads), so it is original and free to use in monetized videos.
export const SFX_CATALOG = [
  { id: "whoosh", category: "transition", name: "Whoosh", licence: "Original, generated by code (worker/animsound.ts)", monetizable: true },
  { id: "swoosh_whip", category: "transition", name: "Fast whip swoosh", licence: "Original, generated by code (worker/animsound.ts)", monetizable: true },
  { id: "riser_boom", category: "transition", name: "Riser and boom", licence: "Original, generated by code (worker/animsound.ts)", monetizable: true },
  { id: "glitch", category: "transition", name: "Digital glitch", licence: "Original, generated by code (worker/animsound.ts)", monetizable: true },
  { id: "fade_down", category: "transition", name: "Soft fade swell", licence: "Original, generated by code (worker/animsound.ts)", monetizable: true },
  { id: "boing", category: "comedy", name: "Cartoon boing (impact)", licence: "Original, generated by code (worker/animsound.ts)", monetizable: true },
  { id: "record_scratch", category: "comedy", name: "Record scratch (freeze frame)", licence: "Original, generated by code (worker/animsound.ts)", monetizable: true },
  { id: "bloop", category: "comedy", name: "Sweat bloop", licence: "Original, generated by code (worker/animsound.ts)", monetizable: true },
  { id: "question", category: "comedy", name: "Question rise", licence: "Original, generated by code (worker/animsound.ts)", monetizable: true },
  { id: "stab", category: "comedy", name: "Shock stab", licence: "Original, generated by code (worker/animsound.ts)", monetizable: true },
  { id: "ding", category: "comedy", name: "Highlight ding", licence: "Original, generated by code (worker/animsound.ts)", monetizable: true },
  { id: "camera_flash", category: "comedy", name: "Camera flash zip", licence: "Original, generated by code (worker/animsound.ts)", monetizable: true },
  { id: "slowmo", category: "comedy", name: "Slow motion drop", licence: "Original, generated by code (worker/animsound.ts)", monetizable: true },
  { id: "steam", category: "comedy", name: "Anger steam", licence: "Original, generated by code (worker/animsound.ts)", monetizable: true },
  { id: "amb_traffic", category: "ambience", name: "Traffic", licence: "Original, generated by code (worker/animsound.ts)", monetizable: true },
  { id: "amb_birds", category: "ambience", name: "Birds", licence: "Original, generated by code (worker/animsound.ts)", monetizable: true },
  { id: "amb_wind", category: "ambience", name: "Wind", licence: "Original, generated by code (worker/animsound.ts)", monetizable: true },
  { id: "amb_rain", category: "ambience", name: "Rain", licence: "Original, generated by code (worker/animsound.ts)", monetizable: true },
  { id: "amb_crowd", category: "ambience", name: "Crowd murmur", licence: "Original, generated by code (worker/animsound.ts)", monetizable: true },
  { id: "amb_office", category: "ambience", name: "Office", licence: "Original, generated by code (worker/animsound.ts)", monetizable: true },
  { id: "amb_shop", category: "ambience", name: "Shop with scanner beeps", licence: "Original, generated by code (worker/animsound.ts)", monetizable: true },
  { id: "amb_restaurant", category: "ambience", name: "Restaurant", licence: "Original, generated by code (worker/animsound.ts)", monetizable: true },
  { id: "amb_water", category: "ambience", name: "Waves", licence: "Original, generated by code (worker/animsound.ts)", monetizable: true },
  { id: "amb_night", category: "ambience", name: "Night crickets", licence: "Original, generated by code (worker/animsound.ts)", monetizable: true },
  { id: "amb_hum", category: "ambience", name: "Room hum", licence: "Original, generated by code (worker/animsound.ts)", monetizable: true },
  { id: "amb_space", category: "ambience", name: "Space drone", licence: "Original, generated by code (worker/animsound.ts)", monetizable: true },
  { id: "amb_machines", category: "ambience", name: "Machines", licence: "Original, generated by code (worker/animsound.ts)", monetizable: true },
  { id: "amb_arcade", category: "ambience", name: "Arcade bleeps", licence: "Original, generated by code (worker/animsound.ts)", monetizable: true },
] as const;

const env = (x: number, d: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, x / d)));
const sweepNoise = (d: number, a0: number, a1: number, g = 0.5) => { const n = noise(len(d)); return gen(d, (t) => { const a = a0 + (a1 - a0) * (t / d); const k = Math.floor(t * SR); return (n[k] - 0.97 * (n[k - 1] ?? 0)) * a * env(t, d) * g; }); };
const SFX: Record<string, () => Float32Array> = {
  whoosh: () => { const n = lp(noise(len(0.6)), 0.12); return gen(0.6, (t) => n[Math.floor(t * SR)] * Math.pow(env(t, 0.6), 1.4) * 1.4); },
  swoosh_whip: () => { const n = hp(noise(len(0.32)), 0.15); return gen(0.32, (t) => n[Math.floor(t * SR)] * Math.pow(env(t, 0.32), 1.2) * 0.9 + Math.sin(2 * Math.PI * (300 + 1800 * t / 0.32) * t) * env(t, 0.32) * 0.06); },
  riser_boom: () => gen(1.0, (t) => t < 0.75 ? Math.sin(2 * Math.PI * (200 + 1400 * (t / 0.75) * (t / 0.75)) * t) * (t / 0.75) * 0.25 : Math.sin(2 * Math.PI * (90 - 40 * (t - 0.75)) * t) * Math.exp(-(t - 0.75) * 9) * 0.9),
  glitch: () => { const o = new Float32Array(len(0.3)); for (let k = 0; k < 7; k++) { const a = Math.floor(rnd() * len(0.26)), d = len(0.02 + rnd() * 0.03), f = 200 + rnd() * 2600, sq = rnd() > 0.5; for (let i = 0; i < d && a + i < o.length; i++) { const ph = Math.sin(2 * Math.PI * f * (i / SR)); o[a + i] += (sq ? Math.sign(ph) : ph) * 0.3 * (1 - i / d) + (rnd() * 2 - 1) * 0.12; } } return o; },
  fade_down: () => gen(0.7, (t) => Math.sin(2 * Math.PI * (440 - 260 * t / 0.7) * t) * env(t, 0.7) * 0.18 + Math.sin(2 * Math.PI * (660 - 390 * t / 0.7) * t) * env(t, 0.7) * 0.08),
  boing: () => gen(0.55, (t) => Math.sin(2 * Math.PI * (180 + 130 * Math.sin(t * 38) * Math.exp(-t * 6) + 80 * Math.exp(-t * 4)) * t * (1 + 0.5 * Math.exp(-t * 6))) * Math.exp(-t * 6) * 0.75 + Math.sin(2 * Math.PI * 55 * t) * Math.exp(-t * 30) * 0.8),
  record_scratch: () => { const n = noise(len(0.5)); return gen(0.5, (t) => { const k = Math.floor(t * SR); const sp = t < 0.28 ? Math.sin(t * 55) : 0; return ((n[k] * 0.5 + Math.sin(2 * Math.PI * (900 - 1600 * t) * t) * 0.35) * (t < 0.3 ? 0.8 : Math.exp(-(t - 0.3) * 20) * 0.8) * (0.55 + 0.45 * sp)); }); },
  bloop: () => gen(0.22, (t) => Math.sin(2 * Math.PI * (900 - 2200 * t) * t) * Math.exp(-t * 14) * 0.5),
  question: () => gen(0.5, (t) => { const f = t < 0.22 ? 420 + 380 * (t / 0.22) : 880 + 120 * Math.sin(t * 30); return (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t)) * Math.exp(-t * 4.5) * 0.32; }),
  stab: () => gen(0.55, (t) => { let v = 0; for (const f of [466, 494, 659]) v += (((f * t) % 1) * 2 - 1) * 0.5; return v * Math.exp(-t * 7) * 0.4; }),
  ding: () => gen(0.7, (t) => (Math.sin(2 * Math.PI * 1568 * t) + 0.4 * Math.sin(2 * Math.PI * 2352 * t)) * Math.exp(-t * 7) * 0.32),
  camera_flash: () => gen(0.4, (t) => Math.sin(2 * Math.PI * (600 + 5000 * Math.min(1, t / 0.1)) * t) * Math.exp(-t * 12) * 0.28),
  steam: () => sweepNoise(1.0, 0.1, 0.6, 0.55),
  slowmo: () => { const n = lp(noise(len(1.1)), 0.05); return gen(1.1, (t) => Math.sin(2 * Math.PI * (520 - 380 * t / 1.1) * t) * env(t, 1.1) * 0.2 + n[Math.floor(t * SR)] * env(t, 1.1) * 0.9 + Math.sin(2 * Math.PI * 48 * t) * Math.exp(-t * 2.5) * 0.4); },
};
const sfx = (m: Mix, id: string, t: number, g = 1, pan = 0) => { const f = SFX[id]; if (f) m.add(f(), t, g, pan); };

const TRANS_SFX: Record<string, [string, number][]> = {
  swipe: [["whoosh", 0.7]], slide: [["whoosh", 0.55]], whip: [["swoosh_whip", 1]], zoom: [["riser_boom", 0.7]], blur: [["whoosh", 0.35]],
  glitch: [["glitch", 0.9]], fade_black: [["fade_down", 0.9]], fade: [["fade_down", 0.5]], match: [["camera_flash", 0.5]], reveal: [["whoosh", 0.5], ["ding", 0.4]],
};
const FX_SFX: Record<string, [string, number][]> = {
  zoom: [["whoosh", 0.6]], shake: [["boing", 0.6]], impact: [["boing", 1]], freeze: [["record_scratch", 0.9]], sweat: [["bloop", 0.8]], question: [["question", 0.9]],
  shock: [["stab", 0.9]], circle: [["ding", 0.9], ["swoosh_whip", 0.4]], meanwhile: [["ding", 0.6], ["whoosh", 0.4]], speed: [["whoosh", 0.8]], flash: [["camera_flash", 0.9]], anger: [["steam", 0.8]], slow: [["slowmo", 0.9]],
};

/** A soft background for a place. Every kind is filtered noise plus a few small events, so it can be any length. */
function ambience(kind: string, d: number): Float32Array {
  const n = len(d), o = new Float32Array(n), at = (t: number) => Math.min(n - 1, Math.floor(t * SR));
  const base = (a: number, g: number, lf = 0) => { const z = lp(noise(n), a); for (let i = 0; i < n; i++) o[i] += z[i] * g * (lf ? 0.65 + 0.35 * Math.sin((2 * Math.PI * lf * i) / SR) : 1); };
  const burst = (t: number, f: number, dd: number, g: number, sweep = 0, sq = false) => { for (let i = 0; i < len(dd) && at(t) + i < n; i++) { const x = i / SR, ph = Math.sin(2 * Math.PI * (f + sweep * x) * x); o[at(t) + i] += (sq ? Math.sign(ph) * 0.6 : ph) * Math.sin(Math.PI * x / dd) * g; } };
  switch (kind) {
    case "traffic": base(0.03, 1.8); for (let t = 1; t < d - 1; t += 2.6 + rnd() * 2.5) { const z = lp(noise(len(2.4)), 0.08); for (let i = 0; i < z.length && at(t) + i < n; i++) o[at(t) + i] += z[i] * Math.pow(Math.sin(Math.PI * i / z.length), 2) * 1.6; } if (d > 3) burst(0.8 + rnd() * (d - 1.6), 430, 0.28, 0.06, 0, true); break;
    case "birds": base(0.02, 0.5); for (let t = 0.2; t < d - 0.3; t += 0.5 + rnd() * 1.4) { const f = 2400 + rnd() * 1800; for (let k = 0; k < 2 + Math.floor(rnd() * 3); k++) burst(t + k * 0.12, f, 0.09, 0.09, 6000 * (rnd() - 0.4)); } break;
    case "wind": base(0.04, 2.2, 0.35); base(0.012, 1.4, 0.17); break;
    case "rain": { const h2 = hp(noise(n), 0.35); for (let i = 0; i < n; i++) o[i] += h2[i] * 0.28; base(0.06, 0.8); break; }
    case "crowd": base(0.13, 2.2, 0.5); base(0.05, 1.5, 0.23); break;
    case "school": base(0.14, 2.0, 0.6); for (let t = 0.5; t < d; t += 1 + rnd() * 2) burst(t, 700 + rnd() * 500, 0.18, 0.05, 900); break;
    case "office": base(0.02, 0.9); for (let t = 0.3; t < d; t += 0.08 + rnd() * 0.25) if (rnd() < 0.5) { const z = hp(noise(len(0.012)), 0.4); for (let i = 0; i < z.length && at(t) + i < n; i++) o[at(t) + i] += z[i] * (1 - i / z.length) * 0.25; } break;
    case "shop": base(0.02, 0.8); base(0.08, 0.5, 0.4); for (let t = 0.8; t < d; t += 2 + rnd() * 3) burst(t, 1800, 0.07, 0.09, 0, true); break;
    case "restaurant": base(0.12, 1.7, 0.4); for (let t = 0.5; t < d; t += 0.6 + rnd() * 1.6) burst(t, 3000 + rnd() * 2400, 0.12, 0.05); break;
    case "water": for (let w = 0; w < d / 5 + 1; w++) { const z = lp(noise(len(5)), 0.07); for (let i = 0; i < z.length && at(w * 5) + i < n; i++) o[at(w * 5) + i] += z[i] * Math.pow(Math.sin(Math.PI * i / z.length), 1.5) * 2.4; } break;
    case "night": base(0.02, 0.4); for (let t = 0; t < d; t += 0.45) { const g2 = 0.06 + 0.04 * Math.sin(t * 3); for (let i = 0; i < len(0.3) && at(t) + i < n; i++) { const x = i / SR; o[at(t) + i] += Math.sin(2 * Math.PI * 4600 * x) * (Math.sin(2 * Math.PI * 38 * x) > 0 ? 1 : 0) * g2 * Math.sin(Math.PI * x / 0.3); } } break;
    case "hum": for (let i = 0; i < n; i++) o[i] += Math.sin((2 * Math.PI * 60 * i) / SR) * 0.1 + Math.sin((2 * Math.PI * 120 * i) / SR) * 0.05; base(0.02, 0.5); break;
    case "space": for (let i = 0; i < n; i++) { const x = i / SR; o[i] += (Math.sin(2 * Math.PI * 55 * x) * 0.2 + Math.sin(2 * Math.PI * 82.6 * x) * 0.14) * (0.8 + 0.2 * Math.sin(x * 0.9)); } base(0.01, 0.4); break;
    case "machines": base(0.05, 1.0); for (let t = 0; t < d; t += 0.5) { const z = lp(noise(len(0.1)), 0.1); for (let i = 0; i < z.length && at(t) + i < n; i++) o[at(t) + i] += z[i] * (1 - i / z.length) * 1.1; } break;
    case "arcade": base(0.03, 0.6); for (let t = 0.2; t < d; t += 0.2 + rnd() * 0.5) burst(t, 400 + rnd() * 1200, 0.08 + rnd() * 0.1, 0.08, (rnd() - 0.3) * 4000, true); break;
    default: base(0.03, 0.4);
  }
  // soft edges so neighbouring places blend
  const fd = Math.min(n >> 1, Math.floor(0.35 * SR));
  for (let i = 0; i < fd; i++) { const k = i / fd; o[i] *= k; o[n - 1 - i] *= k; }
  return o;
}

export function loadLocs(): Record<string, { amb?: string; o?: number }> {
  const ctx = { window: {} as Record<string, unknown>, Math };
  vm.runInNewContext(readFileSync(join(ANIM_DIR, "locs.js"), "utf8"), ctx);
  return (ctx.window.LOCS ?? {}) as Record<string, { amb?: string; o?: number }>;
}

/** Mixes the music and every effect for a storyboard whose beats already have t0/t1. */
export function makeSoundtrack(board: Board, total: number, opts: { music: boolean; sfx: boolean; mood?: Mood }): { left: Float32Array; right: Float32Array } {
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
      if (act.do === "vibrate") { const d = Math.max(0.3, Math.min(2.5, ((act.until ?? 1) - (act.from ?? 0)) * b.dur)); m.add(gen(d, (x) => (Math.sin(2 * Math.PI * 170 * x) * 0.6 + Math.sin(2 * Math.PI * 340 * x) * 0.2) * (0.62 + 0.38 * Math.sin(2 * Math.PI * 26 * x)) * Math.min(1, x * 40, (d - x) * 20) * 0.35), t, 0.8, panOf(prop.x)); }
    }
    // transitions between beats and comedy effects
    for (const b of M.beats as { i: number; t0: number; trans?: string }[]) {
      if (b.i === 0 || !b.trans) continue;
      for (const [id, g] of TRANS_SFX[b.trans] ?? []) sfx(m, id, Math.max(0, b.t0 - 0.12), g * 0.85);
    }
    for (const f of (M.fx ?? []) as { k: string; t: number }[]) for (const [id, g] of FX_SFX[f.k] ?? []) sfx(m, id, f.t, g * 0.9);
    // the sound of the place: one continuous bed for neighbouring beats that share it
    const locs = loadLocs();
    const ambOf = (b: { loc: string; tod: string }) => (b.tod === "storm" ? "rain" : locs[b.loc]?.amb ?? (b.tod === "night" && locs[b.loc]?.o ? "night" : "hum"));
    let i0 = 0;
    const bl = M.beats as { loc: string; tod: string; t0: number; t1: number }[];
    while (i0 < bl.length) {
      let i1 = i0; const kind = ambOf(bl[i0]);
      while (i1 + 1 < bl.length && ambOf(bl[i1 + 1]) === kind) i1++;
      const t0 = Math.max(0, bl[i0].t0 - 0.2), t1 = Math.min(total, bl[i1].t1 + 0.2);
      if (t1 > t0 + 0.3) m.add(ambience(kind, t1 - t0), t0, kind === "rain" ? 0.1 : 0.14);
      i0 = i1 + 1;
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

// ---------------------------------------------------------------- single sounds for the Studio sound library
const finish = (m: Mix, fadeSec: number) => {
  const L = m.L, R = m.R;
  let peak = 0.0001;
  for (let i = 0; i < L.length; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const k = 0.89 / peak, fd = Math.floor(fadeSec * SR);
  for (let i = 0; i < L.length; i++) { const f = Math.min(1, (L.length - i) / fd); L[i] = Math.tanh(L[i] * k * f); R[i] = Math.tanh(R[i] * k * f); }
  return { left: L, right: R };
};
export const hasSfx = (id: string) => Boolean(SFX[id]);
/** One catalogue sound effect on its own. */
export function renderSfx(id: string): { left: Float32Array; right: Float32Array } {
  seed = 11;
  const f = SFX[id];
  if (!f) throw new Error(`Unknown sound ${id}`);
  const sig = f();
  const m = new Mix(sig.length / SR + 0.15);
  m.add(sig, 0.02, 1, 0);
  return finish(m, 0.05);
}
/** A looping-length piece of music in one mood. shift = semitones, tempo = speed factor. */
export function renderMusic(mood: Mood, seconds: number, shift = 0, tempo = 1): { left: Float32Array; right: Float32Array } {
  seed = 7 + Math.round(shift * 13);
  VARIANT.shift = shift; VARIANT.tempo = tempo;
  try {
    const m = new Mix(seconds + 0.2);
    music(m, seconds, mood);
    return finish(m, 1.2);
  } finally { VARIANT.shift = 0; VARIANT.tempo = 1; }
}
export const musicBpm = (mood: Mood, tempo = 1) => Math.round(MOOD_CFG[mood].bpm * tempo);
/** A place's background sound, any length. */
export function renderAmbience(kind: string, seconds: number): { left: Float32Array; right: Float32Array } {
  seed = 5;
  const sig = ambience(kind, seconds);
  const m = new Mix(seconds + 0.1);
  m.add(sig, 0, 1, 0);
  return finish(m, 0.4);
}
