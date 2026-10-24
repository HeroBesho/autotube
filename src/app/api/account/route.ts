import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// Deletes the account and everything saved with it. Needs the word DELETE as confirmation.
export async function DELETE(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;

  const parsed = z.object({ confirm: z.literal("DELETE") }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Type DELETE to confirm." }, { status: 400 });
  if (auth.profile.isAdmin) return NextResponse.json({ error: "The owner account cannot be deleted here." }, { status: 400 });

  const { error } = await createAdminClient().auth.admin.deleteUser(auth.profile.id);
  if (error) return NextResponse.json({ error: "Could not delete the account. Try again." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
