import { redirect } from "next/navigation";
import { activePause } from "@/lib/limit";
import Link from "next/link";
import { getActiveChannel, getCurrentProfile } from "@/lib/auth";
import { chosenOptions, OPTION_GROUPS, type OptionKey } from "@/lib/categories";
import { normCat } from "@/lib/categories";
import CategoryOptions from "@/components/CategoryOptions";
import { getPlatform } from "@/lib/platform";
import { createAdminClient } from "@/lib/supabase/admin";
import { getKeyStatus, missingKeys } from "@/lib/keys";
import { ACTIVE_STATUSES, type VideoRow } from "@/lib/video-status";
import InlineAd from "@/components/InlineAd";
import AutoRefresh from "@/components/AutoRefresh";
import AutopilotCard from "@/components/AutopilotCard";
import LibraryList from "@/components/LibraryList";
import PipelineCard from "@/components/PipelineCard";
import StudioForm from "@/components/StudioForm";
import StudioHero from "@/components/StudioHero";

export default async function StudioPage() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/");
  const channel = (await getActiveChannel(profile))!;
  const db = createAdminClient();

  const platform = await getPlatform();
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);

  const [missing, plan, today, activeRes, recentRes] = await Promise.all([
    getKeyStatus(profile.id, channel.id).then(missingKeys),
    db.from("plans").select("name,daily_video_limit").eq("id", profile.plan_id).single(),
    db
      .from("videos")
      .select("id", { count: "exact", head: true })
      .eq("user_id", profile.id)
      .eq("status", "published") // only finished and published videos, not the ones still waiting in the queue
      .gte("created_at", startOfDay.toISOString()),
    db
      .from("videos")
      .select("id,title,prompt,status")
      .eq("user_id", profile.id)
      .eq("channel_id", channel.id)
      .in("status", [...ACTIVE_STATUSES])
      .order("created_at", { ascending: false })
      .limit(1),
    db
      .from("videos")
      .select("id,status,source,title,prompt,category,duration_sec,is_series,youtube_video_id,error,created_at")
      .eq("user_id", profile.id)
      .eq("channel_id", channel.id)
      .order("created_at", { ascending: false })
      .limit(5),
  ]);

  const limit = (plan.data?.daily_video_limit ?? null) as number | null;
  const active = activeRes.data?.[0] ?? null;
  const recent = (recentRes.data ?? []) as VideoRow[];
  const prefs = channel.preferences as Record<string, unknown>;

  // Only categories this person can use get a choice list (hidden ones are left out, locked ones cannot be made anyway).
  const optionGroups = OPTION_GROUPS.filter((g) => profile.isAdmin || (!platform.hidden_categories.includes(g.category) && !profile.lockedCategories.includes(g.category))).map((g) => g.key);
  const chosen = Object.fromEntries(OPTION_GROUPS.map((g) => [g.key, chosenOptions(channel.preferences, g.key)])) as Record<OptionKey, string[]>;

  return (
    <div className="space-y-6">
      {/* While a video is being made, the page refreshes itself every few seconds. */}
      <AutoRefresh active={Boolean(active)} seconds={4} />

      {missing.length > 0 && (
        <div className="rounded-xl border border-tally/40 bg-tally/10 px-5 py-4 text-sm">
          <p className="font-semibold text-tally">Finish setup before your first video</p>
          <p className="mt-1 text-paper/85">
            Still missing: {missing.join(", ")}.{" "}
            <Link href="/studio/keys" className="font-semibold text-tally underline underline-offset-2">
              Add them on the API keys tab
            </Link>
            .
          </p>
        </div>
      )}

      <StudioHero
        planName={plan.data?.name ?? "Free"}
        used={today.count ?? 0}
        limit={limit}
        credits={profile.credits}
        unlimited={profile.unlimited}
        autopilot={channel.autopilot_enabled}
        nextRunAt={profile.next_run_at}
      />

      <PipelineCard video={active} />

      <InlineAd planId={profile.plan_id} offset={2} />

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <StudioForm
          userId={profile.id}
          hiddenCategories={profile.isAdmin ? [] : platform.hidden_categories}
          lockedCategories={profile.lockedCategories}
          prices={platform.credit_prices}
        />
        <div className="space-y-6">
          <CategoryOptions channelId={channel.id} groups={optionGroups} chosen={chosen} />
          <AutopilotCard
            enabled={channel.autopilot_enabled}
            everyHours={channel.autopilot_every_hours}
            topic={typeof prefs.topic === "string" ? prefs.topic : ""}
            category={typeof prefs.category === "string" ? normCat(prefs.category) : ""}
            duration={typeof prefs.duration === "number" ? prefs.duration : 30}
            series={prefs.series === true}
            mode={prefs.autopilotMode === "story" ? "story" : "classic"}
            storyCategories={Array.isArray((prefs.lastStory as { categories?: unknown } | undefined)?.categories) ? ((prefs.lastStory as { categories: string[] }).categories) : []}
            note={prefs.autopilotNote && typeof prefs.autopilotNote === "object" ? (prefs.autopilotNote as { text: string; at: string }) : null}
          />
          <section className="panel p-6">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-display text-xl font-bold tracking-tight">Latest videos</h2>
              <Link href="/studio/library" className="text-sm font-semibold text-tally underline underline-offset-2">
                See all
              </Link>
            </div>
            {recent.length === 0 ? (
              <p className="mt-3 text-sm text-mist">Nothing yet. Press Generate a video to make your first one.</p>
            ) : (
              <div className="mt-2">
                <LibraryList videos={recent} pausedUntil={activePause(profile)} />
              </div>
            )}
          </section>
        </div>
      </div>

      <InlineAd planId={profile.plan_id} offset={3} />
    </div>
  );
}
