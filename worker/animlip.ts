// Lip sync. The mouth shapes are worked out from two real things: the words of the line and the voice audio that was made for it.
//   1. the audio is decoded and its loudness is measured every 10 ms, so we know exactly when somebody is talking and where the pauses are;
//   2. the text is turned into mouth shapes (visemes) letter by letter, for English and for Arabic;
//   3. the shapes are spread over the talking time: pauses in the audio are matched to the punctuation of the text, and inside each phrase
//      a vowel takes longer than a consonant, so the shapes land where the sounds are;
//   4. how wide the mouth opens follows the loudness of the real audio at that moment, so stressed words open wider, and silence closes the mouth.
// This is not a speech recognizer (it does not hear which word was said). It is an alignment of the known text to the measured audio.
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

/** The mouth shapes. The number is what is stored; worker/anim/core.js has the drawing parameters for each. */
export const VISEMES = ["X", "A", "E", "I", "O", "U", "M", "F", "L", "T", "S", "R", "W"] as const;
type V = (typeof VISEMES)[number];
const VI = (v: V) => VISEMES.indexOf(v);

/** [time in seconds from the start of the voice, viseme number, how open 0..1] */
export type LipKey = [number, number, number];

type Ph = { v: V; w: number; open: number; word: number; stress?: boolean };
type Unit = { ph: Ph[]; pause: number }; // a word, followed by a pause of the given strength (0 none, 1 comma, 2 sentence)

// ---------------------------------------------------------------- text to mouth shapes
const EN_DIGRAPH: [RegExp, V, number][] = [
  [/^th/, "T", 0.5], [/^sh/, "S", 0.45], [/^ch/, "S", 0.45], [/^ph/, "F", 0.4], [/^wh/, "W", 0.5], [/^qu/, "W", 0.5],
  [/^oo/, "U", 1.5], [/^ou/, "O", 1.4], [/^ow/, "O", 1.2], [/^oa/, "O", 1.4], [/^ee/, "I", 1.5], [/^ea/, "I", 1.4], [/^ai/, "E", 1.4], [/^ay/, "E", 1.3],
  [/^ie/, "I", 1.3], [/^oi/, "O", 1.3], [/^oy/, "O", 1.3], [/^au/, "A", 1.3], [/^aw/, "A", 1.3], [/^ng/, "L", 0.5], [/^ck/, "E", 0.3], [/^ght/, "E", 0.3],
];
const EN_CHAR: Record<string, [V, number, number]> = {
  a: ["A", 1, 1], e: ["E", 0.9, 0.7], i: ["I", 0.9, 0.5], o: ["O", 1, 0.8], u: ["U", 0.9, 0.5], y: ["I", 0.8, 0.4],
  b: ["M", 0.5, 0], p: ["M", 0.5, 0], m: ["M", 0.6, 0], f: ["F", 0.5, 0.15], v: ["F", 0.5, 0.15], l: ["L", 0.55, 0.35], r: ["R", 0.55, 0.3],
  s: ["S", 0.5, 0.15], z: ["S", 0.5, 0.15], w: ["W", 0.55, 0.3], d: ["L", 0.45, 0.3], t: ["L", 0.45, 0.3], n: ["L", 0.45, 0.3],
  k: ["E", 0.4, 0.3], g: ["E", 0.4, 0.3], c: ["E", 0.4, 0.3], q: ["W", 0.4, 0.3], x: ["S", 0.5, 0.2], h: ["E", 0.3, 0.3], j: ["S", 0.5, 0.2],
};
const AR_LONG: Record<string, [V, number, number]> = { "ا": ["A", 1.5, 1], "أ": ["A", 1.2, 1], "إ": ["I", 1.2, 0.6], "آ": ["A", 1.6, 1], "ى": ["A", 1.4, 0.9], "و": ["U", 1.3, 0.5], "ي": ["I", 1.3, 0.55], "ئ": ["I", 1, 0.5], "ؤ": ["U", 1, 0.5] };
const AR_CONS: Record<string, [V, number, number]> = {
  "ب": ["M", 0.5, 0], "م": ["M", 0.6, 0], "ف": ["F", 0.5, 0.15], "ل": ["L", 0.55, 0.35], "ر": ["R", 0.55, 0.3],
  "س": ["S", 0.5, 0.15], "ص": ["S", 0.5, 0.15], "ز": ["S", 0.5, 0.15], "ش": ["S", 0.5, 0.2], "ث": ["T", 0.5, 0.3], "ذ": ["T", 0.5, 0.3], "ظ": ["T", 0.5, 0.3],
  "د": ["L", 0.45, 0.3], "ت": ["L", 0.45, 0.3], "ط": ["L", 0.45, 0.3], "ن": ["L", 0.45, 0.3], "ض": ["L", 0.45, 0.3],
  "ك": ["E", 0.4, 0.3], "ق": ["E", 0.4, 0.3], "ج": ["S", 0.5, 0.25], "ح": ["E", 0.4, 0.35], "ه": ["E", 0.35, 0.35], "خ": ["E", 0.4, 0.3], "غ": ["E", 0.4, 0.3], "ع": ["A", 0.6, 0.55], "ء": ["E", 0.2, 0.2], "ة": ["E", 0.5, 0.3],
};
const AR_SHORT: Record<string, [V, number, number]> = { "\u064E": ["A", 0.6, 0.6], "\u0650": ["I", 0.6, 0.4], "\u064F": ["U", 0.6, 0.4] };

