import { failOrPause } from "./limits";
import { execFile } from "child_process";
import { existsSync } from "fs";
import { mkdtemp, readFile, rm, writeFile } from "fs/promises";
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
  apiImage,
  freeImage,
  hordeImage,
  pexelsClipUrl,
  unsplashPhotoUrl,
  webPhotoUrl,
  pixabayClipUrl,
  replicateVideo,
  safetyCheck,
  speechVoice,
  youtubeAccessToken,
  youtubeThumbnail,
  youtubeThumbnailFile,
  youtubeUpload,
} from "./providers";
import { loadConfig, type VideoCfg, type VoiceCfg } from "./config";
import { TONES, languageFor } from "../src/lib/languages";
import { chosenOptions, normCat } from "../src/lib/categories";
import { groundTopic } from "./facts";

const run = promisify(execFile);
const CLIP_SECONDS = 6;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Db = SupabaseClient<any, "public", any>;

export type Video = {
  id: string;
  user_id: string;
  channel_id?: string | null;
  prompt: string | null;
  category: string | null;
  duration_sec: number;
  is_series: boolean;
  series_id: string | null;
  thumbnail_url: string | null;
  plan?: unknown;
  render_path?: string | null;
};

type Plan = {
  title: string;
  description: string;
  narration: string;
  shots: string[];
  tags: string[];
  category?: string;
};

export async function setStatus(db: Db, id: string, status: string, extra: Record<string, unknown> = {}) {
  await db.from("videos").update({ status, updated_at: new Date().toISOString(), ...extra }).eq("id", id);
}

export async function download(url: string, to: string) {
  const res = await fetch(url);
  if (!res.ok) throw new ProviderError("A rendered clip could not be downloaded.");
  await writeFile(to, Buffer.from(await res.arrayBuffer()));
}

// Runs a limited number of async jobs at once so providers are not flooded.
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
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

export const clean = (s: string, max: number) => s.replace(/[<>]/g, "").trim().slice(0, max);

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

const BACKGROUNDS = [
  ["0x1d2671", "0xc33764"],
  ["0x0f2027", "0x2c5364"],
  ["0x41295a", "0x2f0743"],
  ["0x134e5e", "0x71b280"],
  ["0x642b73", "0xc6426e"],
  ["0x232526", "0x414345"],
];
export const FONT = ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf"].find((f) => existsSync(f));

// Splits the narration into one short caption per scene.
function splitCaptions(text: string, n: number): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const per = Math.max(1, Math.ceil(words.length / n));
  return Array.from({ length: n }, (_, i) => words.slice(i * per, (i + 1) * per).join(" "));
}

function wrapCaption(text: string, max = 18): string {
  const lines: string[] = [];
  let line = "";
  for (const w of text.split(" ")) {
    if ((line + " " + w).trim().length > max && line) {
      lines.push(line);
      line = w;
    } else line = (line + " " + w).trim();
  }
  if (line) lines.push(line);
  return lines.slice(0, 9).join("\n");
}

// An animated colour background with the caption fading in. Needs no outside service, so it cannot fail.
async function motionClip(caption: string, index: number, dir: string): Promise<string> {
  const [c0, c1] = BACKGROUNDS[index % BACKGROUNDS.length];
  const textFile = join(dir, `cap${index}.txt`);
  await writeFile(textFile, wrapCaption(caption || " "));
  const out = join(dir, `clip${index}.mp4`);
  const draw =
    `drawtext=textfile=${textFile}${FONT ? `:fontfile=${FONT}` : ""}:fontcolor=white:fontsize=78:line_spacing=22:` +
    `x=(w-text_w)/2:y=(h-text_h)/2:alpha='min(1,t/0.7)':box=1:boxcolor=black@0.30:boxborderw=44`;
  await run("ffmpeg", [
    "-y", "-f", "lavfi", "-i", `gradients=s=1080x1920:r=25:d=${CLIP_SECONDS}:c0=${c0}:c1=${c1}:nb_colors=2:speed=0.03`,
    "-vf", `${draw},format=yuv420p`, "-t", String(CLIP_SECONDS), "-an", "-c:v", "libx264", out,
  ]);
  return out;
}

