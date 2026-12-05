import { redirect } from "next/navigation";
import { getActiveChannel, getCurrentProfile, getMyChannels } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import ChannelsManager from "@/components/ChannelsManager";

export const dynamic = "force-dynamic";

export default async function ChannelsPage() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/");
  const active = await getActiveChannel(profile);
  const channels = await getMyChannels(profile.id);
  const db = createAdminClient();
  const [{ data: plan }, { data: vids }] = await Promise.all([
    db.from("plans").select("max_channels").eq("id", profile.plan_id).maybeSingle(),
    db.from("videos").select("channel_id,views").eq("user_id", profile.id),
  ]);
  const max = Math.min(3, Number((plan as { max_channels?: number } | null)?.max_channels ?? 1));
  const stats = new Map<string, { videos: number; views: number }>();
  for (const v of (vids ?? []) as { channel_id: string | null; views: number | null }[]) {
    if (!v.channel_id) continue;
    const s = stats.get(v.channel_id) ?? { videos: 0, views: 0 };
    s.videos += 1;
    s.views += v.views ?? 0;
    stats.set(v.channel_id, s);
  }
  const rows = channels.map((c) => ({
    id: c.id,
    name: c.name,
    niche: c.niche,
    videos: stats.get(c.id)?.videos ?? 0,
    views: stats.get(c.id)?.views ?? 0,
    autopilot: c.autopilot_enabled,
  }));
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-extrabold">Channels</h1>
      <ChannelsManager rows={rows} activeId={active?.id ?? ""} max={max} />
    </div>
  );
}
