import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const db = createAdminClient();
  const { data } = await db.from("emotes").select("path").eq("id", params.id).eq("user_id", auth.profile.id).maybeSingle();
  if (!data) return NextResponse.json({ error: "Not found." }, { status: 404 });
  await db.storage.from("characters").remove([data.path as string]).catch(() => undefined);
  await db.from("emotes").delete().eq("id", params.id).eq("user_id", auth.profile.id);
  return NextResponse.json({ ok: true });
}

// Changes the note on when an emote should be used.
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const body = (await req.json().catch(() => ({}))) as { description?: string };
  const description = String(body.description ?? "").replace(/[<>]/g, "").trim().slice(0, 160);
  const { error } = await createAdminClient().from("emotes").update({ description: description || null }).eq("id", params.id).eq("user_id", auth.profile.id);
  if (error) return NextResponse.json({ error: "Run supabase/update-8-emote-descriptions.sql in Supabase first." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