async function makeClips(video: VideoCfg, shots: string[], captions: string[], dir: string): Promise<string[]> {
  if (video.kind === "fal" || video.kind === "replicate") {
    const render = (prompt: string) => (video.kind === "fal" ? falVideo(video.key, prompt) : replicateVideo(video.key, prompt));
    const urls = await mapLimit(shots, 3, (shot) => render(shot));
    return mapLimit(urls, 4, async (url, i) => {
      const p = join(dir, `clip${i}.mp4`);
      await download(url, p);
      return p;
    });
  }

  // Free visuals: a scene that cannot be made falls back to text graphics, so the video still gets finished.
  const scene = async (shot: string, i: number): Promise<string> => {
    const out = join(dir, `clip${i}.mp4`);
    try {
      if (video.kind === "motion") return await motionClip(captions[i], i, dir);
      if (video.kind === "pexels" || video.kind === "pixabay") {
        const raw = join(dir, `raw${i}.mp4`);
        await download(await (video.kind === "pexels" ? pexelsClipUrl(video.key, shot) : pixabayClipUrl(video.key, shot)), raw);
        await normalizeVideo(raw, out);
        return out;
      }
      const img = join(dir, `img${i}.jpg`);
      if (video.kind === "unsplash" || video.kind === "webphotos") {
        const u = video.kind === "unsplash" ? await unsplashPhotoUrl(video.key, shot, false) : await webPhotoUrl(shot, false);
        await download(u, img);
        await imageToClip(img, out);
        return out;
      }
      const bytes =
        video.kind === "horde"
          ? await hordeImage(shot)
          : video.kind === "imageapi"
          ? await apiImage(video, shot)
          : await freeImage(shot);
      await writeFile(img, bytes);
      await imageToClip(img, out);
      return out;
    } catch (e) {
      console.log(`Scene ${i + 1}: ${e instanceof Error ? e.message : "failed"} Using text graphics instead.`);
      return motionClip(captions[i], i, dir);
    }
  };
  return mapLimit(shots, video.kind === "horde" ? 3 : 2, scene);
}

export function makeVoice(voice: VoiceCfg, text: string, langVoice: string, langCode: string): Promise<Buffer> {
  if (voice.kind === "elevenlabs") return elevenVoice(voice.key, text);
  if (voice.kind === "openai-tts") return speechVoice(voice, text);
  // An English voice cannot read another language, so the language's own voice is used instead.
  const name = langCode !== "en" && voice.voice.startsWith("en-") ? langVoice : voice.voice;
  return edgeVoice(text, name);
}

export const FONTS_DIR = "/usr/share/fonts/truetype/dejavu";

export async function probeSeconds(file: string): Promise<number> {
  try {
    const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]);
    const n = Number(String(stdout).trim());
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

