import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

const DONE = ["published", "failed", "blocked"];

// Removes one finished video from the library. The copy on YouTube is not touched.
export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;

  const { data } = await createAdminClient()
    .from("videos")
    .delete()
    .eq("id", params.id)
    .eq("user_id", auth.profile.id)
    .in("status", DONE)
    .select("id");
  if (!data?.length) {
    return NextResponse.json({ error: "Only finished videos can be deleted. Discard it first if it is still waiting." }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}

// Discards a video that is still waiting in the queue and returns its credits.
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const db = createAdminClient();

  // Taking the video out of the queue first means the worker can no longer pick it up.
  const { data } = await db
    .from("videos")
    .update({ status: "writing", updated_at: new Date().toISOString() })
    .eq("id", params.id)
    .eq("user_id", auth.profile.id)
    .eq("status", "queued")
    .select("id");
  if (!data?.length) {
    return NextResponse.json({ error: "This video has already started, so it can no longer be discarded." }, { status: 400 });
  }

  await db.rpc("fail_video", {
    p_video: params.id,
    p_status: "failed",
    p_error: "You discarded this video. Your credits were returned.",
  });
  return NextResponse.json({ ok: true });
}
