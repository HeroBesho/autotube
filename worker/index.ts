import { randomUUID } from "crypto";
import { createClient } from "@supabase/supabase-js";
import { isFootageCategory, normCat } from "../src/lib/categories";
import { costFor } from "../src/lib/credits";
import { priceKeyFor, priceOf } from "../src/lib/platform-registry";
import { modernPictures, storyCost, storyOptionsSchema, resolveStory } from "../src/lib/story";
import { missingSetup } from "../src/lib/slots";
import { readyProviders, type KeyRowLite } from "../src/lib/key-scope";
import { processVideo, type Db } from "./pipeline";
import { processStory } from "./story";
import { processFootage } from "./footage";
import { processAnimation } from "./animation";
import { syncChannelStats } from "./learn";
import { buildSoundLibrary } from "./soundlib";

// Long-running process. Run it on a server that stays on (see README): `npm run worker`.
// It does three things on a loop: start autopilot videos, pick up queued videos, clean up stuck ones.

const POLL_MS = Number(process.env.WORKER_POLL_SECONDS || 10) * 1000;
const CONCURRENCY = Number(process.env.WORKER_CONCURRENCY || 2);
const STUCK_MINUTES = 90;

const db: Db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

let running = 0;
let busyAt = Date.now(); // last time there was something to do

async function claimNext(): Promise<Parameters<typeof processVideo>[1] | null> {
  const base = "id,user_id,channel_id,prompt,category,duration_sec,is_series,series_id,thumbnail_url";
  // people whose free AI limit is used up wait until it refreshes
  const { data: paused } = await db.from("profiles").select("id").gt("paused_until", new Date().toISOString());
  const pausedIds = (paused ?? []).map((p) => p.id as string);
  const query = (cols: string) => {
    const q = db.from("videos").select(cols).eq("status", "queued").order("created_at", { ascending: true }).limit(1);
    return pausedIds.length ? q.not("user_id", "in", `(${pausedIds.join(",")})`) : q;
  };
  // The retry columns come from update-6-retry.sql. Until it is run, the worker still works without them.
  let { data, error } = await query(`${base},plan,render_path,mode,story`);
  if (error) ({ data, error } = await query(`${base},plan,render_path`));
  if (error) ({ data, error } = await query(base));
  if (error) {
    console.error("Cannot read the videos table. Check NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY:", error.message);
    return null;
  }
  const next = (data as unknown as Parameters<typeof processVideo>[1][] | null)?.[0];
  if (!next) return null;
  console.log("Picked up video", next.id);

  // Only one worker wins this update, so a video is never processed twice.
  const { data: claimed } = await db
    .from("videos")
    .update({ status: "writing", error: null, updated_at: new Date().toISOString() })
    .eq("id", next.id)
    .eq("status", "queued")
    .select("id");
  return claimed && claimed.length ? next : null;
}

async function pickUpJobs() {
  while (running < CONCURRENCY) {
    const job = await claimNext();
    if (!job) return;
    busyAt = Date.now();
    running++;
    const story = (job as unknown as { mode?: string }).mode === "story";
    // Videos drawn entirely by code: the Story tab's AI animation / Roblox animation, and the Studio tab's Entertainment category.
    const storyAnim = (job as unknown as { story?: { animation?: string } | null }).story?.animation;
    const animated = story ? storyAnim === "ai" || storyAnim === "roblox" : ["Entertainment", "In this town"].includes(normCat(job.category));
    // Story tab, "Real" look on a category made of video clips (ASMR, Stories): built from real, licensed footage
    const realClips = story && (job as unknown as { story?: { look?: string } | null }).story?.look === "real" && isFootageCategory(job.category);
    (animated ? processAnimation(db, job) : realClips ? processFootage(db, job) : story ? processStory(db, job as unknown as Parameters<typeof processStory>[1]) : isFootageCategory(job.category) ? processFootage(db, job) : processVideo(db, job))
      .catch((e) => console.error("processVideo crashed", e))
      .finally(() => {
        running--;
      });
  }
}