const assTime = (t: number) => {
  const cs = Math.max(0, Math.round(t * 100));
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const sec = Math.floor((cs % 6000) / 100);
  return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}.${String(cs % 100).padStart(2, "0")}`;
};

// Subtitles timed to the voice. Words are grouped into short lines and shown for a time that follows their length.
export function buildAss(narration: string, totalSec: number): string {
  const words = narration.replace(/[{}]/g, "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const groups: string[] = [];
  let cur: string[] = [];
  for (const w of words) {
    cur.push(w);
    if (cur.length >= 4 || cur.join(" ").length >= 22 || /[.!?؟]$/.test(w)) {
      groups.push(cur.join(" "));
      cur = [];
    }
  }
  if (cur.length) groups.push(cur.join(" "));

  const weight = groups.map((g) => g.length + 4);
  const sum = weight.reduce((a, b) => a + b, 0) || 1;
  let t = 0;
  const lines = groups.map((g, i) => {
    const start = t;
    t += (weight[i] / sum) * totalSec;
    return `Dialogue: 0,${assTime(start)},${assTime(t)},Cap,,0,0,0,,${g.toUpperCase()}`;
  });

  return [
    "[Script Info]",
    "ScriptType: v4.00+",
    "PlayResX: 1080",
    "PlayResY: 1920",
    "WrapStyle: 2",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    "Style: Cap,DejaVu Sans,76,&H0000D4FF,&H000000FF,&H00000000,&H64000000,1,0,0,0,100,100,0,0,1,8,2,2,70,70,420,1",
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ...lines,
    "",
  ].join("\n");
}

function thumbTitle(title: string): string {
  const words = title.replace(/[<>"']/g, "").toUpperCase().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    if ((line + " " + w).trim().length > 12 && line) {
      lines.push(line);
      line = w;
    } else line = (line + " " + w).trim();
    if (lines.length === 4) break;
  }
  if (line && lines.length < 4) lines.push(line);
  return lines.join("\n");
}

// A 1280x720 thumbnail: blurred frame as background, the video frame on the right, a big yellow title on the left.
export async function makeThumbnail(videoPath: string, title: string, dir: string): Promise<string | null> {
  try {
    const frame = join(dir, "frame.jpg");
    await run("ffmpeg", ["-y", "-ss", "1", "-i", videoPath, "-frames:v", "1", "-q:v", "2", frame]);
    const textFile = join(dir, "thumb.txt");
    await writeFile(textFile, thumbTitle(title));
    const out = join(dir, "thumb.jpg");
    const font = FONT ? `:fontfile=${FONT}` : "";
    await run("ffmpeg", [
      "-y", "-i", frame,
      "-filter_complex",
      "[0:v]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,boxblur=22:3,eq=brightness=-0.18:saturation=1.3[bg];" +
        "[0:v]scale=-2:640[fg];" +
        "[bg][fg]overlay=W-w-70:40[a];" +
        "[a]drawbox=x=0:y=0:w=26:h=720:color=0xFF3B30@1:t=fill," +
        `drawtext=textfile=${textFile}${font}:fontsize=90:fontcolor=0xFFD400:borderw=9:bordercolor=black:line_spacing=16:x=70:y=(h-text_h)/2,format=yuv420p[v]`,
      "-map", "[v]", "-frames:v", "1", "-q:v", "4", out,
    ]);
    return out;
  } catch (e) {
    console.log(`Thumbnail skipped: ${e instanceof Error ? e.message.slice(0, 120) : "error"}`);
    return null;
  }
}

type Saved = Plan & { shots: string[] };
const isSavedPlan = (p: unknown): p is Saved => {
  const o = p as Saved | null;
  return Boolean(o && typeof o === "object" && typeof o.title === "string" && typeof o.narration === "string" && Array.isArray(o.shots) && o.shots.length > 0);
};

export const STEP_LABEL: Record<string, string> = {
  writing: "writing the script",
  safety: "the safety check",
  rendering: "making the visuals",
  voicing: "adding the voice",
  checking: "the quality check",
  uploading: "uploading to YouTube",
};

export async function processVideo(db: Db, video: Video): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), "autotube-"));
  let step = "writing";

  try {
    const cfg = await loadConfig(db, video.user_id, video.channel_id);
    const saved = isSavedPlan(video.plan) ? video.plan : null;
    const script = cfg.script;
    // A video that already has its script saved does not need the script writer again.
    if ((!script && !saved) || !cfg.youtube || !cfg.google) {
      return void (await db.rpc("fail_video", {
        p_video: video.id,
        p_status: "failed",
        p_error: "A script writer key, your Google app or your YouTube channel is missing. Add it on the API keys tab and try again.",
      }));
    }

    const { data: profileRow } = await db.from("profiles").select("preferences").eq("id", video.user_id).single();
    const prefs = (profileRow?.preferences ?? {}) as {
      language?: string;
      tone?: string;
      privacy?: string;
      footer?: string;
      captions?: boolean;
      autoThumbnail?: boolean;
    };
    const lang = languageFor(prefs.language);
    const tone = TONES.find((t) => t.id === prefs.tone)?.name ?? TONES[0].name;

    let plan: Plan;
    let shots: string[];

    if (saved) {
      // Retry: the script was already written and checked, so the work continues from the visuals.
      console.log(`[video ${video.id}] resuming with the saved script`);
      plan = saved;
      shots = saved.shots;
    } else {
      // 1. Check the user's own idea before spending anything on it.
      await setStatus(db, video.id, "writing");
      if (video.prompt) {
        const first = await safetyCheck(script!, video.prompt);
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

      // Facts: only the fact types this channel has ticked, about a REAL subject taken from Wikipedia (the writer may only use what it says).
      let factTypes: string[] = [];
      let grounded: { prompt: string; source: string } | null = null;
      if (normCat(video.category) === "Facts") {
        const { data: ch } = video.channel_id ? await db.from("channels").select("preferences").eq("id", video.channel_id).single() : { data: null };
        factTypes = chosenOptions(ch?.preferences ?? {}, "facts");
        if (factTypes.length === 0) {
          return void (await db.rpc("fail_video", { p_video: video.id, p_status: "failed", p_error: "No fact type is ticked for this channel (Studio tab, What this channel makes). Tick at least one and try again." }));
        }
        if (process.env.REAL_FACTS !== "off") {
          const { data: past } = video.channel_id ? await db.from("videos").select("title").eq("channel_id", video.channel_id).eq("category", "Facts").order("created_at", { ascending: false }).limit(60) : { data: [] };
          grounded = await groundTopic(script!, { prompt: video.prompt, trends: [], categories: factTypes, history: (past ?? []).map((r) => String(r.title ?? "")).filter(Boolean) });
          if (grounded) console.log(`[video ${video.id}] real subject: ${grounded.source}`);
        }
      }

      const shotCount = Math.max(2, Math.ceil(video.duration_sec / CLIP_SECONDS));
      const words = Math.round(video.duration_sec * 2.3);

      plan = await chatJson<Plan>(
        script!,
        "You write short, original, family-friendly YouTube videos. Reply with JSON only: " +
          '{"title": string (max 80 chars, no clickbait lies), "description": string (2-3 sentences), ' +
          `"narration": string (about ${words} words, spoken aloud, no stage directions), ` +
          `"shots": string[] (exactly ${shotCount} visual descriptions, each one self-contained, no text on screen, no real people, no logos), ` +
          '"tags": string[] (5-8 tags), "category": string}. ' +
          "Never include hateful, sexual, violent or misleading content. " +
          `Write the title, description, narration and tags in ${lang.name.split(" (")[0]}. Write the shot descriptions in English. Tone: ${tone}.`,
        [
          grounded ? grounded.prompt : video.prompt ? `Idea from the creator: ${video.prompt}` : "Choose a fresh idea yourself.",
          video.category ? `Category: ${normCat(video.category)}` : "Choose a fitting category.",
          factTypes.length ? `Fact types allowed (the video must fit one of them, and nothing else): ${factTypes.join(", ")}.` : "",
          `Length: ${video.duration_sec} seconds.`,
          video.is_series
            ? `This is episode ${previous.length + 1} of a series. Earlier episodes: ${previous.join("; ") || "none yet"}. Do not repeat them.`
            : "This is a standalone video.",
        ]
          .filter(Boolean)
          .join("\n")
      );

      shots = (plan.shots ?? []).slice(0, shotCount).map((s) => clean(String(s), 400));
      if (!plan.title || !plan.narration || shots.length === 0) {
        throw new ProviderError("The writer did not return a usable script.");
      }

      // 3. Safety check on everything that will be published.
      step = "safety";
      await setStatus(db, video.id, "safety", { title: clean(plan.title, 100) });
      const verdict = await safetyCheck(script!, [plan.title, plan.description, plan.narration, ...shots].join("\n"));
      if (verdict.flagged) return void (await blocked(db, video.id, verdict.categories));

      // The checked script is saved, so a retry never has to write it again.
      plan = { ...plan, shots };
      await db.from("videos").update({ plan }).eq("id", video.id);
    }

    // 4-5. Visuals, voice and assembly, unless a finished render was saved by an earlier attempt.
    const outPath = join(dir, "final.mp4");
    if (video.render_path) {
      const { data: file } = await db.storage.from("renders").download(video.render_path);
      if (file) {
        console.log(`[video ${video.id}] resuming with the saved render`);
        await writeFile(outPath, Buffer.from(await file.arrayBuffer()));
      }
    }

    if (!existsSync(outPath)) {
      step = "rendering";
      await setStatus(db, video.id, "rendering");
      const clipPaths = await makeClips(cfg.video, shots, splitCaptions(plan.narration, shots.length), dir);

      step = "voicing";
      await setStatus(db, video.id, "voicing");
      const voice = await makeVoice(cfg.voice, plan.narration, lang.voice, lang.code);
      const voicePath = join(dir, "voice.mp3");
      await writeFile(voicePath, voice);

      // Captions follow the voice. The text graphics option already shows the words, so it skips them.
      const voiceSec = await probeSeconds(voicePath);
      const totalSec = Math.min(voiceSec || video.duration_sec, video.duration_sec);
      const captionsOn = prefs.captions !== false && cfg.video.kind !== "motion";
      const assPath = join(dir, "captions.ass");
      if (captionsOn) await writeFile(assPath, buildAss(plan.narration, totalSec));

      const listPath = join(dir, "list.txt");
      await writeFile(listPath, clipPaths.map((p) => `file '${p}'`).join("\n"));
      const args = ["-y", "-f", "concat", "-safe", "0", "-i", listPath, "-i", voicePath, "-map", "0:v:0", "-map", "1:a:0"];
      if (captionsOn) args.push("-vf", `subtitles=${assPath}${existsSync(FONTS_DIR) ? `:fontsdir=${FONTS_DIR}` : ""}`);
      args.push("-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-t", String(video.duration_sec), "-shortest", outPath);
      await run("ffmpeg", args);

      // Keep the finished render, so if the upload fails the retry starts from the upload.
      try {
        const path = `${video.user_id}/${video.id}.mp4`;
        const { error } = await db.storage.from("renders").upload(path, await readFile(outPath), { contentType: "video/mp4", upsert: true });
        if (error) console.log(`Could not keep the finished video for the library: ${error.message.slice(0, 120)}`);
        else await db.from("videos").update({ render_path: path }).eq("id", video.id);
      } catch {
        /* saving the render is a convenience only */
      }
    }

    // 6. Publish.
    step = "uploading";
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

    // The creator's own thumbnail wins. Otherwise one is made from the video unless that is switched off.
    if (video.thumbnail_url) {
      await youtubeThumbnail(token, ytId, video.thumbnail_url).catch(() => undefined);
    } else if (prefs.autoThumbnail !== false) {
      const thumb = await makeThumbnail(outPath, title, dir);
      if (thumb) await youtubeThumbnailFile(token, ytId, thumb).catch(() => undefined);
    }

    // the finished video stays in the person's storage, so the library can play it without YouTube
    await setStatus(db, video.id, "published", { title, description, youtube_video_id: ytId, error: null });
    await pruneRenders(db, video.user_id);
  } catch (e) {
    const base =
      e instanceof ProviderError ? e.message : e instanceof Error ? `Something went wrong: ${e.message}` : "Something went wrong.";
    const message = `Stopped while ${STEP_LABEL[step] ?? step}. ${base}`;
    console.error(`[video ${video.id}]`, message);
    await failOrPause(db, video, e, message);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function blocked(db: Db, id: string, categories: string[]) {
  await db.rpc("fail_video", {
    p_video: id,
    p_status: "blocked",
    p_error: `The safety check stopped this video (${categories.join(", ") || "policy"}). Your credits were returned.`,
  });
}


// Free storage is small: only the newest videos stay playable in the library, older files are removed.
export async function pruneRenders(db: Db, userId: string, keep = 12): Promise<void> {
  try {
    const { data } = await db.from("videos").select("id,render_path").eq("user_id", userId).eq("status", "published").not("render_path", "is", null).order("created_at", { ascending: false });
    const old = (data ?? []).slice(keep) as { id: string; render_path: string }[];
    if (!old.length) return;
    await db.storage.from("renders").remove(old.map((v) => v.render_path)).catch(() => undefined);
    await db.from("videos").update({ render_path: null }).in("id", old.map((v) => v.id));
  } catch {
    /* tidying up is a convenience only */
  }
}
