// Entertainment videos and Story tab videos made with "AI animation" or "Roblox animation".
// The writer (a free AI) writes a short storyboard, a voice reads it, and a headless Chrome draws every frame of the stage described in worker/anim
// (flat 2D or blocky 3D), with music and sound effects made by code. No pictures are downloaded or painted, so it costs nothing and cannot run out.
import { existsSync } from "fs";
import { mkdtemp, readFile, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import { execFile } from "child_process";
import { promisify } from "util";
import { ProviderError, chatJson, safetyCheck, youtubeAccessToken, youtubeThumbnail, youtubeThumbnailFile, youtubeUpload } from "./providers";
import { loadConfig } from "./config";
import { STEP_LABEL, blocked, clean, makeThumbnail, makeVoice, probeSeconds, pruneRenders, setStatus, type Db, type Video } from "./pipeline";
import { failOrPause } from "./limits";
import { MOOD_IDS, STORYBOARD_GUIDE, buildTown, normalizeFunny, qualityReport, type Board, type Puppet } from "./animplan";
import { buildPartsRig, readRgba } from "./rig";
import { PART_KEYS, type PartKey } from "./parts-layout";
import { makeSoundtrack, writeWav, type Mood } from "./animsound";
import { castVoices } from "./animvoices";
import { lipFor } from "./animlip";
import { layoutCheck, renderAnimation } from "./animrender";
import { languageFor, TONES } from "../src/lib/languages";
import { chosenOptions, normCat } from "../src/lib/categories";
import { ENTERTAINMENT, TOWN_TYPE, entertainmentFor, entertainmentFromChip, type EntertainmentType } from "../src/lib/animation";
import { ytCategoryFor, type StoryOptions } from "../src/lib/story";

const run = promisify(execFile);
// shapes an idea can take, so the ideas do not all end up alike
const IDEA_SHAPES = [
  "a myth gets busted by showing what really happens", "a tiny journey inside a machine, following one thing from start to end", "two friends argue and the truth turns out to be surprising",
  "a countdown with a funny twist at the end", "a race between two things, with a fair winner", "an experiment that goes wrong in a funny way and teaches something",
  "someone gets lost and discovers how a place or system really works", "a strange question a kid asks, answered step by step", "a before-and-after comparison",
  "a detective follows clues to find the real answer", "a character wants something simple and everything in the way is explained one by one", "a surprising fact revealed at the very end",
];
type Plan = { kind: "animation"; style: "ai" | "roblox"; title: string; description: string; tags: string[]; board: Board; trend?: string };
const isPlan = (p: unknown): p is Plan => Boolean(p && typeof p === "object" && (p as Plan).kind === "animation" && (p as Plan).board && Array.isArray((p as Plan).board.beats));
const pick = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];
const MENU = "dance, jump, run, laugh, clap, cheer, wave or climb";

type Job = Video & { mode?: string; story?: StoryOptions | null };

/** Which look and which kind of video this job asks for. */
export function decide(video: Job, chPrefs: unknown): { style: "ai" | "roblox"; type: EntertainmentType | null; label: string } {
  const so = video.story ?? null;
  if (so && (so.animation === "ai" || so.animation === "roblox")) {
    const chips = (so.categories ?? []).map(entertainmentFromChip).filter((x): x is EntertainmentType => Boolean(x));
    const t = chips.length ? pick(chips) : null;
    if (t && t.kind === "town" && so.animation !== "roblox") throw new ProviderError(`"${t.label}" is only available with Roblox animation.`);
    return { style: so.animation, type: t, label: t?.label ?? "" };
  }
  if (normCat(video.category) === "In this town") return { style: "roblox", type: TOWN_TYPE, label: TOWN_TYPE.label };
  const allowed = chosenOptions(chPrefs, "entertainment");
  if (!allowed.length) throw new ProviderError("Nothing is ticked for Entertainment on this channel (Studio tab, What this channel makes). Tick at least one and try again.");
  const t = entertainmentFor(pick(allowed)) ?? ENTERTAINMENT[0];
  return { style: t.style === "either" ? "roblox" : t.style, type: t, label: t.label };
}


