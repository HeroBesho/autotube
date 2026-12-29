import { NextResponse } from "next/server";
import { z } from "zod";
import { requireChannel } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeCategory } from "@/lib/categories";
import { CATEGORIES } from "@/lib/credits";
import { SHORT_GROUPS } from "@/lib/story";
import { getKeyStatus, missingKeys } from "@/lib/keys";
import { wakeWorker } from "@/lib/wake-worker";

const schema = z.object({
  enabled: z.boolean(),
  everyHours: z.number().int().min(1).max(168),
  topic: z.string().trim().max(200).optional(),
  category: z.preprocess(normalizeCategory, z.enum(CATEGORIES)).optional(),
  duration: z.union([z.literal(15), z.literal(30), z.literal(60)]).optional(),
  series: z.boolean().optional(),
  mode: z.enum(["classic", "story"]).optional(),
  storyCategories: z.array(z.string().max(80)).max(400).optional(),
});

// Turns the "runs by itself" mode on or off and stores its preferences.
export async function POST(req: Request) {
  const auth = await requireChannel();
  if ("error" in auth) return auth.error;
  const { profile, channel } = auth;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the settings and try again." }, { status: 400 });
  const s = parsed.data;

  if (s.enabled) {
    const missing = missingKeys(await getKeyStatus(profile.id, channel.id));
    if (missing.length) {
      return NextResponse.json(
        { error: `Add these first on the API keys tab: ${missing.join(", ")}.` },
        { status: 400 }
      );
    }
  }

  if (s.enabled && s.mode === "story" && !channel.preferences.lastStory) {
    return NextResponse.json({ error: "Make one Character Story video first. Autopilot then repeats the same settings." }, { status: 400 });
  }

  // categories ticked on the autopilot card replace the ones saved with the last Story video (only names that exist)
  const known = new Set(SHORT_GROUPS.flatMap((g) => g.items));
  const last = channel.preferences.lastStory as Record<string, unknown> | undefined;
  const lastStory = s.mode === "story" && last && s.storyCategories ? { ...last, categories: s.storyCategories.filter((c) => known.has(c)) } : last;

  const prefs = {
    ...channel.preferences,
    ...(lastStory ? { lastStory } : {}),
    autopilotMode: s.mode ?? "classic",
    autopilotNote: null,
    topic: s.topic ?? "",
    category: s.category ?? null,
    duration: s.duration ?? 30,
    series: s.series ?? false,
  };

  const { error } = await createAdminClient()
    .from("channels")
    .update({
      autopilot_enabled: s.enabled,
      autopilot_every_hours: s.everyHours,
      next_run_at: s.enabled ? new Date().toISOString() : null,
      preferences: prefs,
    })
    .eq("id", channel.id)
    .eq("owner_id", profile.id);

  if (error) return NextResponse.json({ error: "Could not save the settings." }, { status: 500 });
  // Start the worker now, so the first video does not wait for the next hourly run.
  const woke = s.enabled ? await wakeWorker() : false;
  return NextResponse.json({ ok: true, woke });
}
