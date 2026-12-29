// Videos built from real, legally reusable footage: Stories (an AI story told over satisfying footage), Slime ASMR and Eating ASMR.
// The footage comes only from sources that state a reuse licence (see footage-sources.ts). The licence, author and page of every clip is
// saved with the video and the credit is written into the description when the licence asks for it.
import { existsSync } from "fs";
import { mkdtemp, readFile, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import { execFile } from "child_process";
import { promisify } from "util";
import { ProviderError, chatJson, safetyCheck, youtubeAccessToken, youtubeThumbnail, youtubeThumbnailFile, youtubeUpload } from "./providers";
import { loadConfig } from "./config";
import { FONTS_DIR, STEP_LABEL, blocked, buildAss, clean, makeThumbnail, makeVoice, probeSeconds, pruneRenders, setStatus, type Db, type Video } from "./pipeline";
import { failOrPause } from "./limits";
import { makeMusic } from "./audio";
import { downloadClip, findFootage, hasStockKey, type Clip } from "./footage-sources";
import { languageFor, TONES } from "../src/lib/languages";
import { EATING_QUERIES, EATING_TYPES, SLIME_QUERIES, SLIME_TYPES, STORY_GENRES, chosenOptions, normCat } from "../src/lib/categories";

const run = promisify(execFile);

type Source = { url: string; page: string; source: string; licence: string; author: string; credit: boolean };
type FPlan = { title: string; description: string; narration: string; shots: string[]; tags: string[]; kind: string; sources?: Source[] };

const isPlan = (p: unknown): p is FPlan => {
  const o = p as FPlan | null;
  return Boolean(o && typeof o === "object" && o.kind === "footage" && typeof o.title === "string" && Array.isArray(o.shots) && o.shots.length > 0);
};

const pick = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];

async function probe(file: string): Promise<{ w: number; h: number; audio: boolean }> {
  try {
    const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,width,height", "-of", "json", file]);
    const s = (JSON.parse(String(stdout)).streams ?? []) as { codec_type?: string; width?: number; height?: number }[];
    const v = s.find((x) => x.codec_type === "video");
    return { w: v?.width ?? 0, h: v?.height ?? 0, audio: s.some((x) => x.codec_type === "audio") };
  } catch {
    return { w: 0, h: 0, audio: false };
  }
}

// One piece of footage made the same size, speed and sound format as every other piece, so they join without re-encoding.
async function makeSegment(src: string, out: string, secs: number, keepAudio: boolean): Promise<boolean> {
  const info = await probe(src);
  const useAudio = keepAudio && info.audio;
  const vf = "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=25,format=yuv420p,setsar=1";
  const args = ["-y", "-stream_loop", "-1", "-i", src];
  if (!useAudio) args.push("-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo");
  args.push("-t", secs.toFixed(2), "-vf", vf, "-map", "0:v:0", "-map", useAudio ? "0:a:0" : "1:a:0");
  args.push("-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-c:a", "aac", "-ar", "44100", "-ac", "2", "-b:a", "128k", "-shortest", out);
  await run("ffmpeg", args, { maxBuffer: 1 << 24 });
  return useAudio;
}

