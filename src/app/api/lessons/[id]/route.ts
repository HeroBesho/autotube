import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// Removes one saved lesson.
export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  await createAdminClient().from("lessons").delete().eq("id", params.id).eq("user_id", auth.profile.id);
  return NextResponse.json({ ok: true });
}
