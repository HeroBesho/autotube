import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

const schema = z.object({
  area: z.string().trim().min(1).max(30),
  verdict: z.enum(["right", "wrong"]),
  itemRef: z.string().trim().max(80).optional(),
  prompt: z.string().trim().max(400).optional(),
  note: z.string().trim().max(600).optional(),
  payload: z.unknown().optional(),
});

// The Right and Wrong buttons. Wrong ones land on the admin tab's Fix list.
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad feedback." }, { status: 400 });
  const d = parsed.data;
  // A payload that is too big is dropped instead of cut in the middle (a cut-off JSON text cannot be read back).
  let payload: unknown = null;
  try {
    const text = d.payload === undefined ? "" : JSON.stringify(d.payload) ?? "";
    if (text && text.length <= 60000) payload = JSON.parse(text);
  } catch {
    payload = null;
  }
  const { error } = await createAdminClient().from("feedback").insert({
    user_id: auth.profile.id, user_email: auth.profile.email, area: d.area, verdict: d.verdict, item_ref: d.itemRef ?? null, prompt: d.prompt ?? null, note: d.note ?? null, payload,
  });
  if (error) return NextResponse.json({ error: "Could not save. Did you run update-11-training.sql in Supabase?" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
