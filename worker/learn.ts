import { execFile } from "child_process";
import { readFile } from "fs/promises";
import { join } from "path";
import { promisify } from "util";
import { chatJson } from "./providers";
import { youtubeAccessToken } from "./providers";
import { loadConfig, type LlmCfg } from "./config";
import { probeSeconds, type Db } from "./pipeline";
import { modernPictures, storyCost, storyOptionsSchema } from "../src/lib/story";
import { priceOf } from "../src/lib/platform-registry";
import { missingSetup } from "../src/lib/slots";
import { readyProviders, type KeyRowLite } from "../src/lib/key-scope";

const run = promisify(execFile);
const MAX_PER_KIND = 25;

// ------------------------------------------------------------------ lessons (what worked, what did not)
export type Lessons = { good: string[]; bad: string[] };

const STOP = new Set("the a an and or of to in on at for with from that this it is are was were be been your you their they them his her its into than then when what which who will would should could can not no do does did more most very just also about over under after before every each any all".split(" "));
const words = (t: string) => new Set(t.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w.length > 3 && !STOP.has(w)));

// Two points that say about the same thing count as one ("no stacking").
export function similar(a: string, b: string): boolean {
  const A = words(a), B = words(b);
  if (!A.size || !B.size) return a.trim().toLowerCase() === b.trim().toLowerCase();
  let both = 0;
  for (const w of A) if (B.has(w)) both++;
  return both / Math.min(A.size, B.size) >= 0.6 || both / (A.size + B.size - both) >= 0.45;
}

export async function loadLessons(db: Db, userId: string, channelId?: string | null): Promise<Lessons> {
  let q = db.from("lessons").select("kind,text").eq("user_id", userId);
  if (channelId) q = q.eq("channel_id", channelId);
  const { data } = await q.order("created_at", { ascending: false }).limit(60);
  const rows = (data ?? []) as { kind: string; text: string }[];
  return { good: rows.filter((r) => r.kind === "good").map((r) => r.text).slice(0, 10), bad: rows.filter((r) => r.kind === "bad").map((r) => r.text).slice(0, 10) };
}

export function lessonsPrompt(l: Lessons): string {
  if (!l.good.length && !l.bad.length) return "";
  return (
    " Lessons learned from this channel's earlier videos. " +
    (l.good.length ? `Do more of what worked: ${l.good.map((t, i) => `(${i + 1}) ${t}`).join(" ")} ` : "") +
    (l.bad.length ? `Never repeat these mistakes: ${l.bad.map((t, i) => `(${i + 1}) ${t}`).join(" ")} ` : "")
  );
}

// Adds new points; an older point that says the same thing is replaced by the newer one, so nothing piles up.
export async function mergeLessons(db: Db, userId: string, kind: "good" | "bad", texts: string[], videoId: string | null, channelId?: string | null): Promise<void> {
  const fresh: string[] = [];
  for (const raw of texts) {
    const t = raw.replace(/\s+/g, " ").trim().slice(0, 220);
    if (t.length < 8 || fresh.some((f) => similar(f, t))) continue;
    fresh.push(t);
  }
  if (!fresh.length) return;
  let oldQ = db.from("lessons").select("id,text").eq("user_id", userId).eq("kind", kind);
  if (channelId) oldQ = oldQ.eq("channel_id", channelId);
  const { data } = await oldQ;
  const old = (data ?? []) as { id: string; text: string }[];
  const drop = old.filter((o) => fresh.some((f) => similar(f, o.text))).map((o) => o.id);
  if (drop.length) await db.from("lessons").delete().in("id", drop);
  await db.from("lessons").insert(fresh.map((text) => ({ user_id: userId, channel_id: channelId ?? null, kind, text, source_video: videoId })));
  // keep the list short: the oldest points go first
  let allQ = db.from("lessons").select("id").eq("user_id", userId).eq("kind", kind);
  if (channelId) allQ = allQ.eq("channel_id", channelId);
  const { data: all } = await allQ.order("created_at", { ascending: false });
  const extra = ((all ?? []) as { id: string }[]).slice(MAX_PER_KIND).map((r) => r.id);
  if (extra.length) await db.from("lessons").delete().in("id", extra);
}

// ------------------------------------------------------------------ the review
type Review = { good: string[]; bad: string[]; summary: string };

async function frames(file: string, dir: string, n = 5): Promise<Buffer[]> {
  const dur = await probeSeconds(file);
  if (!dur) return [];
  const out: Buffer[] = [];
  for (let i = 0; i < n; i++) {
    const at = Math.max(0.2, (dur * (i + 0.5)) / n);
    const f = join(dir, `review${i}.jpg`);
    try {
      await run("ffmpeg", ["-y", "-ss", at.toFixed(2), "-i", file, "-frames:v", "1", "-vf", "scale=480:-2", "-q:v", "5", f]);
      out.push(await readFile(f));
    } catch {
      /* skip this frame */
    }
  }
  return out;
}

