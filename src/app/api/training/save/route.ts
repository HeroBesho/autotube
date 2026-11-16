import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { cleanName, cleanShapes } from "@/lib/drawing";
import { imagePath } from "@/lib/art-ai";

const schema = z.object({ name: z.string().trim().min(1).max(40), prompt: z.string().trim().max(300).optional(), shapes: z.array(z.record(z.unknown())).min(3).max(140) });

// "Right": the drawing is kept and the AI can use it in videos by its name.
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad drawing." }, { status: 400 });
  const name = cleanName(parsed.data.name);
  const shapes = cleanShapes(parsed.data.shapes);
  if (!name || shapes.length < 3) return NextResponse.json({ error: "Give it a name using letters and numbers." }, { status: 400 });
  const db = createAdminClient();
  const { count } = await db.from("drawings").select("id", { count: "exact", head: true }).eq("user_id", auth.profile.id);
  if ((count ?? 0) >= 150) return NextResponse.json({ error: "You have 150 saved drawings. Delete some first." }, { status: 400 });
  const { error } = await db.from("drawings").upsert({ user_id: auth.profile.id, name, prompt: parsed.data.prompt ?? null, shapes }, { onConflict: "user_id,name" });
  if (error) return NextResponse.json({ error: "Could not save. Did you run update-11-training.sql in Supabase?" }, { status: 500 });
  return NextResponse.json({ ok: true, name });
}

export async function DELETE(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Bad id." }, { status: 400 });
  const db = createAdminClient();
  const { data: row } = await db.from("drawings").select("shapes").eq("id", id).eq("user_id", auth.profile.id).maybeSingle();
  await db.from("drawings").delete().eq("id", id).eq("user_id", auth.profile.id);
  const file = imagePath(row?.shapes, auth.profile.id);
  if (file) await db.storage.from("characters").remove([file]).catch(() => undefined);
  return NextResponse.json({ ok: true });
}
