import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// Owner only: ask the worker to add the missing sounds to the library. The worker does the work the next time it runs.
export async function POST() {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  const db = createAdminClient();
  const { error } = await db.from("site_settings").update({ sound_build_requested_at: new Date().toISOString() }).eq("id", 1);
  if (error) return NextResponse.json({ error: "Could not ask for a build. Has update-24-sound-library.sql been run?" }, { status: 503 });
  return NextResponse.json({ ok: true });
}
