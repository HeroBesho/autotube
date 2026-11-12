import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

const schema = z.object({ id: z.string().uuid(), action: z.enum(["fixed", "reopen", "delete"]) });

export async function POST(req: Request) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const db = createAdminClient();
  const { id, action } = parsed.data;
  if (action === "delete") await db.from("feedback").delete().eq("id", id);
  else await db.from("feedback").update({ status: action === "fixed" ? "fixed" : "open" }).eq("id", id);
  return NextResponse.json({ ok: true });
}
