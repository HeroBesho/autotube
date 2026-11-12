import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { storyOptionsSchema } from "@/lib/story";

// Remembers the choices on the Story tab so they are there next time. Only known fields are kept.
const schema = storyOptionsSchema.omit({ topic: true }).partial();

export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad settings." }, { status: 400 });
  await createAdminClient()
    .from("profiles")
    .update({ preferences: { ...auth.profile.preferences, storyDefaults: parsed.data } })
    .eq("id", auth.profile.id);
  return NextResponse.json({ ok: true });
}
