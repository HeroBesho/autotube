import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const db = createAdminClient();
  const { data } = await db.from("backgrounds").select("path").eq("id", params.id).eq("user_id", auth.profile.id).maybeSingle();
  if (!data) return NextResponse.json({ error: "Not found." }, { status: 404 });
  await db.storage.from("characters").remove([data.path as string]).catch(() => undefined);
  await db.from("backgrounds").delete().eq("id", params.id).eq("user_id", auth.profile.id);
  return NextResponse.json({ ok: true });
}
