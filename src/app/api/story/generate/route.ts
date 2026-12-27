import { NextResponse } from "next/server";
import { requireChannel } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getKeyStatus, missingKeys } from "@/lib/keys";
import { storyCost, storyOptionsSchema, validDuration, modernPictures } from "@/lib/story";
import { wakeWorker } from "@/lib/wake-worker";
import { getPlatform } from "@/lib/platform";
import { priceOf } from "@/lib/platform-registry";

const ERRORS: Record<string, { status: number; message: string }> = {
  NO_CREDITS: { status: 402, message: "You are out of credits. Redeem a code or upgrade your plan." },
  DAILY_LIMIT: { status: 429, message: "You reached today's video limit for your plan. It resets at midnight UTC." },
};

// Queues one Character Story video.
export async function POST(req: Request) {
  const auth = await requireChannel();
  if ("error" in auth) return auth.error;
  const parsed = storyOptionsSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !validDuration(parsed.data.format, parsed.data.durationSec)) {
    return NextResponse.json({ error: "Check the form and try again." }, { status: 400 });
  }
  const o = { ...parsed.data, pictures: modernPictures(parsed.data.pictures) };
  const db = createAdminClient();
  // Long videos were removed from the site. Videos already made keep working; new ones are Shorts.
  if (o.format !== "short") return NextResponse.json({ error: "Long videos are not available any more. Pick the Short format." }, { status: 400 });
  if (!auth.profile.isAdmin) {
    if ((await getPlatform()).hidden_categories.includes("Character story")) return NextResponse.json({ error: "This category is not available right now." }, { status: 403 });
    if (auth.profile.lockedCategories.includes("Character story")) return NextResponse.json({ error: "Subscribe to unlock this category.", locked: true }, { status: 403 });
  }

  const { count: modelCount } = await db.from("emotes").select("id", { count: "exact", head: true }).eq("user_id", auth.profile.id).eq("channel_id", auth.channel.id).eq("name", "__model");
  const { count: allCount } = await db.from("emotes").select("id", { count: "exact", head: true }).eq("user_id", auth.profile.id).eq("channel_id", auth.channel.id);
  const { count: partCount } = await db.from("emotes").select("id", { count: "exact", head: true }).eq("user_id", auth.profile.id).eq("channel_id", auth.channel.id).in("name", ["__part_head", "__part_body"]);
  const { count: hiddenCount } = await db.from("emotes").select("id", { count: "exact", head: true }).eq("user_id", auth.profile.id).eq("channel_id", auth.channel.id).like("name", "\\_\\_%");
  if (o.pictures === "wan") {
    if (o.format !== "short") return NextResponse.json({ error: "Real AI video makes Shorts only for now. Pick the Short format." }, { status: 400 });
    if (!modelCount && (partCount ?? 0) < 2) return NextResponse.json({ error: "Real AI video needs your character: the full-body picture, or at least a head and a chest, on the Character tab first." }, { status: 400 });
    const { data: kgRows } = await db.from("api_keys").select("channel_id,incomplete").eq("user_id", auth.profile.id).eq("provider", "kaggle");
    const kgOwn = (kgRows ?? []).find((r) => r.channel_id === auth.channel.id);
    const kgReady = kgOwn ? !kgOwn.incomplete : (kgRows ?? []).some((r) => !r.channel_id && !r.incomplete);
    if (!kgReady) return NextResponse.json({ error: "Real AI video runs on your free Kaggle GPU. Add your Kaggle token in the Kaggle card on the API keys tab first." }, { status: 400 });
  } else if (o.pictures === "animated" || o.pictures === "drawn") {
    if (!modelCount && (partCount ?? 0) < 2) return NextResponse.json({ error: "Upload your full-body model, or at least a head and a chest, on the Character tab first." }, { status: 400 });
  } else if (!allCount || allCount - (hiddenCount ?? 0) <= 0) {
    return NextResponse.json({ error: "Upload at least one emote on the Character tab first." }, { status: 400 });
  }

  const missing = missingKeys(await getKeyStatus(auth.profile.id, auth.channel.id));
  if (missing.length) return NextResponse.json({ error: `Add these first on the API keys tab: ${missing.join(", ")}.`, missing }, { status: 400 });

  const cost = storyCost(o, priceOf((await getPlatform()).credit_prices, "Character story"));
  const { data, error } = await db.rpc("create_story_job", {
    p_user: auth.profile.id,
    p_prompt: o.topic,
    p_category: o.categories.length === 1 ? o.categories[0] : null,
    p_duration: o.durationSec,
    p_cost: cost,
    p_story: o,
    p_channel: auth.channel.id,
  });
  if (error) {
    const known = Object.keys(ERRORS).find((k) => error.message.includes(k));
    if (known) return NextResponse.json({ error: ERRORS[known].message }, { status: ERRORS[known].status });
    if (/create_story_job/.test(error.message)) return NextResponse.json({ error: "Run supabase/update-7-character-story.sql in Supabase first." }, { status: 500 });
    return NextResponse.json({ error: "Could not start the video. Try again." }, { status: 500 });
  }
  // Remember these settings so autopilot can make more videos the same way.
  await db.from("channels").update({ preferences: { ...auth.channel.preferences, lastStory: { ...o, reviewFirst: false } } }).eq("id", auth.channel.id);
  await wakeWorker();
  return NextResponse.json({ id: data, cost });
}
