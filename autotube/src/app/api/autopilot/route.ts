import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { CATEGORIES } from "@/lib/credits";
import { getKeyStatus, missingKeys } from "@/lib/keys";

const schema = z.object({
  enabled: z.boolean(),
  everyHours: z.number().int().min(1).max(168),
  topic: z.string().trim().max(200).optional(),
  category: z.enum(CATEGORIES).optional(),
  duration: z.union([z.literal(15), z.literal(30), z.literal(60)]).optional(),
  series: z.boolean().optional(),
});

// Turns the "runs by itself" mode on or off and stores its preferences.
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const { profile } = auth;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the settings and try again." }, { status: 400 });
  const s = parsed.data;

  if (s.enabled) {
    const missing = missingKeys(await getKeyStatus(profile.id));
    if (missing.length) {
      return NextResponse.json(
        { error: `Add these first on the API keys tab: ${missing.join(", ")}.` },
        { status: 400 }
      );
    }
  }

  const prefs = {
    ...profile.preferences,
    topic: s.topic ?? "",
    category: s.category ?? null,
    duration: s.duration ?? 30,
    series: s.series ?? false,
  };

  const { error } = await createAdminClient()
    .from("profiles")
    .update({
      autopilot_enabled: s.enabled,
      autopilot_every_hours: s.everyHours,
      next_run_at: s.enabled ? new Date().toISOString() : null,
      preferences: prefs,
    })
    .eq("id", profile.id);

  if (error) return NextResponse.json({ error: "Could not save the settings." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