export async function askWithPictures(cfg: LlmCfg, system: string, text: string, pics: Buffer[]): Promise<unknown> {
  const groq = /groq\.com/.test(cfg.baseUrl);
  const model = groq ? "meta-llama/llama-4-scout-17b-16e-instruct" : cfg.model;
  const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      temperature: 0.3,
      max_tokens: 900,
      messages: [
        { role: "system", content: `${system}\nReply with one JSON object and nothing else.` },
        { role: "user", content: [{ type: "text", text }, ...pics.map((b) => ({ type: "image_url", image_url: { url: `data:image/jpeg;base64,${b.toString("base64")}` } }))] },
      ],
    }),
    signal: AbortSignal.timeout(90000),
  });
  if (!res.ok) throw new Error(`vision ${res.status}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const txt = data.choices?.[0]?.message?.content ?? "";
  const m = /\{[\s\S]*\}/.exec(txt);
  if (!m) throw new Error("vision answer unreadable");
  return JSON.parse(m[0]);
}

const REVIEW_RULES =
  "You are a tough YouTube Shorts producer reviewing a finished video made by an AI. You get the script and (when available) five frames from it. " +
  "Return exactly 5 GOOD things worth repeating and exactly 5 BAD things to avoid next time. Each point is ONE short, general, reusable instruction (max 20 words) about hook, pacing, story, wording, how clear and relevant the pictures are, how the character is used, captions or sound - " +
  'never about this video\'s specific topic. Good points start with "Keep" or "Do"; bad points start with "Avoid" or "Never". Be honest, do not flatter. Format: {"good": string[5], "bad": string[5], "summary": string}.';

export async function reviewVideo(db: Db, cfg: { script: LlmCfg | null }, video: { id: string; user_id: string; channel_id?: string | null }, plan: { title: string; scenes: { narration: string; subject?: string; prompt?: string }[] }, file: string, dir: string): Promise<void> {
  if (!cfg.script) return;
  try {
    const script = plan.scenes.map((s, i) => `${i + 1}. ${s.narration}${s.subject ? ` [picture: ${s.subject}]` : ""}`).join("\n").slice(0, 5000);
    const text = `Title: ${plan.title}\nScript:\n${script}`;
    let r: Partial<Review> | null = null;
    const pics = await frames(file, dir);
    if (pics.length) {
      try {
        r = (await askWithPictures(cfg.script, REVIEW_RULES, text, pics)) as Partial<Review>;
      } catch (e) {
        console.log(`[video ${video.id}] picture review unavailable (${e instanceof Error ? e.message.slice(0, 60) : "error"}), reviewing the script only`);
      }
    }
    if (!r) r = await chatJson<Partial<Review>>(cfg.script, REVIEW_RULES + " Only the script is available, so judge the writing and the planned pictures.", text, 0.3);
    const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 5) : []);
    const good = list(r.good), bad = list(r.bad);
    if (!good.length && !bad.length) return;
    await db.from("videos").update({ review: { good, bad, summary: typeof r.summary === "string" ? r.summary.slice(0, 300) : "", at: new Date().toISOString() } }).eq("id", video.id);
    await mergeLessons(db, video.user_id, "good", good, video.id, video.channel_id);
    await mergeLessons(db, video.user_id, "bad", bad, video.id, video.channel_id);
    console.log(`[video ${video.id}] reviewed: ${good.length} good, ${bad.length} bad points saved`);
  } catch (e) {
    console.log(`[video ${video.id}] review skipped: ${e instanceof Error ? e.message.slice(0, 100) : "error"}`);
  }
}

// ------------------------------------------------------------------ views, and copying hits
let lastSync = 0;

export async function syncChannelStats(db: Db): Promise<void> {
  if (Date.now() - lastSync < 30 * 60 * 1000) return;
  lastSync = Date.now();
  try {
    const since = new Date(Date.now() - 90 * 86400000).toISOString();
    const { data: rows } = await db.from("videos").select("id,user_id,channel_id,youtube_video_id,stats_at").eq("status", "published").not("youtube_video_id", "is", null).gte("created_at", since).limit(400);
    const stale = new Date(Date.now() - 6 * 3600000).toISOString();
    const byUser = new Map<string, { id: string; yt: string }[]>();
    for (const r of (rows ?? []) as { id: string; user_id: string; channel_id: string | null; youtube_video_id: string; stats_at: string | null }[]) {
      if (r.stats_at && r.stats_at > stale) continue;
      const key = `${r.user_id}|${r.channel_id ?? ""}`;
      byUser.set(key, [...(byUser.get(key) ?? []), { id: r.id, yt: r.youtube_video_id }]);
    }
    for (const [key, vids] of byUser) {
      const [userId, channelPart] = key.split("|");
      const channelId = channelPart || null;
      try {
        const cfg = await loadConfig(db, userId, channelId);
        if (!cfg.youtube || !cfg.google) continue;
        const token = await youtubeAccessToken(cfg.youtube, cfg.google);
        for (let i = 0; i < vids.length; i += 50) {
          const chunk = vids.slice(i, i + 50);
          const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${chunk.map((c) => c.yt).join(",")}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30000) });
          if (!res.ok) { console.log(`Stats for ${userId}: YouTube answered ${res.status}`); break; }
          const body = (await res.json()) as { items?: { id: string; statistics?: { viewCount?: string; likeCount?: string } }[] };
          for (const it of body.items ?? []) {
            const mine = chunk.find((c) => c.yt === it.id);
            if (!mine) continue;
            await db.from("videos").update({ views: Number(it.statistics?.viewCount ?? 0), likes: Number(it.statistics?.likeCount ?? 0), stats_at: new Date().toISOString() }).eq("id", mine.id);
          }
        }
        await copyHits(db, userId, channelId);
      } catch (e) {
        console.log(`Stats for ${userId} skipped: ${e instanceof Error ? e.message.slice(0, 100) : "error"}`);
      }
    }
  } catch (e) {
    console.log(`Channel stats skipped: ${e instanceof Error ? e.message.slice(0, 100) : "error"}`);
  }
}

// A video with at least 3 times the channel's average views gets a similar video made for it, once.
async function copyHits(db: Db, userId: string, channelId: string | null): Promise<void> {
  const { data: prof } = await db.from("profiles").select("preferences").eq("id", userId).maybeSingle();
  if (((prof?.preferences ?? {}) as { autoSimilar?: boolean }).autoSimilar === false) return;
  let vq = db.from("videos").select("id,title,views,created_at,cloned_at,story,mode").eq("user_id", userId);
  if (channelId) vq = vq.eq("channel_id", channelId);
  const { data } = await vq.eq("status", "published").not("views", "is", null).order("created_at", { ascending: false }).limit(100);
  const vids = (data ?? []) as { id: string; title: string | null; views: number; created_at: string; cloned_at: string | null; story: unknown; mode: string }[];
  const old = vids.filter((v) => Date.now() - new Date(v.created_at).getTime() > 24 * 3600000);
  if (old.length < 4) return; // too few videos to know what a normal one looks like
  const avg = old.reduce((a, v) => a + v.views, 0) / old.length;
  const hits = old.filter((v) => !v.cloned_at && v.mode === "story" && v.views >= Math.max(3 * avg, 30)).sort((a, b) => b.views - a.views);
  const hit = hits[0];
  if (!hit) return;
  const parsed = storyOptionsSchema.safeParse(hit.story);
  if (!parsed.success) return;

  const { data: keyRows } = await db.from("api_keys").select("provider,channel_id,incomplete").eq("user_id", userId);
  if (missingSetup(readyProviders((keyRows ?? []) as KeyRowLite[], channelId)).length) return;

  const title = hit.title ?? "my hit video";
  const o = { ...parsed.data, pictures: modernPictures(parsed.data.pictures), topic: `A new video in the same style, hook and angle as my hit video "${title}", but about a different, fresh topic. Do not repeat that topic.` };
  if (o.format !== "short") return; // long videos were removed from the site
  const { data: site } = await db.from("site_settings").select("credit_prices").eq("id", 1).maybeSingle();
  const { data: id, error } = await db.rpc("create_story_job", { p_user: userId, p_prompt: o.topic, p_category: o.categories.length === 1 ? o.categories[0] : null, p_duration: o.durationSec, p_cost: storyCost(o, priceOf(((site as { credit_prices?: Record<string, number> } | null)?.credit_prices ?? {}) as Record<string, number>, "Character story")), p_story: o, p_channel: channelId });
  if (error) {
    console.log(`Similar video for "${title}" not started: ${error.message.slice(0, 80)}`);
    return; // no credits or daily limit: it is tried again at the next check
  }
  await db.from("videos").update({ cloned_at: new Date().toISOString() }).eq("id", hit.id);
  if (id) await db.from("videos").update({ parent_id: hit.id }).eq("id", id as string);
  await mergeLessons(db, userId, "good", [`Keep making videos like "${title}": it got ${hit.views} views, about ${Math.round(hit.views / Math.max(avg, 1))} times the channel average.`], hit.id, channelId);
  console.log(`"${title}" got ${hit.views} views (average ${Math.round(avg)}): a similar video is queued`);
}
