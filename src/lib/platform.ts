import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_PLATFORM, type PlatformSettings } from "@/lib/platform-registry";

// The owner's site-wide settings. If the table is missing the site simply behaves as it did before.
export const getPlatform = cache(async function getPlatform(): Promise<PlatformSettings> {
  try {
    const { data } = await createAdminClient().from("site_settings").select("max_channels,hidden_categories,hidden_tabs,hidden_api_cards,credit_prices").eq("id", 1).maybeSingle();
    if (!data) return DEFAULT_PLATFORM;
    const d = data as Partial<PlatformSettings>;
    return {
      max_channels: Math.max(1, Number(d.max_channels ?? DEFAULT_PLATFORM.max_channels)),
      hidden_categories: d.hidden_categories ?? [],
      hidden_tabs: d.hidden_tabs ?? [],
      hidden_api_cards: d.hidden_api_cards ?? [],
      credit_prices: (d.credit_prices ?? {}) as Record<string, number>,
    };
  } catch {
    return DEFAULT_PLATFORM;
  }
});

/** How many channels this person can have: their plan's number, never more than the site-wide maximum. */
export async function channelLimit(planId: string, isAdmin = false): Promise<number> {
  const db = createAdminClient();
  const [platform, { data: plan }] = await Promise.all([getPlatform(), db.from("plans").select("max_channels").eq("id", planId).maybeSingle()]);
  const own = Number((plan as { max_channels?: number } | null)?.max_channels ?? 1);
  return Math.max(1, Math.min(isAdmin ? platform.max_channels : own, platform.max_channels));
}
