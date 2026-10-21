import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { TERMS_VERSION } from "@/lib/brand";

export type Profile = {
  id: string;
  email: string;
  role: "user" | "admin";
  plan_id: string;
  credits: number;
  autopilot_enabled: boolean;
  autopilot_every_hours: number;
  next_run_at: string | null;
  preferences: Record<string, unknown>;
  created_at: string;
  terms_accepted_at?: string | null;
  terms_version?: string | null;
  /** True only for the owner account (see ADMIN_EMAIL). Never trust the `role` column for access. */
  isAdmin: boolean;
};

// The admin area belongs to one account: the one whose VERIFIED email equals ADMIN_EMAIL.
// If ADMIN_EMAIL is not set, nobody is an admin (fail closed).
function isOwner(email: string | undefined | null, confirmedAt: string | undefined | null): boolean {
  const owner = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  return Boolean(owner && email && confirmedAt && email.trim().toLowerCase() === owner);
}

// True when the person has accepted the current Terms and Privacy Policy.
// If the database has not been updated with the terms columns yet, nothing is blocked.
export function hasAcceptedTerms(p: Profile): boolean {
  if (!("terms_accepted_at" in p)) return true;
  return Boolean(p.terms_accepted_at && p.terms_version === TERMS_VERSION);
}

// Returns the signed-in user and their profile, or null.
export async function getCurrentProfile(): Promise<Profile | null> {
  const supabase = createClient();
  // getUser() asks Supabase to validate the session, so the email fields below can be trusted.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await createAdminClient().from("profiles").select("*").eq("id", user.id).single();
  if (!data) return null;

  return {
    ...(data as Omit<Profile, "isAdmin">),
    isAdmin: isOwner(user.email, user.email_confirmed_at),
  };
}

// For API routes. Returns the profile, or a ready-made error response.
export async function requireUser(): Promise<{ profile: Profile } | { error: NextResponse }> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: NextResponse.json({ error: "Sign in first." }, { status: 401 }) };
  if (!hasAcceptedTerms(profile)) {
    return { error: NextResponse.json({ error: "Please accept the Terms and Privacy Policy first." }, { status: 403 }) };
  }
  return { profile };
}

// Every admin action goes through this check on the server. Everyone else gets a plain 404.
export async function requireAdmin(): Promise<{ profile: Profile } | { error: NextResponse }> {
  const res = await requireUser();
  if ("error" in res) return res;
  if (!res.profile.isAdmin) {
    return { error: NextResponse.json({ error: "Not found." }, { status: 404 }) };
  }
  return res;
}
