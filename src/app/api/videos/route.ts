import { NextResponse } from "next/server";
import { requireChannel } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// Clears every finished video from the library (published, failed and blocked ones).
export async function DELETE() {
  const auth = await requireChannel();
  if ("error" in auth) return auth.error;
  await createAdminClient()
    .from("videos")
    .delete()
    .eq("user_id", auth.profile.id)
    .eq("channel_id", auth.channel.id)
    .in("status", ["published", "failed", "blocked"]);
  return NextResponse.json({ ok: true });
}
