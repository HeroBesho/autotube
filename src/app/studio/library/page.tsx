import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { ACTIVE_STATUSES, type VideoRow } from "@/lib/video-status";
import AutoRefresh from "@/components/AutoRefresh";
import LibraryList from "@/components/LibraryList";

export default async function LibraryPage() {
  const profile = (await getCurrentProfile())!;
  const { data } = await createAdminClient()
    .from("videos")
    .select("id,status,source,title,prompt,category,duration_sec,is_series,youtube_video_id,error,created_at")
    .eq("user_id", profile.id)
    .order("created_at", { ascending: false })
    .limit(60);

  const videos = (data ?? []) as VideoRow[];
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
      <div className="panel mt-5 px-6 py-2">
        <LibraryList videos={videos} />
      </div>
    </div>
  );
}
