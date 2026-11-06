import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// Clears every finished video from the library (published, failed and blocked ones).
export async function DELETE() {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  await createAdminClient()
    .from("videos")
    .delete()
    .eq("user_id", auth.profile.id)
    .in("status", ["published", "failed", "blocked"]);
  return NextResponse.json({ ok: true });
}
