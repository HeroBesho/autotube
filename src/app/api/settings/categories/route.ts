import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { cleanCustomCategories } from "@/lib/story";

// Saves the person's own categories (and the things inside them) so they show up in the story form any time.
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const body = await req.json().catch(() => null);
  const customCategories = cleanCustomCategories(body?.customCategories);
  const prefs = { ...auth.profile.preferences, customCategories };
  const { error } = await createAdminClient().from("profiles").update({ preferences: prefs }).eq("id", auth.profile.id);
  if (error) return NextResponse.json({ error: "Could not save your categories." }, { status: 500 });
  return NextResponse.json({ ok: true, customCategories });
}
