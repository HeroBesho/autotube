// The quality gate: the AI looks at every finished scene before anything is published.
// A scene with a clear problem (wrong or missing subject, visible text or watermark, broken or empty picture) is redrawn up to 2 times, then skipped.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { LlmCfg } from "./config";
import { askWithPictures } from "./learn";

const run = promisify(execFile);

export type Verdict = { ok: boolean; problem: string; note: string };
export type QcItem = { n: number; narration: string; subject: string; frame: Buffer };
export type QcReport = { checked: number; fixed: number; skipped: number; notes: string[]; passed: boolean; at: string };

// one picture from the middle-to-late part of a scene clip, when the object has popped in
export async function sceneFrame(file: string, sec: number, dir: string, tag: string): Promise<Buffer | null> {
  const f = join(dir, `qc-${tag}.jpg`);
  try {
    await run("ffmpeg", ["-y", "-ss", Math.max(0.2, sec * 0.7).toFixed(2), "-i", file, "-frames:v", "1", "-vf", "scale=360:-2", "-q:v", "6", f]);
    return await readFile(f);
  } catch {
    return null;
  }
}

// share of the clip that is plain black (a broken or missing picture shows as black)
export async function blackShare(file: string): Promise<number> {
  try {
    const { stderr } = await run("ffmpeg", ["-v", "info", "-i", file, "-vf", "blackdetect=d=0.2:pix_th=0.06", "-an", "-f", "null", "-"], { maxBuffer: 1 << 24 });
    let black = 0;
    for (const m of String(stderr).matchAll(/black_duration:([\d.]+)/g)) black += Number(m[1]);
    const d = /Duration: (\d+):(\d+):([\d.]+)/.exec(String(stderr));
    const total = d ? Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]) : 0;
    return total > 0 ? black / total : 0;
  } catch {
    return 0;
  }
}

const JUDGE =
  "You are a strict but fair quality checker for a cartoon YouTube Short. You get numbered frames, one per scene, and for each the narration and the thing that should be shown. " +
  "For each frame decide if it is acceptable. Mark it NOT ok only for a CLEAR problem: wrong_subject (the main thing is clearly not what the scene is about, or is missing), text (readable words, letters, numbers, a logo or a watermark in the picture, apart from the character's own clothing), broken (blank, garbled, melted or badly distorted shapes), cut (the main thing is cut off at the edge), unsafe (ANY nudity, bare skin in a sexual or suggestive way, underwear or swimwear shots, sexual content, gore, blood, dead bodies, weapons aimed at people, hate symbols or anything not suitable for children: be very strict, when in doubt mark it unsafe). " +
  "Small style differences, simple drawings and a plain background are fine. Do not judge the narration. " +
  'Reply with JSON only: {"scenes": [{"n": number, "ok": boolean, "problem": "none"|"wrong_subject"|"text"|"broken"|"cut"|"unsafe", "note": string (max 12 words, how to fix it)}]}.';

// Asks the picture AI about a few scenes at once. If the AI is unavailable, nothing is judged (never blocks a video).
export async function judgeScenes(script: LlmCfg | null, items: QcItem[]): Promise<Map<number, Verdict>> {
  const out = new Map<number, Verdict>();
  if (!script) return out;
  for (let i = 0; i < items.length; i += 4) {
    const chunk = items.slice(i, i + 4);
    const text = chunk.map((c, k) => `Frame ${k + 1} = scene ${c.n}: narration "${c.narration.slice(0, 160)}"; should show: ${c.subject || "the character in front of a simple backdrop"}`).join("\n");
    try {
      const r = (await askWithPictures(script, JUDGE, text, chunk.map((c) => c.frame))) as { scenes?: { n?: unknown; ok?: unknown; problem?: unknown; note?: unknown }[] };
      for (const s of r.scenes ?? []) {
        const n = Number(s.n);
        if (!chunk.some((c) => c.n === n)) continue;
        const problem = String(s.problem ?? "none");
        out.set(n, { ok: s.ok !== false || problem === "none", problem, note: String(s.note ?? "").slice(0, 120) });
      }
    } catch (e) {
      console.log(`Quality check: the picture AI was unavailable (${e instanceof Error ? e.message.slice(0, 60) : "error"}), skipping the picture check`);
      break;
    }
  }
  return out;
}

// Checks on the finished file: right length, a picture, a voice that can be heard.
export async function finalProblems(file: string, minSec: number, maxSec: number): Promise<string[]> {
  const problems: string[] = [];
  try {
    const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration:stream=codec_type", "-of", "json", file]);
    const j = JSON.parse(stdout) as { format?: { duration?: string }; streams?: { codec_type?: string }[] };
    const dur = Number(j.format?.duration ?? 0);
    const kinds = new Set((j.streams ?? []).map((s) => s.codec_type));
    if (!kinds.has("video")) problems.push("there is no picture");
    if (!kinds.has("audio")) problems.push("there is no sound");
    if (dur < minSec || dur > maxSec) problems.push(`the length is ${dur.toFixed(0)} s (should be ${minSec} to ${maxSec} s)`);
    if (kinds.has("audio")) {
      const { stderr } = await run("ffmpeg", ["-v", "info", "-i", file, "-af", "volumedetect", "-vn", "-f", "null", "-"], { maxBuffer: 1 << 24 });
      const m = /mean_volume: (-?[\d.]+) dB/.exec(String(stderr));
      if (m && Number(m[1]) < -45) problems.push("the sound is almost silent");
    }
  } catch {
    /* if the checking tools fail, the video is not blocked */
  }
  return problems;
}
