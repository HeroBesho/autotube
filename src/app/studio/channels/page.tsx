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
    db.from("videos").select("channel_id,status,views,likes,title,created_at").eq("user_id", profile.id).order("created_at", { ascending: false }).limit(2000),
  ]);
  const max = Math.min(3, Number((plan as { max_channels?: number } | null)?.max_channels ?? 1));
  type V = { channel_id: string | null; status: string; views: number | null; likes: number | null; title: string | null; created_at: string };
  const stats = new Map<string, { videos: number; published: number; failed: number; working: number; views: number; likes: number; best: { title: string; views: number } | null; last: string | null }>();
  for (const v of (vids ?? []) as V[]) {
    if (!v.channel_id) continue;
    const s = stats.get(v.channel_id) ?? { videos: 0, published: 0, failed: 0, working: 0, views: 0, likes: 0, best: null, last: null };
    s.videos += 1;
    if (v.status === "published") {
      s.published += 1;
      s.last = s.last ?? v.created_at;
    } else if (v.status === "failed") s.failed += 1;
    else s.working += 1;
    s.views += v.views ?? 0;
    s.likes += v.likes ?? 0;
    if ((v.views ?? 0) > (s.best?.views ?? -1) && v.views) s.best = { title: v.title ?? "Untitled", views: v.views };
    stats.set(v.channel_id, s);
  }
  const rows = channels.map((c) => {
    const s = stats.get(c.id);
    return {
      id: c.id,
      name: c.name,
      niche: c.niche,
      videos: s?.videos ?? 0,
      published: s?.published ?? 0,
      failed: s?.failed ?? 0,
      working: s?.working ?? 0,
      views: s?.views ?? 0,
      likes: s?.likes ?? 0,
      avg: s && s.published ? Math.round(s.views / s.published) : 0,
      best: s?.best ?? null,
      last: s?.last ?? null,
      autopilot: c.autopilot_enabled,
      nextRun: c.autopilot_enabled ? ((c as { next_run_at?: string | null }).next_run_at ?? null) : null,
    };
  });
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-extrabold">Channels</h1>
      <ChannelsManager rows={rows} activeId={active?.id ?? ""} max={max} />
    </div>
  );
}
