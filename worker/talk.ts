// Makes the character's face come alive: the mouth opens and closes with how loud the voice is, and the eyes blink now and then.
// It works by choosing, for every frame, one of the saved faces (base, mouth open, eyes closed) and writing the choice as a short
// image list that ffmpeg plays as the head's picture.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

const run = promisify(execFile);
const FPS = 30;
const AUDIO_DELAY = 0.2; // the voice starts 0.2 s into the scene (adelay in the scene render)

// How loud the voice is in each 1/30 s, from 0 to 1 (relative to the loud parts of this line).
export async function loudness(voice: string): Promise<number[]> {
  const { stdout } = await run("ffmpeg", ["-v", "error", "-i", voice, "-ac", "1", "-ar", "8000", "-f", "s16le", "-"], { encoding: "buffer", maxBuffer: 1 << 28 });
  const buf = stdout as unknown as Buffer;
  const per = Math.round(8000 / FPS);
  const n = Math.floor(buf.length / 2 / per);
  const rms: number[] = [];
  for (let f = 0; f < n; f++) {
    let s = 0;
    for (let k = 0; k < per; k++) {
      const v = buf.readInt16LE((f * per + k) * 2) / 32768;
      s += v * v;
    }
    rms.push(Math.sqrt(s / per));
  }
  const sorted = [...rms].sort((a, b) => a - b);
  const top = sorted[Math.floor(sorted.length * 0.92)] || 0;
  return top > 0.003 ? rms.map((v) => Math.min(1, v / top)) : rms.map(() => 0);
}

// Which frames have the mouth open: it opens when the voice is loud, closes when it is quiet, and never flickers faster than about 10 times a second.
export function mouthOpen(level: number[], frames: number): boolean[] {
  const out: boolean[] = [];
  const shift = Math.round(AUDIO_DELAY * FPS);
  let open = false, held = 0;
  for (let f = 0; f < frames; f++) {
    const l = level[f - shift] ?? 0;
    if (held > 0) held--;
    else if (!open && l > 0.3) { open = true; held = 2; }
    else if (open && l < 0.16) { open = false; held = 2; }
    out.push(open);
  }
  return out;
}

// Blinks at uneven gaps of 2.2 to 4.6 seconds, each lasting about 0.15 s. The same seed always gives the same blinks.
export function blinkFrames(frames: number, seed: number): boolean[] {
  let x = (seed * 2654435761 + 12345) >>> 0;
  const rnd = () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296);
  const out = new Array<boolean>(frames).fill(false);
  let f = Math.round((0.8 + rnd() * 1.8) * FPS);
  while (f < frames) {
    for (let k = 0; k < 5 && f + k < frames; k++) out[f + k] = true;
    f += 5 + Math.round((2.2 + rnd() * 2.4) * FPS);
  }
  return out;
}

export type FaceSet = Record<string, string>;

// The list of pictures (with how long each shows) for one scene's head, or null when the character has no extra faces to switch between.
export async function buildFaceTrack(faces: FaceSet | undefined, emotion: string, voice: string, sec: number, seed: number, dir: string, tag: string, fallbackHead: string): Promise<string | null> {
  if (!faces) return null;
  const base = faces[emotion] ?? fallbackHead;
  const openFace = faces[`${emotion}_open`] ?? null;
  const blinkFace = faces["blink"] ?? null;
  if (!openFace && !blinkFace) return null;
  const frames = Math.max(2, Math.ceil(sec * FPS) + 1);
  let open: boolean[] = new Array(frames).fill(false);
  if (openFace) {
    try { open = mouthOpen(await loudness(voice), frames); } catch { /* no voice information: the mouth stays closed */ }
  }
  const blink = blinkFace ? blinkFrames(frames, seed) : new Array<boolean>(frames).fill(false);
  const pick = (f: number) => (blink[f] && blinkFace ? blinkFace : open[f] && openFace ? openFace : base);
  const lines: string[] = [];
  let cur = pick(0), start = 0;
  const flush = (end: number) => { lines.push(`file '${cur.replace(/'/g, "'\\''")}'`, `duration ${((end - start) / FPS).toFixed(4)}`); };
  for (let f = 1; f < frames; f++) {
    const p = pick(f);
    if (p !== cur) { flush(f); cur = p; start = f; }
  }
  flush(frames);
  lines.push(`file '${cur.replace(/'/g, "'\\''")}'`); // ffmpeg needs the last picture named once more
  const list = join(dir, `${tag}-face.txt`);
  await writeFile(list, lines.join("\n") + "\n");
  return list;
}
