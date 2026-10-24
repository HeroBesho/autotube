import { execFile } from "child_process";
import { mkdtemp, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import { promisify } from "util";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ProviderError,
  chatJson,
  edgeVoice,
  elevenVoice,
  falVideo,
  freeImage,
  pexelsClipUrl,
  replicateVideo,
  safetyCheck,
  speechVoice,
  youtubeAccessToken,
  youtubeThumbnail,
  youtubeUpload,
} from "./providers";
import { loadConfig, type VideoCfg, type VoiceCfg } from "./config";
import { TONES, languageFor } from "../src/lib/languages";

const run = promisify(execFile);
const CLIP_SECONDS = 6;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Db = SupabaseClient<any, "public", any>;

type Video = {
  id: string;
  user_id: string;
  prompt: string | null;
  category: string | null;
  duration_sec: number;
  is_series: boolean;
  series_id: string | null;
  thumbnail_url: string | null;
};

type Plan = {
  title: string;
  description: string;
  narration: string;
  shots: string[];
  tags: string[];
  category?: string;
};

async function setStatus(db: Db, id: string, status: string, extra: Record<string, unknown> = {}) {
  await db.from("videos").update({ status, updated_at: new Date().toISOString(), ...extra }).eq("id", id);
}

async function download(url: string, to: string) {
  const res = await fetch(url);
  if (!res.ok) throw new ProviderError("A rendered clip could not be downloaded.");
  await writeFile(to, Buffer.from(await res.arrayBuffer()));
}

// Runs a limited number of async jobs at once so providers are not flooded.
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    })
  );
  return out;
}

const clean = (s: string, max: number) => s.replace(/[<>]/g, "").trim().slice(0, max);

const PORTRAIT = "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=25,format=yuv420p";

// Every clip is brought to the same size and speed so they can be joined.
async function normalizeVideo(src: string, out: string) {
  await run("ffmpeg", ["-y", "-stream_loop", "-1", "-i", src, "-t", String(CLIP_SECONDS), "-vf", PORTRAIT, "-an", "-c:v", "libx264", out]);
}

async function imageToClip(img: string, out: string) {
  await run("ffmpeg", [
    "-y", "-i", img,
    "-vf",
    "scale=1350:2400:force_original_aspect_ratio=increase,crop=1350:2400," +
      `zoompan=z='min(zoom+0.0012,1.2)':d=${CLIP_SECONDS * 25}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1080x1920:fps=25,format=yuv420p`,
    "-frames:v", String(CLIP_SECONDS * 25), "-an", "-c:v", "libx264", out,
  ]);
}

async function makeClips(video: VideoCfg, shots: string[], dir: string): Promise<string[]> {
  if (video.kind === "fal" || video.kind === "replicate") {
    const render = (prompt: string) => (video.kind === "fal" ? falVideo(video.key, prompt) : replicateVideo(video.key, prompt));
    const urls = await mapLimit(shots, 3, (shot) => render(shot));
    return mapLimit(urls, 4, async (url, i) => {
      const p = join(dir, `clip${i}.mp4`);
      await download(url, p);
      return p;
    });
  }
  if (video.kind === "pexels") {
    return mapLimit(shots, 2, async (shot, i) => {
      const raw = join(dir, `raw${i}.mp4`);
      await download(await pexelsClipUrl(video.key, shot), raw);
      const out = join(dir, `clip${i}.mp4`);
      await normalizeVideo(raw, out);
      return out;
    });
  }
  return mapLimit(shots, 2, async (shot, i) => {
    const img = join(dir, `img${i}.jpg`);
    await writeFile(img, await freeImage(shot));
    const out = join(dir, `clip${i}.mp4`);
    await imageToClip(img, out);
    return out;
  });
}

function makeVoice(voice: VoiceCfg, text: string, langVoice: string, langCode: string): Promise<Buffer> {
  if (voice.kind === "elevenlabs") return elevenVoice(voice.key, text);
  if (voice.kind === "openai-tts") return speechVoice(voice, text);
  // An English voice cannot read another language, so the language's own voice is used instead.
  const name = langCode !== "en" && voice.voice.startsWith("en-") ? langVoice : voice.voice;
  return edgeVoice(text, name);
}

