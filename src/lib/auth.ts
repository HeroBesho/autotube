import { cache } from "react";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { redirect } from "next/navigation";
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
  /** From the person's plan (admin panel). */
  unlimited: boolean;
  /** Tabs this plan does not include: shown locked (chains), never deleted. */
  hiddenTabs: string[];
  /** Cards and categories this plan does not include: shown locked. */
  lockedCategories: string[];
  lockedApiCards: string[];
  /** Tabs the owner hid for everyone (the owner still sees them). */
  siteHiddenTabs: string[];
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
export const getCurrentProfile = cache(async function getCurrentProfile(): Promise<Profile | null> {
  const supabase = createClient();
  // getUser() asks Supabase to validate the session, so the email fields below can be trusted.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const db = createAdminClient();
  // Tops credits up when a new day has started. Before the database update is run this simply does nothing.
  await Promise.resolve(db.rpc("refresh_credits", { p_user: user.id })).catch(() => undefined);
  const { data } = await db.from("profiles").select("*").eq("id", user.id).single();
  if (!data) return null;
  const { data: plan } = await db.from("plans").select("*").eq("id", (data as { plan_id: string }).plan_id).maybeSingle();
  const planRow = (plan ?? {}) as { unlimited_credits?: boolean; hidden_tabs?: string[] | null; locked_categories?: string[] | null; locked_api_cards?: string[] | null };
  const { data: site } = await db.from("site_settings").select("hidden_tabs").eq("id", 1).maybeSingle();
  const isAdmin = isOwner(user.email, user.email_confirmed_at);

  return {
    ...(data as Omit<Profile, "isAdmin" | "unlimited" | "hiddenTabs" | "lockedCategories" | "lockedApiCards" | "siteHiddenTabs">),
    unlimited: Boolean(planRow.unlimited_credits),
    hiddenTabs: isAdmin ? [] : Array.isArray(planRow.hidden_tabs) ? planRow.hidden_tabs : [],
    lockedCategories: isAdmin ? [] : Array.isArray(planRow.locked_categories) ? planRow.locked_categories : [],
    lockedApiCards: isAdmin ? [] : Array.isArray(planRow.locked_api_cards) ? planRow.locked_api_cards : [],
    siteHiddenTabs: isAdmin ? [] : Array.isArray((site as { hidden_tabs?: string[] } | null)?.hidden_tabs) ? ((site as { hidden_tabs: string[] }).hidden_tabs) : [],
    isAdmin,
  };
});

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

// Tabs an admin can hide per plan. "Studio" (the home tab) and Admin are never hidden.
export const HIDEABLE_TABS = [
  { id: "story", label: "Story" },
  { id: "character", label: "Character" },
  { id: "training", label: "Training" },
  { id: "library", label: "Library" },
  { id: "upload", label: "Upload" },
  { id: "keys", label: "API keys" },
  { id: "plan", label: "Plan" },
  { id: "settings", label: "Settings" },
] as const;

// Call at the top of a studio page. A tab hidden for the person's plan sends them back to the main page.
export function tabAllowed(profile: Profile, tab: string): boolean {
  return !profile.hiddenTabs.includes(tab) && !profile.siteHiddenTabs.includes(tab);
}

// Call at the top of a studio page. A tab the owner hid for everyone goes back to the main page.
// A tab the person's plan does not include goes to the Plan tab with a "subscribe to unlock" notice.
export function gateTab(profile: Profile, tab: string): void {
  if (profile.siteHiddenTabs.includes(tab)) redirect("/studio");
  if (tab !== "plan" && profile.hiddenTabs.includes(tab)) redirect(`/studio/plan?locked=${tab}`);
}

// ------------------------------------------------------------------ channels
export type Channel = {
  id: string;
  owner_id: string;
  name: string;
  niche: string | null;
  description: string | null;
  audience: string | null;
  language: string | null;
  logo_url: string | null;
  autopilot_enabled: boolean;
  autopilot_every_hours: number;
  next_run_at: string | null;
  approval: "auto" | "manual";
  preferences: Record<string, unknown>;
  created_at: string;
};

export const CHANNEL_COOKIE = "ch";

// All of this person's channels, oldest first (Channel 1 first).
export const getMyChannels = cache(async function getMyChannels(ownerId: string): Promise<Channel[]> {
  const { data } = await createAdminClient().from("channels").select("*").eq("owner_id", ownerId).order("created_at", { ascending: true });
  return (data ?? []) as Channel[];
});

// The channel the person is working in: the one in their cookie if it is really theirs, otherwise their first one.
// Always checked against the owner, so a forged cookie can never open someone else's channel.
export async function getActiveChannel(profile: Profile): Promise<Channel | null> {
  const list = await getMyChannels(profile.id);
  if (!list.length) return null;
  const wanted = cookies().get(CHANNEL_COOKIE)?.value;
  return list.find((c) => c.id === wanted) ?? list[0];
}

// For API routes that work inside one channel.
export async function requireChannel(): Promise<{ profile: Profile; channel: Channel } | { error: NextResponse }> {
  const res = await requireUser();
  if ("error" in res) return res;
  const channel = await getActiveChannel(res.profile);
  if (!channel) return { error: NextResponse.json({ error: "You have no channel yet." }, { status: 400 }) };
  return { profile: res.profile, channel };
}
