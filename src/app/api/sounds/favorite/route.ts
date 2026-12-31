import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

const body = z.object({ id: z.string().uuid(), on: z.boolean() });

export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const db = createAdminClient();
  if (p.data.on) {
    const { data: exists } = await db.from("sound_library").select("id").eq("id", p.data.id).eq("active", true).maybeSingle();
    if (!exists) return NextResponse.json({ error: "Not found." }, { status: 404 });
    const { error } = await db.from("sound_favorites").upsert({ user_id: auth.profile.id, sound_id: p.data.id }, { onConflict: "user_id,sound_id" });
    if (error) return NextResponse.json({ error: "Could not save." }, { status: 500 });
  } else {
    await db.from("sound_favorites").delete().eq("user_id", auth.profile.id).eq("sound_id", p.data.id);
  }
  return NextResponse.json({ ok: true });
}