async function runAutopilot() {
  const nowIso = new Date().toISOString();
  const { data: dueRows } = await db
    .from("channels")
    .select("id,owner_id,autopilot_every_hours,next_run_at,preferences")
    .eq("autopilot_enabled", true)
    .or(`next_run_at.is.null,next_run_at.lte.${nowIso}`)
    .limit(50);
  // people whose free AI limit is used up wait until it refreshes
  const { data: pausedRows } = await db.from("profiles").select("id").gt("paused_until", nowIso);
  const paused = new Set((pausedRows ?? []).map((p) => p.id as string));
  const due = (dueRows ?? []).filter((c) => !paused.has(c.owner_id as string));
  // the owner's credit prices (Admin tab); without the table every category costs the default
  const { data: site } = await db.from("site_settings").select("credit_prices").eq("id", 1).maybeSingle();
  const prices = ((site as { credit_prices?: Record<string, number> } | null)?.credit_prices ?? {}) as Record<string, number>;

  for (const u of due) {
    const nextRun = new Date(Date.now() + u.autopilot_every_hours * 3600 * 1000).toISOString();
    const prefs = (u.preferences ?? {}) as { topic?: string; category?: string | null; duration?: number; series?: boolean; autopilotMode?: string; lastStory?: unknown };

    // Tells the person (on the Studio tab) what autopilot did last for this channel, so it never fails silently.
    const note = async (text: string, extra: Record<string, unknown> = {}) => {
      await db.from("channels").update({ preferences: { ...prefs, autopilotNote: { text, at: new Date().toISOString() } }, ...extra }).eq("id", u.id);
    };

    // Never pile up videos: while one of this channel's videos is still waiting or being made, autopilot does not start another one.
    const { data: open } = await db
      .from("videos")
      .select("id")
      .eq("channel_id", u.id)
      .in("status", ["queued", "writing", "safety", "rendering", "voicing", "uploading"])
      .limit(1);
    if (open?.length) continue;

    // Reserve this run first so two workers can't both start a video for the same channel.
    let reserve = db.from("channels").update({ next_run_at: nextRun }).eq("id", u.id);
    reserve = u.next_run_at ? reserve.eq("next_run_at", u.next_run_at) : reserve.is("next_run_at", null);
    const { data: reserved } = await reserve.select("id");
    if (!reserved?.length) continue;
    busyAt = Date.now();

    const { data: keyRows } = await db.from("api_keys").select("provider,channel_id,incomplete").eq("user_id", u.owner_id);
    const missing = missingSetup(readyProviders((keyRows ?? []) as KeyRowLite[], u.id));
    if (missing.length) {
      await note(`Skipped: add these on the API keys tab first: ${missing.join(", ")}.`);
      continue;
    }

    let error: { message: string } | null = null;
    if (prefs.autopilotMode === "story") {
      const parsed = storyOptionsSchema.safeParse(prefs.lastStory);
      if (!parsed.success) {
        await note("Skipped: make one Character Story video first so autopilot knows your settings.");
        continue;
      }
      if (parsed.data.format !== "short") {
        await note("Skipped: long videos were removed from the site. Make one new Short in the Story tab so autopilot uses it.");
        continue;
      }
      // every autopilot video re-reads the ticked categories, so ASMR / "In this town" get their fixed look each time
      const { o, category: pickedCategory } = resolveStory({ ...parsed.data, pictures: modernPictures(parsed.data.pictures), topic: prefs.topic || parsed.data.topic });
      ({ error } = await db.rpc("create_story_job", {
        p_user: u.owner_id,
        p_prompt: o.topic,
        p_category: pickedCategory,
        p_duration: o.durationSec,
        p_cost: storyCost(o, priceOf(prices, "Character story")),
        p_story: o,
        p_channel: u.id,
      }));
    } else {
      const duration = [15, 30, 60].includes(Number(prefs.duration)) ? Number(prefs.duration) : 30;
      let seriesId: string | null = null;
      if (prefs.series) {
        const { data: last } = await db
          .from("videos")
          .select("series_id")
          .eq("channel_id", u.id)
          .eq("is_series", true)
          .not("series_id", "is", null)
          .order("created_at", { ascending: false })
          .limit(1);
        seriesId = (last?.[0]?.series_id as string | undefined) ?? randomUUID();
      }
      ({ error } = await db.rpc("create_video_job", {
        p_user: u.owner_id,
        p_source: "auto",
        p_prompt: prefs.topic ?? "",
        p_category: prefs.category ? normCat(prefs.category) : null,
        p_duration: duration,
        p_is_series: Boolean(prefs.series),
        p_series_id: seriesId,
        p_thumbnail: null,
        p_cost: costFor(duration, priceOf(prices, priceKeyFor(prefs.category ? normCat(prefs.category) : null, false))),
        p_channel: u.id,
      }));
    }

    if (!error) {
      await note("Started a new video.");
    } else if (error.message.includes("NO_CREDITS") || error.message.includes("DAILY_LIMIT")) {
      // Autopilot stays ON. It tries again after the credits or the daily limit come back.
      const tomorrow = new Date();
      tomorrow.setUTCHours(24, 5, 0, 0);
      await note(error.message.includes("NO_CREDITS") ? "Waiting: not enough credits right now. It tries again when they come back." : "Waiting: today's video limit is reached. It continues tomorrow.", {
        next_run_at: tomorrow.toISOString(),
      });
    } else {
      console.error("autopilot job failed for", u.id, error.message);
      await note(`Could not start a video: ${error.message.slice(0, 120)}`);
    }
  }
}

