import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { costFor } from "@/lib/credits";
import { wakeWorker } from "@/lib/wake-worker";
import { getPlatform } from "@/lib/platform";
import { priceKeyFor, priceOf } from "@/lib/platform-registry";

// Puts a failed video back in the queue. The worker continues from the saved script or finished render.
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const db = createAdminClient();

  const { data: video } = await db
    .from("videos")
    .select("duration_sec,status,category,story")
    .eq("id", params.id)
    .eq("user_id", auth.profile.id)
    .maybeSingle();
  if (!video || video.status !== "failed") {
    return NextResponse.json({ error: "Only failed videos can be retried." }, { status: 400 });
  }

  const { error } = await db.rpc("retry_video", {
    p_video: params.id,
    p_user: auth.profile.id,
    p_cost: costFor(Number(video.duration_sec), priceOf((await getPlatform()).credit_prices, priceKeyFor(video.category as string | null, Boolean(video.story)))),
  });
  if (error) {
    const m = error.message;
    if (m.includes("NO_CREDITS")) return NextResponse.json({ error: "You do not have enough credits to retry this video." }, { status: 402 });
    if (m.includes("DAILY_LIMIT")) return NextResponse.json({ error: "You reached today's video limit. Try again tomorrow." }, { status: 429 });
    if (m.includes("NOT_RETRYABLE")) return NextResponse.json({ error: "Only failed videos can be retried." }, { status: 400 });
    return NextResponse.json({ error: "Retry is not set up yet. Run update-6-retry.sql in Supabase." }, { status: 500 });
  }
  await wakeWorker();
  return NextResponse.json({ ok: true });
}
