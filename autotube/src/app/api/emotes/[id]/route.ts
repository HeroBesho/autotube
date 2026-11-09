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

// Replaces the picture of an emote (used by the "Clean up" button).
export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const form = await req.formData().catch(() => null);
  const file = form?.get("image");
  if (!(file instanceof File) || file.type !== "image/png" || file.size > 2 * 1024 * 1024) return NextResponse.json({ error: "The emote must be a PNG under 2 MB." }, { status: 400 });
  const db = createAdminClient();
  const { data } = await db.from("emotes").select("path").eq("id", params.id).eq("user_id", auth.profile.id).maybeSingle();
  if (!data) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const up = await db.storage.from("characters").upload(data.path as string, Buffer.from(await file.arrayBuffer()), { contentType: "image/png", upsert: true, cacheControl: "0" });
  if (up.error) return NextResponse.json({ error: "Could not save the image." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
