import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentProfile, tabAllowed } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { ACTIVE_STATUSES, type VideoRow } from "@/lib/video-status";
import AutoRefresh from "@/components/AutoRefresh";
import InlineAd from "@/components/InlineAd";
import LibraryList from "@/components/LibraryList";

export default async function LibraryPage() {
  const profile = (await getCurrentProfile())!;
  if (!tabAllowed(profile, "library")) redirect("/studio");
  const db = createAdminClient();
  const base = "id,status,source,title,prompt,category,duration_sec,is_series,youtube_video_id,error,created_at";
  const list = (cols: string) =>
    db.from("videos").select(cols).eq("user_id", profile.id).order("created_at", { ascending: false }).limit(60);

  // plan_title and render_path show whether a failed video can continue from a saved step. They need update-6-retry.sql.
  let res = await list(`${base},plan_title:plan->>title,render_path`);
  if (res.error) res = await list(base);

  const videos = ((res.data ?? []) as unknown as (VideoRow & { plan_title?: string | null; render_path?: string | null })[]).map(
    ({ plan_title, render_path, ...v }) => ({ ...v, has_plan: Boolean(plan_title), has_render: Boolean(render_path) })
  ) as VideoRow[];
  const hasActive = videos.some((v) => (ACTIVE_STATUSES as readonly string[]).includes(v.status));

  if (videos.length === 0) {
    return (
      <div className="panel max-w-xl p-8">
        <h1 className="font-display text-2xl font-bold tracking-tight">No videos yet</h1>
        <p className="mt-2 text-sm text-mist">Videos you make, and the ones autopilot makes, show up here.</p>
        <Link href="/studio" className="btn-tally mt-5">
          Make your first video
        </Link>
      </div>
    );
  }

  return (
    <div>
      <AutoRefresh active={hasActive} />
      <h1 className="font-display text-2xl font-bold tracking-tight">Library</h1>
      <div className="mt-5">
        <InlineAd planId={profile.plan_id} offset={2} />
      </div>
      <div className="panel mt-3 px-6 py-2">
        <LibraryList videos={videos} />
      </div>
      <div className="mt-3">
        <InlineAd planId={profile.plan_id} offset={3} />
      </div>
    </div>
  );
}
