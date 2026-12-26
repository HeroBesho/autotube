import { NextResponse } from "next/server";
import { requireChannel } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { costFor } from "@/lib/credits";
import { wakeWorker } from "@/lib/wake-worker";
import { getPlatform } from "@/lib/platform";
import { priceKeyFor, priceOf } from "@/lib/platform-registry";

// Puts every failed video of this person back in the queue (each continues from its saved script or finished render).
export async function POST() {
  const auth = await requireChannel();
  if ("error" in auth) return auth.error;
  const db = createAdminClient();

  const { data: failed } = await db
    .from("videos")
    .select("id,duration_sec,category,story")
    .eq("user_id", auth.profile.id)
    .eq("channel_id", auth.channel.id)
    .eq("status", "failed")
    .order("created_at", { ascending: true })
    .limit(30);
  if (!failed?.length) return NextResponse.json({ error: "There are no failed videos." }, { status: 400 });

  const prices = (await getPlatform()).credit_prices;
  let queued = 0;
  let stopped = "";
  for (const v of failed) {
    const { error } = await db.rpc("retry_video", { p_video: v.id, p_user: auth.profile.id, p_cost: costFor(Number(v.duration_sec), priceOf(prices, priceKeyFor(v.category as string | null, Boolean(v.story)))) });
    if (!error) {
      queued++;
      continue;
    }
    const m = error.message;
    if (m.includes("NO_CREDITS")) { stopped = "You ran out of credits."; break; }
    if (m.includes("DAILY_LIMIT")) { stopped = "You reached today's video limit."; break; }
    if (m.includes("NOT_RETRYABLE")) continue;
    stopped = "Retry is not set up yet. Run update-6-retry.sql in Supabase.";
    break;
  }
  if (queued) await wakeWorker();
  if (!queued) return NextResponse.json({ error: stopped || "Nothing could be retried." }, { status: 400 });
  return NextResponse.json({ ok: true, queued, total: failed.length, note: stopped });
}