export async function processVideo(db: Db, video: Video): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), "autotube-"));

  try {
    const cfg = await loadConfig(db, video.user_id);
    const script = cfg.script;
    if (!script || !cfg.youtube || !cfg.google) {
      return void (await db.rpc("fail_video", {
        p_video: video.id,
        p_status: "failed",
        p_error: "A script writer key, your Google app or your YouTube channel is missing. Add it on the API keys tab and try again.",
      }));
    }

    const { data: profileRow } = await db.from("profiles").select("preferences").eq("id", video.user_id).single();
    const prefs = (profileRow?.preferences ?? {}) as { language?: string; tone?: string; privacy?: string; footer?: string };
    const lang = languageFor(prefs.language);
    const tone = TONES.find((t) => t.id === prefs.tone)?.name ?? TONES[0].name;

    // 1. Check the user's own idea before spending anything on it.
    await setStatus(db, video.id, "writing");
    if (video.prompt) {
      const first = await safetyCheck(script, video.prompt);
      if (first.flagged) return void (await blocked(db, video.id, first.categories));
    }

    // 2. Write the idea, script, title and description.
    let previous: string[] = [];
    if (video.is_series && video.series_id) {
      const { data } = await db
        .from("videos")
        .select("title")
        .eq("series_id", video.series_id)
        .eq("status", "published")
        .order("created_at", { ascending: false })
        .limit(6);
      previous = (data ?? []).map((r) => r.title as string).filter(Boolean);
    }

    const shotCount = Math.max(2, Math.ceil(video.duration_sec / CLIP_SECONDS));
    const words = Math.round(video.duration_sec * 2.3);

    const plan = await chatJson<Plan>(
      script,
      "You write short, original, family-friendly YouTube videos. Reply with JSON only: " +
        '{"title": string (max 80 chars, no clickbait lies), "description": string (2-3 sentences), ' +
        `"narration": string (about ${words} words, spoken aloud, no stage directions), ` +
        `"shots": string[] (exactly ${shotCount} visual descriptions, each one self-contained, no text on screen, no real people, no logos), ` +
        '"tags": string[] (5-8 tags), "category": string}. ' +
        "Never include hateful, sexual, violent or misleading content. " +
        `Write the title, description, narration and tags in ${lang.name.split(" (")[0]}. Write the shot descriptions in English. Tone: ${tone}.`,
      [
        video.prompt ? `Idea from the creator: ${video.prompt}` : "Choose a fresh idea yourself.",
        video.category ? `Category: ${video.category}` : "Choose a fitting category.",
        `Length: ${video.duration_sec} seconds.`,
        video.is_series
          ? `This is episode ${previous.length + 1} of a series. Earlier episodes: ${previous.join("; ") || "none yet"}. Do not repeat them.`
          : "This is a standalone video.",
      ].join("\n")
    );

    const shots = (plan.shots ?? []).slice(0, shotCount).map((s) => clean(String(s), 400));
    if (!plan.title || !plan.narration || shots.length === 0) {
      throw new ProviderError("The writer did not return a usable script.");
    }

    // 3. Safety check on everything that will be published.
    await setStatus(db, video.id, "safety", { title: clean(plan.title, 100) });
    const verdict = await safetyCheck(
      script,
      [plan.title, plan.description, plan.narration, ...shots].join("\n")
    );
    if (verdict.flagged) return void (await blocked(db, video.id, verdict.categories));

    // 4. Render the clips.
    await setStatus(db, video.id, "rendering");
    const clipPaths = await makeClips(cfg.video, shots, dir);

    // 5. Voice-over and assembly.
    await setStatus(db, video.id, "voicing");
    const voice = await makeVoice(cfg.voice, plan.narration, lang.voice, lang.code);
    const voicePath = join(dir, "voice.mp3");
    await writeFile(voicePath, voice);

    const listPath = join(dir, "list.txt");
    await writeFile(listPath, clipPaths.map((p) => `file '${p}'`).join("\n"));
    const outPath = join(dir, "final.mp4");
    await run("ffmpeg", [
      "-y", "-f", "concat", "-safe", "0", "-i", listPath, "-i", voicePath,
      "-map", "0:v:0", "-map", "1:a:0",
      "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac",
      "-t", String(video.duration_sec), "-shortest", outPath,
    ]);

    // 6. Publish.
    await setStatus(db, video.id, "uploading");
    const token = await youtubeAccessToken(cfg.youtube, cfg.google);
    const title = clean(plan.title, 100);
    const footer = clean(prefs.footer ?? "", 500);
    const description = `${clean(plan.description ?? "", 4000)}${footer ? `\n\n${footer}` : ""}\n\nThis video was made with AI.`;
    const ytId = await youtubeUpload(token, outPath, {
      title,
      description,
      tags: (plan.tags ?? []).map((t) => clean(String(t), 30)).filter(Boolean).slice(0, 8),
      category: video.category ?? plan.category ?? null,
      privacy: ["private", "unlisted", "public"].includes(prefs.privacy ?? "") ? (prefs.privacy as string) : process.env.YOUTUBE_PRIVACY || "private",
    });
    if (video.thumbnail_url) await youtubeThumbnail(token, ytId, video.thumbnail_url).catch(() => undefined);

    await setStatus(db, video.id, "published", { title, description, youtube_video_id: ytId, error: null });
  } catch (e) {
    const message =
      e instanceof ProviderError ? e.message : e instanceof Error ? `Something went wrong: ${e.message}` : "Something went wrong.";
    console.error(`[video ${video.id}]`, message);
    await db.rpc("fail_video", { p_video: video.id, p_status: "failed", p_error: message.slice(0, 300) });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function blocked(db: Db, id: string, categories: string[]) {
  await db.rpc("fail_video", {
    p_video: id,
    p_status: "blocked",
    p_error: `The safety check stopped this video (${categories.join(", ") || "policy"}). Your credits were returned.`,
  });
}
