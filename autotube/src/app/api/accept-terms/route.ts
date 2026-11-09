import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { TERMS_VERSION } from "@/lib/brand";

// Records that the signed-in person accepted the current Terms and Privacy Policy.
export async function POST() {
  const profile = await getCurrentProfile();
  if (!profile) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const { error } = await createAdminClient()
    .from("profiles")
    .update({ terms_accepted_at: new Date().toISOString(), terms_version: TERMS_VERSION })
    .eq("id", profile.id);
  if (error) return NextResponse.json({ error: "Could not save. Please try again." }, { status: 500 });

  return NextResponse.json({ ok: true });
}