/** Your character in separate pieces (head, chest, arms, hands, legs) becomes a puppet the animation can move. Null when the pieces are not there. */
/** Higher or lower voice for another character: change the speed of the samples, then put the speed back with atempo. */
async function pitchShift(file: string, factor: number): Promise<string> {
  const { stdout } = await run("ffprobe", ["-v", "error", "-select_streams", "a:0", "-show_entries", "stream=sample_rate", "-of", "csv=p=0", file]);
  const sr = parseInt(String(stdout).trim(), 10) || 24000;
  const out = file.replace(/\.mp3$/, "-p.mp3");
  await run("ffmpeg", ["-y", "-loglevel", "error", "-i", file, "-filter:a", `asetrate=${Math.round(sr * factor)},aresample=${sr},atempo=${(1 / factor).toFixed(4)}`, out]);
  return out;
}

export async function buildPuppet(db: Db, video: Video, dir: string): Promise<Puppet | null> {
  let q = db.from("emotes").select("name,path").eq("user_id", video.user_id);
  if (video.channel_id) q = q.eq("channel_id", video.channel_id);
  const { data: rows } = await q.order("created_at");
  const list = (rows ?? []) as { name: string; path: string }[];
  const partRows = list.filter((e) => e.name.startsWith("__part_") && (PART_KEYS as readonly string[]).includes(e.name.slice(7)));
  if (!partRows.some((e) => e.name === "__part_head") || !partRows.some((e) => e.name === "__part_body")) return null;
  const grab = async (path: string, file: string) => {
    const { data } = await db.storage.from("characters").download(path);
    if (!data) throw new Error("download failed");
    await writeFile(file, Buffer.from(await data.arrayBuffer()));
    return file;
  };
  const files: Partial<Record<PartKey, string>> = {};
  for (const r of partRows) files[r.name.slice(7) as PartKey] = await grab(r.path, join(dir, `part-${r.name.slice(7)}.png`));
  const modelRow = list.find((e) => e.name === "__model");
  let model: string | null = null;
  if (modelRow) { try { model = await grab(modelRow.path, join(dir, "model.png")); } catch { model = null; } }
  const rig = await buildPartsRig(files, model, dir, "pp");
  const k = Math.min(1, 620 / rig.h);
  const enc = async (file: string) => {
    const out = file.replace(/\.png$/, "") + "-s.png";
    await run("ffmpeg", ["-y", "-loglevel", "error", "-i", file, "-vf", `scale=round(iw*${k}):round(ih*${k}):flags=lanczos`, "-frames:v", "1", out]);
    return `data:image/png;base64,${(await readFile(out)).toString("base64")}`;
  };
  // the box around the drawn character (the canvas can have empty margins)
  const pv = await readRgba(rig.preview ?? rig.body);
  let x0 = pv.w, y0 = pv.h, x1 = 0, y1 = 0;
  for (let y = 0; y < pv.h; y++) for (let x = 0; x < pv.w; x++) if (pv.px[(y * pv.w + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0 || y1 <= y0) { x0 = 0; y0 = 0; x1 = pv.w - 1; y1 = pv.h - 1; }
  const limbs: Puppet["limbs"] = [];
  for (const l of rig.limbs ?? []) limbs.push({ src: await enc(l.file), x: l.x * k, y: l.y * k, r: l.r * k, baseAngle: l.baseAngle, side: l.side });
  return {
    w: rig.w * k, h: rig.h * k, box: { x: x0 * k, y: y0 * k, w: (x1 - x0 + 1) * k, h: (y1 - y0 + 1) * k },
    body: await enc(rig.body), head: await enc(rig.head), neck: { x: rig.neck.x * k, y: rig.neck.y * k, r: rig.neck.r * k }, limbs,
  };
}

export async function processAnimation(db: Db, video: Video): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), "autotube-an-"));
  let step = "writing";
  const log = (s: string) => console.log(`[video ${video.id}] ${s}`);
  const job = video as Job;
  try {
    const cfg = await loadConfig(db, video.user_id, video.channel_id);
    if (!cfg.script || !cfg.youtube || !cfg.google) {
      return void (await db.rpc("fail_video", { p_video: video.id, p_status: "failed", p_error: "A script writer key, your Google app or your YouTube channel is missing. Add it on the API keys tab and try again." }));
    }
    const { data: profileRow } = await db.from("profiles").select("preferences").eq("id", video.user_id).single();
    const prefs = (profileRow?.preferences ?? {}) as { language?: string; tone?: string; privacy?: string; footer?: string; autoThumbnail?: boolean; captions?: boolean };
    const lang = languageFor(prefs.language);
    const tone = TONES.find((t) => t.id === prefs.tone)?.name ?? TONES[0].name;
    const { data: ch } = video.channel_id ? await db.from("channels").select("preferences").eq("id", video.channel_id).single() : { data: null };
    const so = job.story ?? null;
    const storyTab = Boolean(so);

    // 1. The plan: the story as a storyboard.
    let plan: Plan;
    if (isPlan(video.plan)) {
      log("resuming with the saved plan");
      plan = video.plan;
    } else {
      await setStatus(db, video.id, "writing");
      const pickd = decide(job, ch?.preferences ?? {});
      const style = pickd.style;
      const topic = (video.prompt ?? "").trim();
      if (topic) {
        const first = await safetyCheck(cfg.script, topic);
        if (first.flagged) return void (await blocked(db, video.id, first.categories));
      }
      const { data: past } = video.channel_id ? await db.from("videos").select("title").eq("channel_id", video.channel_id).order("created_at", { ascending: false }).limit(40) : { data: [] };
      const avoid = (past ?? []).map((r) => r.title as string).filter(Boolean).join(" | ");
      const secs = Math.max(15, Math.min(45, video.duration_sec || 30));
      const words = Math.round(secs * 2.1);
      const langName = lang.name.split(" (")[0];
      const rules = `Family-friendly, no real people or brands, no hate, no sexual content, no gore. Write every text field in ${langName}. Tone: ${tone}.`;
      let title: string, description: string, tags: string[], board: Board;

      if (pickd.type?.kind === "town") {
        const t = pickd.type;
        const system =
          `You write the words of the trending short video "In this town everyone ... except me", told by "me", a funny narrator, in a Roblox-style town. Reply with JSON only: ` +
          `{"title": string (max 70 chars, starts with "In this town"), "description": string (2 sentences), "tags": string[] (5-8), "crowdAction": string (one of: ${MENU}), "lines": string[] (EXACTLY 5 spoken lines), "captions": string[] (EXACTLY 5 short on-screen captions, max 40 characters each)}. ` +
          `The 5 lines (together about ${words} words, each 8-16 words): 1) "In this town everyone ..." sets up what everybody does. 2) "...except me." and how that feels. 3) my silly attempt to join in. 4) an unexpected, funny twist. 5) a happy punchline ending. ` +
          rules;
        const user = [t.crowd ? `Everyone in town: ${t.label}.` : `Choose what everyone in town does yourself (${MENU}), something fresh.`, topic ? `Idea from the creator: ${topic}` : "", avoid ? `Earlier titles, do not repeat: ${avoid}` : ""].filter(Boolean).join("\n");
        const r = await chatJson<{ title?: string; description?: string; tags?: string[]; crowdAction?: string; lines?: string[]; captions?: string[] }>(cfg.script, system, user);
        if (!Array.isArray(r.lines) || r.lines.length < 5 || !r.title) throw new ProviderError("The writer did not return a usable script.");
        board = buildTown(t, { lines: r.lines.slice(0, 5).map(String), captions: (r.captions ?? []).map(String), crowdAction: r.crowdAction, title: r.title }, "roblox");
        title = r.title; description = r.description ?? ""; tags = r.tags ?? [];
      } else {
        // 1) a fresh idea first (different every time), 2) the storyboard that shows exactly that idea
        const chosenCat = topic ? "" : so?.categories?.length ? pick(so.categories) : "";
        const funnyOnly = !chosenCat || chosenCat === "Funny story";
        const shape = pick(IDEA_SHAPES);
        const ideaSystem =
          `You invent ideas for 30-second animated YouTube Shorts shown as a cartoon with a narrator. Every idea must be NEW and different from earlier ones. Reply with JSON only: ` +
          `{"title": string, "kind": "explainer" | "comedy" | "mystery" | "challenge", "idea": string (2 sentences: what happens from start to end), "learn": string (for an explainer: the true, simple facts it teaches, 3 short points; otherwise ""), "show": string[] (4-7 things the viewer SEES, such as objects, places, machines and what they do)}. ` +
          (funnyOnly ? "Make it a funny story with a clear punchline. " : "Make it an explainer about the subject that is funny and clear: the viewer learns how something really works, with true facts told in simple words. ") +
          `Do NOT use buried treasure, digging for a chest or eating pie unless the subject itself is about that. ${rules}`;
        const ideaUser = [
          topic ? `Subject from the creator: ${topic}` : chosenCat ? `Subject area: ${chosenCat}. Pick one specific, interesting thing inside it.` : "Subject: anything fun, original and surprising.",
          `Story shape to try: ${shape}.`,
          avoid ? `Earlier titles, do not repeat or imitate: ${avoid}` : "",
        ].filter(Boolean).join("\n");
        const idea = await chatJson<Record<string, unknown>>(cfg.script, ideaSystem, ideaUser, 1);
        const subject = `${String(idea.title ?? "")}: ${String(idea.idea ?? "")}${idea.learn ? ` Teach this: ${String(idea.learn)}` : ""}${Array.isArray(idea.show) ? ` Show: ${idea.show.map(String).join("; ")}.` : ""}`.trim();
        const beatsN = Math.max(5, Math.min(10, Math.round(secs / 4)));
        const system =
          `You write short animated films for a YouTube Short, played on a stage by code in a ${style === "roblox" ? "blocky Roblox-style 3D world" : "flat 2D cartoon look"} and narrated aloud. Reply with JSON only, in exactly this shape: ` +
          `{"title": string (max 80), "description": string (2 sentences), "tags": string[] (5-8), "mood": "happy|party|comedy|suspense|dramatic|calm|action", "loc": place id, "tod": "day|sunset|night|storm", "cast": [...], "crowd": null or {"count": n}, "props": [...], "beats": [{"line": string (spoken, 6-16 words), "caption": string (max 40 chars), "speaker": cast id, "loc": place id, "tod": string, "cam": {...}, "trans": string, "capAnim": string, "fx": [...], "acts": [...]}]}. ` +
          `Use ${beatsN} beats, about ${words} words of spoken lines in total. The first beat is a hook that makes people keep watching (never a greeting), the last beat is a payoff.\n${STORYBOARD_GUIDE}\n${rules}`;
        const user = [`Make a storyboard for exactly this idea (do not change the idea, and make what is on stage match the narration): ${subject}`, pickd.label && pickd.label !== "Funny story" ? `Kind of video: ${pickd.label}.` : "", avoid ? `Earlier titles, do not repeat: ${avoid}` : ""].filter(Boolean).join("\n");
        let r: Record<string, unknown> | null = null;
        let lastErr = "";
        for (let attempt = 0; attempt < 2 && !r; attempt++) {
          const raw = await chatJson<Record<string, unknown>>(cfg.script, system + (lastErr ? `\nYour last answer was refused: ${lastErr}. Fix it.` : ""), user);
          try {
            board = normalizeFunny(raw, style, { allowTreasure: /treasure|buried|\bbury|\bdig|chest|pirate|\bpie\b|shovel|\bhole\b/i.test(`${topic} ${subject}`) });
            r = raw;
            title = String(raw.title ?? board.title);
            description = String(raw.description ?? "");
            tags = Array.isArray(raw.tags) ? raw.tags.map(String) : [];
          } catch (e) {
            lastErr = e instanceof Error ? e.message : "unusable";
          }
        }
        if (!r) throw new ProviderError(`The writer did not return a usable storyboard. ${lastErr}`);
        // Quality control: plain rules score the script (hook, places, shots, dialogue, effects, captions, rhythm). A weak one is sent back once with the problems listed.
        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
        const q1 = qualityReport(board!);
        log(`script quality ${q1.score}/100 (${Object.entries(q1.parts).map(([k, v]) => `${k} ${v}`).join(", ")})`);
        if (q1.score < 78 && q1.issues.length) {
          try {
            const revised = await chatJson<Record<string, unknown>>(cfg.script, `${system}\nYou are REVISING your own storyboard. Keep the same idea and characters, fix these problems, and keep everything that already works:\n- ${q1.issues.join("\n- ")}`, `${user}\nYour previous storyboard (JSON):\n${JSON.stringify(r).slice(0, 9000)}`);
            const b2 = normalizeFunny(revised, style, { allowTreasure: /treasure|buried|\bbury|\bdig|chest|pirate|\bpie\b|shovel|\bhole\b/i.test(`${topic} ${subject}`) });
            const q2 = qualityReport(b2);
            log(`revised script quality ${q2.score}/100`);
            if (q2.score > q1.score) { board = b2; title = String(revised.title ?? b2.title); description = String(revised.description ?? description); tags = Array.isArray(revised.tags) ? revised.tags.map(String) : tags; }
          } catch (e) { log(`revision skipped: ${e instanceof Error ? e.message : "failed"}`); }
        }
        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
        plan = { kind: "animation", style, title: title! || "A funny story", description: description!, tags: tags!, board: board!, trend: pickd.label };
        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
        return await finishPlan(plan!);
      }
      return await finishPlan({ kind: "animation", style, title, description, tags, board, trend: pickd.label });
    }
    return await continueFrom(plan);

    // Everything after the plan exists: safety, voice, sound, drawing, upload.
    async function finishPlan(p: Plan) {
      step = "safety";
      await setStatus(db, video.id, "safety", { title: clean(p.title, 100) });
      const verdict = await safetyCheck(cfg.script!, [p.title, p.description, ...p.board.beats.map((b) => b.line)].join("\n"));
      if (verdict.flagged) return void (await blocked(db, video.id, verdict.categories));
      await db.from("videos").update({ plan: p }).eq("id", video.id);
      return continueFrom(p);
    }

    async function continueFrom(p: Plan) {
      const outPath = join(dir, "final.mp4");
      step = "rendering";
      await setStatus(db, video.id, "rendering");
      if (video.render_path) {
        const { data: file } = await db.storage.from("renders").download(video.render_path);
        if (file) {
          log("resuming with the saved render");
          await writeFile(outPath, Buffer.from(await file.arrayBuffer()));
        }
      }
      if (!existsSync(outPath)) {
        const board: Board = JSON.parse(JSON.stringify(p.board));
        // Voice of every beat. The video is exactly as long as the story is told.
        step = "voicing";
        await setStatus(db, video.id, "voicing");
        const voices: { file: string; sec: number }[] = [];
        // every character gets a voice of its own: a different real voice where the voice service has several (the free voices have many),
        // and the same voice at another pitch where it has only one
        const cv = castVoices(board.cast, cfg.voice, lang.code, lang.voice);
        log(`voices: ${board.cast.map((c, i) => `${c.id} = ${cv[i].cfg.kind === "elevenlabs" ? "ElevenLabs" : (cv[i].cfg as { voice: string }).voice}${cv[i].pitch !== 1 ? ` x${cv[i].pitch}` : ""}`).join(", ")}`);
        for (let i = 0; i < board.beats.length; i++) {
          let mp3 = join(dir, `v${i}.mp3`);
          const k = Math.max(0, board.cast.findIndex((c) => c.id === board.beats[i].speaker)), who = cv[k] ?? cv[0];
          let pitch = who.pitch;
          try {
            await writeFile(mp3, await makeVoice(who.cfg, board.beats[i].line, lang.voice, lang.code));
          } catch (e) {
            // that special voice is not available right now: the main voice at another pitch
            log(`voice for ${board.beats[i].speaker} failed (${e instanceof Error ? e.message.slice(0, 80) : "error"}), using the main voice`);
            await writeFile(mp3, await makeVoice(cfg.voice, board.beats[i].line, lang.voice, lang.code));
            pitch = k > 0 ? [1, 1.12, 0.88][k % 3] : 1;
          }
          if (pitch !== 1) { try { mp3 = await pitchShift(mp3, pitch); } catch (e) { log(`voice pitch skipped: ${e instanceof Error ? e.message : "failed"}`); } }
          voices.push({ file: mp3, sec: await probeSeconds(mp3) });
        }
        const LEAD = 0.3, GAP = 0.5, TAIL = 1.1;
        const need = () => voices.reduce((s, v, i) => s + Math.max(2.3, v.sec + GAP) + (i === 0 ? LEAD : 0) + (i === voices.length - 1 ? TAIL : 0), 0);
        if (need() > 58.5) {
          const k = Math.min(1.35, need() / 57);
          for (const v of voices) { const f = v.file.replace(".mp3", "-f.mp3"); await run("ffmpeg", ["-y", "-loglevel", "error", "-i", v.file, "-filter:a", `atempo=${k.toFixed(3)}`, f]); v.file = f; v.sec = await probeSeconds(f); }
        }
        let t = 0;
        const parts: string[] = [];
        for (let i = 0; i < board.beats.length; i++) {
          const lead = i === 0 ? LEAD : 0.08;
          const dur = Math.max(2.3, voices[i].sec + GAP + (i === 0 ? LEAD - 0.08 : 0)) + (i === board.beats.length - 1 ? TAIL : 0);
          board.beats[i].t0 = t; board.beats[i].t1 = t + dur;
          board.beats[i].vt = { a: t + lead, b: t + lead + voices[i].sec }; // when the voice is speaking: captions and mouths follow it
          const wav = join(dir, `b${i}.wav`);
          await run("ffmpeg", ["-y", "-loglevel", "error", "-i", voices[i].file, "-af", `adelay=${Math.round(lead * 1000)}:all=1,apad=whole_dur=${dur.toFixed(3)}`, "-ar", "44100", "-ac", "2", "-t", dur.toFixed(3), wav]);
          parts.push(wav);
          t += dur;
        }
        // mouth shapes that follow the real audio of every line (timing measured from the voice file)
        let lipOk = 0;
        for (let i = 0; i < board.beats.length; i++) {
          try { const L = await lipFor(voices[i].file, board.beats[i].line, lang.code); if (L.keys.length) { board.beats[i].lip = L.keys; lipOk++; } }
          catch (e) { console.log(`[animation] lip sync for beat ${i + 1} failed, that line uses the simple mouth: ${e instanceof Error ? e.message : e}`); }
        }
        console.log(`[animation] lip sync: ${lipOk}/${board.beats.length} lines`);
        if (t > 59.5) throw new ProviderError("The story is too long for a Short. Try again.");
        board.total = t;
        await writeFile(join(dir, "list.txt"), parts.map((x) => `file '${x}'`).join("\n"));
        await run("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(dir, "list.txt"), "-c", "copy", join(dir, "voice.wav")]);

        // Music and sound effects follow the story.
        const musicOn = !so || so.music !== "none";
        const vol = !so ? 0.4 : so.musicVolume === "high" ? 0.75 : so.musicVolume === "medium" ? 0.5 : 0.3;
        const mood = (MOOD_IDS.includes(String(board.mood)) ? board.mood : board.setting === "night" ? "party" : "happy") as Mood;
        // the voice always comes first: the music (and the background) dip a little while somebody talks, then the whole mix is levelled
        const filters: string[] = [musicOn ? "[0:a]volume=1.0,asplit=2[v][vs]" : "[0:a]volume=1.0[v]"];
        const inputs = ["-i", join(dir, "voice.wav")];
        let n = 1;
        const labels = ["[v]"];
        if (musicOn) { await writeWav(join(dir, "music.wav"), makeSoundtrack(board, t, { music: true, sfx: false, mood })); inputs.push("-i", join(dir, "music.wav")); filters.push(`[${n}:a]volume=${vol}[m0];[m0][vs]sidechaincompress=threshold=0.03:ratio=9:attack=15:release=400[m]`); labels.push("[m]"); n++; }
        if (!so || so.sfx !== false) { await writeWav(join(dir, "sfx.wav"), makeSoundtrack(board, t, { music: false, sfx: true })); inputs.push("-i", join(dir, "sfx.wav")); filters.push(`[${n}:a]volume=0.8[s]`); labels.push("[s]"); n++; }
        const mixed = join(dir, "audio.wav");
        const graph = `${filters.join(";")};${labels.join("")}amix=inputs=${labels.length}:duration=longest:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,alimiter=limit=0.95[a]`;
        await run("ffmpeg", ["-y", "-loglevel", "error", ...inputs, "-filter_complex", graph, "-map", "[a]", "-ar", "44100", "-ac", "2", mixed]);

        // "with my character": the main character is made from the person's own pieces (head, chest, arms, hands, legs);
        // without pieces, only the head picture is placed on the cartoon body
        if (so && so.useCharacter !== false) {
          try {
            const puppet = await buildPuppet(db, video, dir);
            if (puppet) board.puppet = puppet;
          } catch (e) {
            log(`could not build the character from its pieces: ${e instanceof Error ? e.message : e}`);
          }
          if (!board.puppet) try {
            let q = db.from("emotes").select("name,path").eq("user_id", video.user_id);
            if (video.channel_id) q = q.eq("channel_id", video.channel_id);
            const { data: rows } = await q.order("created_at");
            const list = (rows ?? []) as { name: string; path: string }[];
            const row = list.find((e) => /neutral|normal|default|happy|smile/i.test(e.name) && !e.name.startsWith("__")) ?? list.find((e) => !e.name.startsWith("__")) ?? list.find((e) => e.name === "__part_head");
            if (row) {
              const { data: file } = await db.storage.from("characters").download(row.path);
              if (file) {
                const src = join(dir, "face-src.png");
                const out = join(dir, "face.png");
                await writeFile(src, Buffer.from(await file.arrayBuffer()));
                await run("ffmpeg", ["-y", "-loglevel", "error", "-i", src, "-vf", "scale=256:256:force_original_aspect_ratio=decrease", "-frames:v", "1", out]);
                board.face = `data:image/png;base64,${(await readFile(out)).toString("base64")}`;
              }
            }
          } catch (e) {
            log(`could not use the character's face: ${e instanceof Error ? e.message : e}`);
          }
        }

        step = "rendering";
        await setStatus(db, video.id, "rendering");
        const captionsOn = so ? so.captions !== "none" : prefs.captions !== false;
        try { const rest = await layoutCheck(board, log); if (rest.length) log(`layout check: ${rest.length} frame(s) still have a problem that could not be repaired automatically`); }
        catch (e) { log(`layout check skipped: ${e instanceof Error ? e.message : e}`); }
        await renderAnimation(board, { audio: mixed, out: outPath, total: t, captions: captionsOn, log });
        try {
          const path = `${video.user_id}/${video.id}.mp4`;
          const { error } = await db.storage.from("renders").upload(path, await readFile(outPath), { contentType: "video/mp4", upsert: true });
          if (!error) await db.from("videos").update({ render_path: path }).eq("id", video.id);
        } catch {
          /* keeping the render is a convenience only */
        }
      }

      step = "uploading";
      await setStatus(db, video.id, "uploading");
      const token = await youtubeAccessToken(cfg.youtube!, cfg.google!);
      const title = clean(p.title, 100);
      const footer = clean(prefs.footer ?? "", 500);
      const description = `${clean(p.description ?? "", 3000)}${footer ? `\n\n${footer}` : ""}\n\nThis video was made with AI.\n\n#Shorts`;
      const catChip = so?.categories?.[0];
      const ytId = await youtubeUpload(token, outPath, {
        title, description, tags: (p.tags ?? []).map((x) => clean(String(x), 30)).filter(Boolean).slice(0, 8),
        category: so ? (catChip ? ytCategoryFor(catChip) : "24") : normCat(video.category) || "Entertainment",
        privacy: ["private", "unlisted", "public"].includes(prefs.privacy ?? "") ? (prefs.privacy as string) : process.env.YOUTUBE_PRIVACY || "private",
      });
      if (video.thumbnail_url) await youtubeThumbnail(token, ytId, video.thumbnail_url).catch(() => undefined);
      else if (prefs.autoThumbnail !== false) {
        const thumb = await makeThumbnail(outPath, title, dir);
        if (thumb) await youtubeThumbnailFile(token, ytId, thumb).catch(() => undefined);
      }
      await setStatus(db, video.id, "published", { title, description, youtube_video_id: ytId, error: null });
      await pruneRenders(db, video.user_id);
    }
  } catch (e) {
    const base = e instanceof ProviderError ? e.message : e instanceof Error ? `Something went wrong: ${e.message}` : "Something went wrong.";
    const message = `Stopped while ${STEP_LABEL[step] ?? step}. ${base}`;
    console.error(`[video ${video.id}]`, message);
    await failOrPause(db, video, e, message);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
