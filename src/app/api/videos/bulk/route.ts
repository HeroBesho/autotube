import { NextResponse } from "next/server";
import { requireChannel } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// Discard all: every video of this channel that is still waiting in the queue is taken out and its credits are returned.
// Delete all: every failed or blocked video of this channel is removed from the library.
// Published videos are never touched here (delete those one by one from the menu). The copy on YouTube is never touched.
export async function POST(req: Request) {
  const auth = await requireChannel();
  if ("error" in auth) return auth.error;
  const db = createAdminClient();
  const body = (await req.json().catch(() => ({}))) as { action?: string };

  if (body.action === "delete") {
    const { data, error } = await db
      .from("videos")
      .delete()
      .eq("user_id", auth.profile.id)
      .eq("channel_id", auth.channel.id)
      .in("status", ["failed", "blocked"])
      .select("id");
    if (error) return NextResponse.json({ error: "Could not delete the videos." }, { status: 500 });
    return NextResponse.json({ ok: true, count: data?.length ?? 0 });
  }

  if (body.action === "discard") {
    const { data: waiting } = await db
      .from("videos")
      .select("id")
      .eq("user_id", auth.profile.id)
      .eq("channel_id", auth.channel.id)
      .eq("status", "queued")
      .limit(300);
    const ids = (waiting ?? []).map((v) => v.id as string);
    let count = 0;
    // a few at a time, so a long queue is done in seconds
    for (let i = 0; i < ids.length; i += 8) {
      await Promise.all(
        ids.slice(i, i + 8).map(async (id) => {
          // taking the video out of the queue first means the worker can no longer pick it up
          const { data } = await db
            .from("videos")
            .update({ status: "writing", updated_at: new Date().toISOString() })
            .eq("id", id)
            .eq("user_id", auth.profile.id)
            .eq("status", "queued")
            .select("id");
          if (!data?.length) return;
          await db.rpc("fail_video", { p_video: id, p_status: "failed", p_error: "You discarded this video. Your credits were returned." });
          count++;
        })
      );
    }
    return NextResponse.json({ ok: true, count, skipped: ids.length - count });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