function wordPhonemes(word: string, ar: boolean, idx: number): Ph[] {
  const out: Ph[] = [];
  const push = (t: [V, number, number]) => out.push({ v: t[0], w: t[1], open: t[2], word: idx });
  if (ar) {
    const chars = [...word.replace(/[\u0640\u0651\u0652\u064B-\u064D\u0653-\u065F]/g, (m) => (m === "\u0651" ? m : ""))];
    let prevCons = false;
    for (const ch of chars) {
      if (AR_SHORT[ch]) { push(AR_SHORT[ch]); prevCons = false; continue; }
      if (AR_LONG[ch]) { push(AR_LONG[ch]); prevCons = false; continue; }
      if (AR_CONS[ch]) {
        // Arabic is usually written without short vowels: two consonants in a row get a light "a" between them
        if (prevCons) push(["A", 0.5, 0.5]);
        push(AR_CONS[ch]); prevCons = true; continue;
      }
      if (/[0-9]/.test(ch)) { push(["A", 0.9, 0.8]); prevCons = false; }
    }
    if (prevCons && out.length && out[out.length - 1].v !== "A") push(["A", 0.35, 0.4]);
    return out;
  }
  const w = word.toLowerCase().replace(/[^a-z0-9']/g, "");
  let i = 0;
  while (i < w.length) {
    const rest = w.slice(i);
    const dg = EN_DIGRAPH.find(([re]) => re.test(rest));
    if (dg) { out.push({ v: dg[1], w: dg[2], open: dg[1] === "U" || dg[1] === "O" || dg[1] === "I" || dg[1] === "E" || dg[1] === "A" ? 0.7 : 0.3, word: idx }); i += (/^ght/.test(rest) ? 3 : 2); continue; }
    const ch = w[i];
    if (/[0-9]/.test(ch)) { out.push({ v: "A", w: 0.9, open: 0.8, word: idx }); i++; continue; }
    if (ch === "e" && i === w.length - 1 && w.length > 2) { i++; continue; } // a silent final e
    if (ch === "'") { i++; continue; }
    const t = EN_CHAR[ch];
    if (t) out.push({ v: t[0], w: t[1], open: t[2], word: idx });
    i++;
  }
  return out;
}

export function units(text: string, ar: boolean): Unit[] {
  const out: Unit[] = [];
  const parts = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  let idx = 0;
  for (const raw of parts) {
    const tail = /[.!?…؟]+["')\]]*$/.test(raw) ? 2 : /[,;:،؛\u2014-]["')\]]*$/.test(raw) ? 1 : 0;
    const word = raw.replace(/[^\p{L}\p{N}']/gu, "");
    if (!word) { if (out.length && tail) out[out.length - 1].pause = Math.max(out[out.length - 1].pause, tail); continue; }
    const ph = wordPhonemes(word, ar, idx++);
    // the first vowel of a long word is stressed a little more
    const v0 = ph.find((p) => ["A", "E", "I", "O", "U"].includes(p.v));
    if (v0 && word.length > 3) v0.stress = true;
    out.push({ ph, pause: tail });
  }
  return out;
}

// ---------------------------------------------------------------- loudness of the real audio
async function envelope(file: string): Promise<{ env: number[]; hop: number }> {
  const { stdout } = await run("ffmpeg", ["-v", "error", "-i", file, "-f", "s16le", "-ac", "1", "-ar", "16000", "-"], { encoding: "buffer", maxBuffer: 64 * 1024 * 1024 });
  const buf = stdout as unknown as Buffer;
  const n = Math.floor(buf.length / 2), hopS = 160, env: number[] = [];
  for (let s = 0; s + 320 <= n; s += hopS) {
    let acc = 0;
    for (let k = 0; k < 320; k++) { const v = buf.readInt16LE((s + k) * 2) / 32768; acc += v * v; }
    env.push(Math.sqrt(acc / 320));
  }
  return { env, hop: 0.01 };
}

const smooth = (a: number[], r: number) => a.map((_, i) => { let s = 0, c = 0; for (let k = Math.max(0, i - r); k <= Math.min(a.length - 1, i + r); k++) { s += a[k]; c++; } return s / c; });

/** Lip keys for one spoken line. Times are seconds from the start of the voice file. */
export async function lipFor(file: string, text: string, langCode: string): Promise<{ keys: LipKey[]; duration: number }> {
  const ar = /^ar/i.test(langCode) || /[\u0600-\u06FF]/.test(text);
  const { env, hop } = await envelope(file);
  const duration = env.length * hop;
  if (!env.length) return { keys: [], duration: 0 };
  const sm = smooth(env, 1);
  const sorted = [...sm].sort((a, b) => a - b);
  const peak = sorted[Math.floor(sorted.length * 0.95)] || 0.05;
  const floor = sorted[Math.floor(sorted.length * 0.1)] || 0;
  const thr = Math.max(floor * 2.5, peak * 0.07, 0.004);
  // voiced frames; very short holes are closures inside words, not pauses
  const voiced = sm.map((e) => e > thr);
  for (let i = 0; i < voiced.length; i++) if (!voiced[i]) { let j = i; while (j < voiced.length && !voiced[j]) j++; if (j - i <= 6 && i > 0 && j < voiced.length) for (let k = i; k < j; k++) voiced[k] = true; i = j; }
  // remove blips shorter than 50 ms
  for (let i = 0; i < voiced.length; i++) if (voiced[i]) { let j = i; while (j < voiced.length && voiced[j]) j++; if (j - i < 5) for (let k = i; k < j; k++) voiced[k] = false; i = j; }
  const cum: number[] = [0]; // voiced time so far, by frame
  voiced.forEach((v, i) => cum.push(cum[i] + (v ? 1 : 0)));
  const total = cum[cum.length - 1];
  if (total < 5) return { keys: [], duration };
  // gaps in the audio: [start frame, end frame] of silences of 130 ms or more between talking
  const gaps: { a: number; b: number; at: number }[] = [];
  let first = voiced.indexOf(true), last = voiced.lastIndexOf(true);
  for (let i = first; i <= last; i++) if (!voiced[i]) { let j = i; while (j <= last && !voiced[j]) j++; if (j - i >= 13) gaps.push({ a: i, b: j, at: cum[i] / total }); i = j; }

  const us = units(text, ar);
  const flat: { p: Ph; u: number }[] = [];
  us.forEach((u, ui) => u.ph.forEach((p) => flat.push({ p, u: ui })));
  if (!flat.length) return { keys: [], duration };
  const W = flat.reduce((s, f) => s + f.p.w, 0) + us.reduce((s, u) => s + 0.35, 0);

  // match the pauses of the text (commas, full stops) to the silences of the audio, in order
  type Seg = { a: number; b: number; from: number; to: number }; // a voiced-time span (frames) for a run of units
  const bounds: { unit: number; at: number }[] = [];
  { let acc = 0; us.forEach((u, ui) => { acc += u.ph.reduce((s, p) => s + p.w, 0) + 0.35; if (u.pause && ui < us.length - 1) bounds.push({ unit: ui, at: acc / W }); }); }
  const used: { unit: number; gap: (typeof gaps)[number] }[] = [];
  let gi = 0;
  for (const b of bounds) {
    let best = -1, bd = 1;
    for (let g = gi; g < gaps.length; g++) { const d = Math.abs(gaps[g].at - b.at); if (d < bd) { bd = d; best = g; } if (gaps[g].at > b.at + 0.15) break; }
    if (best >= 0 && bd < 0.14) { used.push({ unit: b.unit, gap: gaps[best] }); gi = best + 1; }
  }
  // spans of voiced frames between matched gaps
  const cuts = used.map((u) => ({ unit: u.unit, f: u.gap.a }));
  const spans: Seg[] = [];
  let u0 = 0, f0 = first;
  for (const c of cuts) { spans.push({ a: f0, b: c.f, from: u0, to: c.unit }); u0 = c.unit + 1; f0 = used.find((u) => u.unit === c.unit)!.gap.b; }
  spans.push({ a: f0, b: last + 1, from: u0, to: us.length - 1 });

  const keys: LipKey[] = [];
  const frameAt = (fr: number) => fr * hop;
  const openAt = (t: number) => { const i = Math.min(sm.length - 1, Math.max(0, Math.round(t / hop))); return Math.min(1, sm[i] / (peak * 0.9)); };
  const restAt = (t: number) => { if (!keys.length || keys[keys.length - 1][1] !== 0) keys.push([Math.round(t * 1000) / 1000, 0, 0]); };
  for (const sp of spans) {
    if (sp.from > sp.to) continue;
    const list = flat.filter((f) => f.u >= sp.from && f.u <= sp.to);
    if (!list.length) continue;
    const wt = (f: { p: Ph }) => f.p.w;
    let spanW = list.reduce((s, f) => s + wt(f), 0);
    for (let ui = sp.from; ui <= sp.to; ui++) spanW += 0.35;
    // position inside the span is measured in voiced time, so silences inside it get no mouth shapes
    const v0 = cum[sp.a], v1 = cum[sp.b];
    if (v1 - v0 < 2) continue;
    const frameOfVoiced = (vt: number) => { let lo = sp.a, hi = sp.b; while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < vt) lo = mid + 1; else hi = mid; } return lo; };
    let acc = 0, lastUnit = -1;
    restAt(frameAt(sp.a) - 0.03);
    for (const f of list) {
      if (f.u !== lastUnit) { if (lastUnit >= 0) acc += 0.35; lastUnit = f.u; }
      const mid = v0 + ((acc + f.p.w / 2) / spanW) * (v1 - v0);
      const t = frameAt(frameOfVoiced(mid));
      const loud = openAt(t);
      const base = f.p.open * (f.p.stress ? 1.18 : 1);
      keys.push([Math.round(t * 1000) / 1000, VI(f.p.v), Math.round(Math.min(1, Math.max(0.08, base * (0.45 + 0.7 * loud))) * 100) / 100]);
      acc += f.p.w;
    }
    restAt(frameAt(sp.b) + 0.02);
  }
  keys.sort((a, b) => a[0] - b[0]);
  // two keys closer than 30 ms blur into one shape on screen: keep the wider one
  const out: LipKey[] = [];
  for (const k of keys) { const p = out[out.length - 1]; if (p && k[0] - p[0] < 0.03 && p[1] !== 0 && k[1] !== 0) { if (k[2] > p[2]) out[out.length - 1] = k; } else out.push(k); }
  return { keys: out, duration };
}