export async function processFootage(db: Db, video: Video): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), "autotube-ft-"));
  let step = "writing";
  const log = (s: string) => console.log(`[video ${video.id}] ${s}`);
  try {
    const category = normCat(video.category);
    const cfg = await loadConfig(db, video.user_id, video.channel_id);
    if (!cfg.script || !cfg.youtube || !cfg.google) {
      return void (await db.rpc("fail_video", { p_video: video.id, p_status: "failed", p_error: "A script writer key, your Google app or your YouTube channel is missing. Add it on the API keys tab and try again." }));
    }

    const { data: profileRow } = await db.from("profiles").select("preferences").eq("id", video.user_id).single();
    const prefs = (profileRow?.preferences ?? {}) as { language?: string; tone?: string; privacy?: string; footer?: string; autoThumbnail?: boolean; captions?: boolean };
    const lang = languageFor(prefs.language);
    const tone = TONES.find((t) => t.id === prefs.tone)?.name ?? TONES[0].name;
    const { data: ch } = video.channel_id ? await db.from("channels").select("preferences").eq("id", video.channel_id).single() : { data: null };
    const chPrefs = ch?.preferences ?? {};

    // What this channel allows for the category (Select all / Deselect all on the Studio tab).
    const story = category === "Stories";
    const optionKey = story ? "storyGenres" : category === "Slime ASMR" ? "slime" : "eating";
    // ticks made in the Story tab for this video win over the channel's ticks
    const tabTicks = ((video as unknown as { story?: { categories?: string[] } | null }).story?.categories ?? []).filter((i) => (story ? STORY_GENRES : category === "Slime ASMR" ? SLIME_TYPES : EATING_TYPES).includes(i));
    const allowed = tabTicks.length ? tabTicks : chosenOptions(chPrefs, optionKey);
    if (allowed.length === 0) {
      return void (await db.rpc("fail_video", { p_video: video.id, p_status: "failed", p_error: `Nothing is ticked for ${category} on this channel (Studio tab, What this channel makes). Tick at least one and try again.` }));
    }
    const slimeAllowed = chosenOptions(chPrefs, "slime");
    const queryBook = category === "Eating ASMR" ? EATING_QUERIES : SLIME_QUERIES;
    // Stories are told over slime footage; ASMR videos use the type chosen for this video.
    const footageType = story ? pick(slimeAllowed.length ? slimeAllowed : Object.keys(SLIME_QUERIES)) : pick(allowed);
    const queries = [...(video.prompt && !story ? [video.prompt.slice(0, 60)] : []), ...(queryBook[footageType] ?? ["satisfying slime"]), ...(story ? ["satisfying crafts hands", "kinetic sand"] : [])];

    // 1. Plan: the writer gives the title, description and, for stories, the story itself.
    let plan: FPlan;
    if (isPlan(video.plan)) {
      log("resuming with the saved plan");
      plan = video.plan;
    } else {
      await setStatus(db, video.id, "writing");
      if (video.prompt) {
        const first = await safetyCheck(cfg.script, video.prompt);
        if (first.flagged) return void (await blocked(db, video.id, first.categories));
      }
      const { data: past } = video.channel_id ? await db.from("videos").select("title").eq("channel_id", video.channel_id).eq("category", category).order("created_at", { ascending: false }).limit(40) : { data: [] };
      const avoid = (past ?? []).map((r) => r.title as string).filter(Boolean).join(" | ");
      const words = Math.round(video.duration_sec * 2.2);
      const genre = story ? pick(allowed) : "";
      const system = story
        ? "You write original, gripping short stories that are narrated aloud over satisfying footage in a YouTube Short. Reply with JSON only: " +
          `{"title": string (max 80 chars, intriguing, no lies), "description": string (2 sentences), "narration": string (about ${words} words, spoken aloud, no stage directions, the FIRST sentence is a hook that makes people stay, a clear build, a strong ending), "tags": string[] (5-8)}. ` +
          "Non-graphic, family-friendly, no real people, no hate, no sexual content, no gore. " +
          `Write title, description, narration and tags in ${lang.name.split(" (")[0]}. Tone: ${tone}.`
        : "You write the title, description and tags of a satisfying ASMR YouTube Short made from video clips. Reply with JSON only: " +
          '{"title": string (max 70 chars, calm and curious, no lies), "description": string (2 sentences), "tags": string[] (6-8)}. ' +
          `Write in ${lang.name.split(" (")[0]}. Family-friendly.`;
      const user = story
        ? [`Genre: ${genre}.`, video.prompt ? `Idea from the creator: ${video.prompt}` : "Choose a fresh idea yourself.", avoid ? `Do not repeat these earlier stories: ${avoid}` : ""].filter(Boolean).join("\n")
        : [`Type of footage: ${footageType}.`, avoid ? `Earlier titles, do not repeat: ${avoid}` : ""].filter(Boolean).join("\n");
      const r = await chatJson<{ title?: string; description?: string; narration?: string; tags?: string[] }>(cfg.script, system, user);
      if (!r.title || (story && !r.narration)) throw new ProviderError("The writer did not return a usable script.");

      step = "safety";
      await setStatus(db, video.id, "safety", { title: clean(r.title, 100) });
      const verdict = await safetyCheck(cfg.script, [r.title, r.description ?? "", r.narration ?? ""].join("\n"));
      if (verdict.flagged) return void (await blocked(db, video.id, verdict.categories));
      plan = { title: r.title, description: r.description ?? "", narration: story ? String(r.narration) : "", shots: queries, tags: r.tags ?? [], kind: "footage" };
      await db.from("videos").update({ plan }).eq("id", video.id);
    }

    // 2. Footage: only clips with a reuse licence, and never one this channel already used.
    step = "rendering";
    await setStatus(db, video.id, "rendering");
    const outPath = join(dir, "final.mp4");
    if (video.render_path) {
      const { data: file } = await db.storage.from("renders").download(video.render_path);
      if (file) {
        log("resuming with the saved render");
        await writeFile(outPath, Buffer.from(await file.arrayBuffer()));
      }
    }

    if (!existsSync(outPath)) {
      const used = new Set<string>();
      if (video.channel_id) {
        const { data: old } = await db.from("videos").select("plan").eq("channel_id", video.channel_id).eq("category", category).order("created_at", { ascending: false }).limit(60);
        for (const r of old ?? []) for (const s of (r.plan as { sources?: Source[] } | null)?.sources ?? []) used.add(s.url);
      }
      const clips = await findFootage(cfg, plan.shots, used, log);
      if (!clips.length) {
        throw new ProviderError(
          `No footage with a reuse licence was found for "${plan.shots[0]}". ` +
            (hasStockKey(cfg) ? "Try again later, or tick other types for this category." : "Choose Pexels or Pixabay (both free) as your Video clips provider on the API keys tab: they have thousands of free clips.")
        );
      }

      // Stories need the voice first, because the video is as long as the story.
      let voicePath: string | null = null;
      let total = Math.min(video.duration_sec, 59);
      if (story) {
        step = "voicing";
        await setStatus(db, video.id, "voicing");
        const voice = await makeVoice(cfg.voice, plan.narration, lang.voice, lang.code);
        voicePath = join(dir, "voice.mp3");
        await writeFile(voicePath, voice);
        const sec = await probeSeconds(voicePath);
        if (sec > 0) {
          if (sec > 58.5) {
            const sped = join(dir, "voice-fast.mp3");
            await run("ffmpeg", ["-y", "-i", voicePath, "-filter:a", `atempo=${Math.min(1.3, sec / 58).toFixed(3)}`, sped]);
            voicePath = sped;
            total = Math.min(59, (await probeSeconds(sped)) + 0.8);
          } else total = Math.max(12, sec + 0.8);
        }
        step = "rendering";
        await setStatus(db, video.id, "rendering");
      }

      // Cut the clips into pieces of 5 to 9 seconds until the video is long enough.
      const segs: string[] = [];
      const sources: Source[] = [];
      let have = 0;
      let anyAudio = false;
      let n = 0;
      const perClip = Math.max(5, Math.min(9, total / 3));
      for (const c of clips) {
        if (have >= total - 0.05) break;
        const raw = join(dir, `raw${n}.mp4`);
        try {
          await downloadClip(c, raw);
          const len = (await probeSeconds(raw)) || c.seconds || perClip;
          const take = Math.min(have + Math.min(len, perClip) > total ? total - have : Math.min(len, perClip), total - have);
          if (take < 1) continue;
          const seg = join(dir, `seg${n}.mp4`);
          anyAudio = (await makeSegment(raw, seg, take, !story)) || anyAudio;
          segs.push(seg);
          have += take;
          sources.push({ url: c.url, page: c.page, source: c.source, licence: c.licence, author: c.author, credit: c.credit });
          n++;
        } catch (e) {
          log(`a clip was skipped (${String((e as Error)?.message ?? e).slice(0, 100)})`);
        }
      }
      if (have < Math.min(total, 10)) throw new ProviderError(`Only ${Math.round(have)} seconds of usable footage were found. Try again later.`);

      // If the footage is shorter than the story, the last pieces play again.
      let i = 0;
      while (have < total - 0.05 && segs.length) {
        segs.push(segs[i % n]);
        have += 7;
        i++;
      }
      const list = join(dir, "list.txt");
      await writeFile(list, segs.map((p) => `file '${p}'`).join("\n"));
      const base = join(dir, "base.mp4");
      await run("ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", list, "-t", total.toFixed(2), "-c", "copy", base], { maxBuffer: 1 << 24 });

      // 3. Sound and captions.
      if (story && voicePath) {
        const music = await makeMusic(["Quiet Mystery", "Soft Lo-Fi", "Dreamy Clouds"][Math.floor(Math.random() * 3)], dir, Math.ceil(total) + 2);
        const captionsOn = prefs.captions !== false;
        const ass = join(dir, "captions.ass");
        if (captionsOn) await writeFile(ass, buildAss(plan.narration, total - 0.8));
        const fonts = existsSync(FONTS_DIR) ? `:fontsdir=${FONTS_DIR}` : "";
        const vchain = captionsOn ? `[0:v]subtitles=${ass}${fonts}[v];` : "[0:v]null[v];";
        await run(
          "ffmpeg",
          ["-y", "-i", base, "-i", voicePath, "-i", music, "-filter_complex", `${vchain}[2:a]volume=0.14[m];[1:a]apad[vo];[vo][m]amix=inputs=2:duration=first:dropout_transition=0[a]`, "-map", "[v]", "-map", "[a]", "-t", total.toFixed(2), "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", outPath],
          { maxBuffer: 1 << 24 }
        );
      } else if (!anyAudio) {
        // The footage has no sound of its own, so a quiet calm track keeps it from being silent.
        const music = await makeMusic("Calm Morning", dir, Math.ceil(total) + 2);
        await run("ffmpeg", ["-y", "-i", base, "-i", music, "-filter_complex", "[1:a]volume=0.3[a]", "-map", "0:v", "-map", "[a]", "-t", total.toFixed(2), "-c:v", "copy", "-c:a", "aac", "-b:a", "128k", outPath], { maxBuffer: 1 << 24 });
      } else {
        await run("ffmpeg", ["-y", "-i", base, "-c", "copy", outPath], { maxBuffer: 1 << 24 });
      }

      plan = { ...plan, sources };
      await db.from("videos").update({ plan }).eq("id", video.id);
      try {
        const path = `${video.user_id}/${video.id}.mp4`;
        const { error } = await db.storage.from("renders").upload(path, await readFile(outPath), { contentType: "video/mp4", upsert: true });
        if (!error) await db.from("videos").update({ render_path: path }).eq("id", video.id);
      } catch {
        /* keeping the render is a convenience only */
      }
    }

    // 4. Publish, with the footage credits in the description.
    step = "uploading";
    await setStatus(db, video.id, "uploading");
    const token = await youtubeAccessToken(cfg.youtube, cfg.google);
    const title = clean(plan.title, 100);
    const credits = (plan.sources ?? [])
      .map((s) => (s.credit ? `Footage: ${s.author || "unknown author"} (${s.licence}) ${s.page}` : s.source === "pexels" ? "Footage: Pexels" : s.source === "pixabay" ? "Footage: Pixabay" : `Footage: ${s.licence} ${s.page}`))
      .filter((v, i, a) => a.indexOf(v) === i)
      .slice(0, 8)
      .join("\n");
    const footer = clean(prefs.footer ?? "", 500);
    const description = `${clean(plan.description ?? "", 3000)}${footer ? `\n\n${footer}` : ""}${credits ? `\n\n${credits}` : ""}\n\nThis video was made with AI.`;
    const ytId = await youtubeUpload(token, outPath, {
      title,
      description,
      tags: (plan.tags ?? []).map((t) => clean(String(t), 30)).filter(Boolean).slice(0, 8),
      category,
      privacy: ["private", "unlisted", "public"].includes(prefs.privacy ?? "") ? (prefs.privacy as string) : process.env.YOUTUBE_PRIVACY || "private",
    });
    if (video.thumbnail_url) await youtubeThumbnail(token, ytId, video.thumbnail_url).catch(() => undefined);
    else if (prefs.autoThumbnail !== false) {
      const thumb = await makeThumbnail(outPath, title, dir);
      if (thumb) await youtubeThumbnailFile(token, ytId, thumb).catch(() => undefined);
    }
    await setStatus(db, video.id, "published", { title, description, youtube_video_id: ytId, error: null });
    await pruneRenders(db, video.user_id);
  } catch (e) {
    const base = e instanceof ProviderError ? e.message : e instanceof Error ? `Something went wrong: ${e.message}` : "Something went wrong.";
    const message = `Stopped while ${STEP_LABEL[step] ?? step}. ${base}`;
    console.error(`[video ${video.id}]`, message);
    await failOrPause(db, video, e, message);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
