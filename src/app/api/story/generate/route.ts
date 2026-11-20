import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getKeyStatus, missingKeys } from "@/lib/keys";
import { storyCost, storyOptionsSchema, validDuration } from "@/lib/story";
import { wakeWorker } from "@/lib/wake-worker";

const ERRORS: Record<string, { status: number; message: string }> = {
  NO_CREDITS: { status: 402, message: "You are out of credits. Redeem a code or upgrade your plan." },
  DAILY_LIMIT: { status: 429, message: "You reached today's video limit for your plan. It resets at midnight UTC." },
};

// Queues one Character Story video.
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const parsed = storyOptionsSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !validDuration(parsed.data.format, parsed.data.durationSec)) {
    return NextResponse.json({ error: "Check the form and try again." }, { status: 400 });
  }
  const o = parsed.data;
  const db = createAdminClient();

  const { count: modelCount } = await db.from("emotes").select("id", { count: "exact", head: true }).eq("user_id", auth.profile.id).eq("name", "__model");
  const { count: allCount } = await db.from("emotes").select("id", { count: "exact", head: true }).eq("user_id", auth.profile.id);
  const { count: partCount } = await db.from("emotes").select("id", { count: "exact", head: true }).eq("user_id", auth.profile.id).in("name", ["__part_head", "__part_body"]);
  const { count: hiddenCount } = await db.from("emotes").select("id", { count: "exact", head: true }).eq("user_id", auth.profile.id).like("name", "\\_\\_%");
  if (o.pictures === "animated" || o.pictures === "drawn") {
    if (!modelCount && (partCount ?? 0) < 2) return NextResponse.json({ error: "Upload your full-body model, or at least a head and a chest, on the Character tab first." }, { status: 400 });
  } else if (!allCount || allCount - (hiddenCount ?? 0) <= 0) {
    return NextResponse.json({ error: "Upload at least one emote on the Character tab first." }, { status: 400 });
  }

  const missing = missingKeys(await getKeyStatus(auth.profile.id));
  if (missing.length) return NextResponse.json({ error: `Add these first on the API keys tab: ${missing.join(", ")}.`, missing }, { status: 400 });

  const cost = storyCost(o);
  const { data, error } = await db.rpc("create_story_job", {
    p_user: auth.profile.id,
    p_prompt: o.topic,
    p_category: o.categories.length === 1 ? o.categories[0] : null,
    p_duration: o.durationSec,
    p_cost: cost,
    p_story: o,
  });
  if (error) {
    const known = Object.keys(ERRORS).find((k) => error.message.includes(k));
    if (known) return NextResponse.json({ error: ERRORS[known].message }, { status: ERRORS[known].status });
    if (/create_story_job/.test(error.message)) return NextResponse.json({ error: "Run supabase/update-7-character-story.sql in Supabase first." }, { status: 500 });
    return NextResponse.json({ error: "Could not start the video. Try again." }, { status: 500 });
  }
  // Remember these settings so autopilot can make more videos the same way.
  await db.from("profiles").update({ preferences: { ...auth.profile.preferences, lastStory: o } }).eq("id", auth.profile.id);
  await wakeWorker();
  return NextResponse.json({ id: data, cost });
}
