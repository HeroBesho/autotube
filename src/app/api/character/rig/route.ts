import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// The points the person tapped on their model: where the shoulder, the hand tip and the neck are (fractions of the picture).
const pt = z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]);
const schema = z.object({ shoulder: pt.optional(), hand: pt.optional(), neck: pt.optional(), armW: z.number().min(0.03).max(0.2).optional() });

export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad points." }, { status: 400 });
  await createAdminClient().from("profiles").update({ preferences: { ...auth.profile.preferences, rig: parsed.data } }).eq("id", auth.profile.id);
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const { rig: _old, ...rest } = (auth.profile.preferences ?? {}) as Record<string, unknown>;
  void _old;
  await createAdminClient().from("profiles").update({ preferences: rest }).eq("id", auth.profile.id);
  return NextResponse.json({ ok: true });
}