async function failStuck() {
  const cutoff = new Date(Date.now() - STUCK_MINUTES * 60 * 1000).toISOString();
  const { data } = await db
    .from("videos")
    .select("id")
    .in("status", ["writing", "safety", "rendering", "voicing", "uploading"])
    .lt("updated_at", cutoff)
    .limit(20);
  for (const v of data ?? []) {
    await db.rpc("fail_video", {
      p_video: v.id,
      p_status: "failed",
      p_error: "This video took too long and was stopped. Your credits were returned.",
    });
  }
}

let lastCleanup = 0;

// The owner presses "Build / refresh" on the Sounds tab; this adds the missing sounds to the library. Runs when no video is being made.
let building = false;
async function maybeBuildSounds() {
  if (building || running > 0) return;
  const { data, error } = await db.from("site_settings").select("sound_build_requested_at").eq("id", 1).maybeSingle();
  if (error || !(data as { sound_build_requested_at?: string | null } | null)?.sound_build_requested_at) return;
  building = true;
  busyAt = Date.now();
  console.log("Building the sound library...");
  void buildSoundLibrary(db, { minutes: 25 })
    .then((s) => console.log("Sound library:", JSON.stringify(s)))
    .catch((e) => console.error("Sound library failed", e))
    .finally(() => { building = false; busyAt = Date.now(); });
}

async function tick() {
  try {
    await runAutopilot();
    await pickUpJobs();
    await maybeBuildSounds();
    void syncChannelStats(db).catch(() => undefined);
    if (Date.now() - lastCleanup > 5 * 60 * 1000) {
      lastCleanup = Date.now();
      await failStuck();
    }
  } catch (e) {
    console.error("worker tick failed", e);
  }
}

// Free hosting mode: when WORKER_RUN_MINUTES is set (GitHub Actions), work for that long, finish what is running, then exit.
const RUN_MS = Number(process.env.WORKER_RUN_MINUTES || 0) * 60 * 1000;
// With WORKER_IDLE_EXIT the worker also stops early once nothing has been waiting for a minute, to save free minutes.
const IDLE_EXIT = process.env.WORKER_IDLE_EXIT === "1";
const startedAt = Date.now();

console.log(`Worker started. Checking every ${POLL_MS / 1000}s, up to ${CONCURRENCY} videos at once.`);
void tick();
const timer = setInterval(async () => {
  if (RUN_MS && Date.now() - startedAt > RUN_MS) {
    clearInterval(timer);
    console.log("Time is up, waiting for running videos to finish...");
    while (running > 0 || building) await new Promise((r) => setTimeout(r, 3000));
    console.log("Done.");
    process.exit(0);
  }
  await tick();
  if (IDLE_EXIT && running === 0 && !building && Date.now() - busyAt > 60 * 1000) {
    clearInterval(timer);
    console.log("Nothing is waiting, stopping early. The next run starts on the schedule.");
    process.exit(0);
  }
}, POLL_MS);
