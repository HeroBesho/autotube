import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { requireChannel } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { chosenOptions, OPTION_GROUPS, normalizeCategory } from "@/lib/categories";
import { CATEGORIES, costFor } from "@/lib/credits";
import { getKeyStatus, missingKeys } from "@/lib/keys";
import { wakeWorker } from "@/lib/wake-worker";
import { getPlatform } from "@/lib/platform";
import { priceOf } from "@/lib/platform-registry";

const schema = z.object({
  prompt: z.string().trim().max(600).optional(),
  category: z.preprocess(normalizeCategory, z.enum(CATEGORIES)).optional(),
  duration: z.union([z.literal(15), z.literal(30), z.literal(60)]).optional(),
  isSeries: z.boolean().optional(),
  thumbnailUrl: z.string().url().max(600).optional(),
});

const ERRORS: Record<string, { status: number; message: string }> = {
  NO_CREDITS: { status: 402, message: "You are out of credits. Redeem a code or upgrade your plan." },
  DAILY_LIMIT: { status: 429, message: "You reached today's video limit for your plan. It resets at midnight UTC." },
};

// Queues one video. Every field is optional; missing ones are chosen automatically.
export async function POST(req: Request) {
  const auth = await requireChannel();
  if ("error" in auth) return auth.error;
  const { profile, channel } = auth;

  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Check the form and try again." }, { status: 400 });
  const input = parsed.data;

  // Thumbnails must come from this project's own storage.
  if (input.thumbnailUrl && !input.thumbnailUrl.startsWith(process.env.NEXT_PUBLIC_SUPABASE_URL!)) {
    return NextResponse.json({ error: "Upload the thumbnail with the form." }, { status: 400 });
  }

  const missing = missingKeys(await getKeyStatus(profile.id, channel.id));
  if (missing.length) {
    return NextResponse.json(
      { error: `Add these first on the API keys tab: ${missing.join(", ")}.`, missing },
      { status: 400 }
    );
  }

  // A category the owner hid is closed for everyone but the owner. A category the plan does not include asks for a subscription.
  if (input.category && !profile.isAdmin) {
    if ((await getPlatform()).hidden_categories.includes(input.category)) return NextResponse.json({ error: "This category is not available right now." }, { status: 403 });
    if (profile.lockedCategories.includes(input.category)) return NextResponse.json({ error: "Subscribe to unlock this category.", locked: true }, { status: 403 });
  }
  // A category with choice lists needs at least one choice ticked for this channel.
  const group = OPTION_GROUPS.find((g) => g.category === input.category);
  if (group && chosenOptions(channel.preferences, group.key).length === 0) {
    return NextResponse.json({ error: `Tick at least one ${group.title.toLowerCase()} option for this channel first (Studio tab, What this channel makes).` }, { status: 400 });
  }
  const duration = input.duration ?? 30;
  const cost = costFor(duration, priceOf((await getPlatform()).credit_prices, input.category ?? null));
  const { data, error } = await createAdminClient().rpc("create_video_job", {
    p_user: profile.id,
    p_source: "manual",
    p_prompt: input.prompt ?? "",
    p_category: input.category ?? null,
    p_duration: duration,
    p_is_series: input.isSeries ?? false,
    p_series_id: input.isSeries ? randomUUID() : null,
    p_thumbnail: input.thumbnailUrl ?? null,
    p_cost: cost,
    p_channel: channel.id,
  });

  if (error) {
    const known = Object.keys(ERRORS).find((k) => error.message.includes(k));
    if (known) return NextResponse.json({ error: ERRORS[known].message }, { status: ERRORS[known].status });
    return NextResponse.json({ error: "Could not start the video. Try again." }, { status: 500 });
  }

  await wakeWorker();
  return NextResponse.json({ id: data, cost });
}
