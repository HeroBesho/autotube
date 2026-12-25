import RetryAllButton from "@/components/RetryAllButton";
import { activePause } from "@/lib/limit";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getActiveChannel, getCurrentProfile, tabAllowed } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { ACTIVE_STATUSES, type VideoRow } from "@/lib/video-status";
import AutoRefresh from "@/components/AutoRefresh";
import InlineAd from "@/components/InlineAd";
import LibraryList from "@/components/LibraryList";
import LearnedPanel, { type Lesson, type TopVideo } from "@/components/LearnedPanel";

export default async function LibraryPage() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/");
  if (!tabAllowed(profile, "library")) redirect("/studio");
  const channel = (await getActiveChannel(profile))!;
  const db = createAdminClient();
  const base = "id,status,source,title,prompt,category,duration_sec,is_series,youtube_video_id,error,created_at";
  const list = (cols: string) =>
    db.from("videos").select(cols).eq("user_id", profile.id).eq("channel_id", channel.id).order("created_at", { ascending: false }).limit(60);

  // plan_title and render_path show whether a failed video can continue from a saved step. They need update-6-retry.sql.
  let res = await list(`${base},plan_title:plan->>title,render_path`);
  if (res.error) res = await list(base);

  const rows = (res.data ?? []) as unknown as (VideoRow & { plan_title?: string | null; render_path?: string | null })[];
  // finished videos that are still in storage get a temporary link, so they can be watched here
  const playable = rows.filter((v) => v.status === "published" && v.render_path).map((v) => v.render_path as string);
  const links = new Map<string, string>();
  // these do not depend on each other, so they run at the same time (the page used to wait for each one in turn)
  const [signedRes, lessonRes, topRes, reviewRes, qcRes] = await Promise.all([
    playable.length ? db.storage.from("renders").createSignedUrls(playable, 3 * 3600) : Promise.resolve({ data: null }),
    // what the AI learned (needs supabase/update-16-learning.sql; the panel is simply empty until then)
    db.from("lessons").select("id,kind,text").eq("user_id", profile.id).eq("channel_id", channel.id).order("created_at", { ascending: false }).limit(50),
    db.from("videos").select("id,title,views").eq("user_id", profile.id).eq("channel_id", channel.id).not("views", "is", null).order("views", { ascending: false }).limit(5),
    db.from("videos").select("review").eq("user_id", profile.id).eq("channel_id", channel.id).not("review", "is", null).order("updated_at", { ascending: false }).limit(1),
    db.from("videos").select("qc").eq("user_id", profile.id).eq("channel_id", channel.id).not("qc", "is", null).order("updated_at", { ascending: false }).limit(1),
  ]);
  for (const s of signedRes.data ?? []) if (s.path && s.signedUrl) links.set(s.path, s.signedUrl);
  const lessonRows = lessonRes.data;
  const topRows = topRes.data;
  const lastReview = reviewRes.data;
  const lastQc = qcRes.data;
  const qc = (lastQc?.[0]?.qc ?? null) as { checked?: number; fixed?: number; skipped?: number; notes?: string[] } | null;
  const reviewSummary = ((lastReview?.[0]?.review ?? {}) as { summary?: string }).summary ?? "";
  const videos = rows.map(({ plan_title, render_path, ...v }) => ({
    ...v,
    has_plan: Boolean(plan_title),
    has_render: Boolean(render_path),
    watch_url: v.status === "published" && render_path ? links.get(render_path) ?? null : null,
  })) as VideoRow[];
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
      {qc && (
        <p className="mt-2 text-sm text-mist">
          <span className="font-semibold text-paper">Latest quality check:</span> {qc.checked ?? 0} scenes looked at, {qc.fixed ?? 0} redrawn, {qc.skipped ?? 0} skipped.
          {qc.notes?.length ? ` ${qc.notes.slice(0, 3).join(" ")}` : ""}
        </p>
      )}
      <div className="mt-3"><RetryAllButton count={videos.filter((v) => v.status === "failed").length} /></div>
      <div className="mt-5">
        <InlineAd planId={profile.plan_id} offset={2} />
      </div>
      <div className="panel mt-3 px-6 py-2">
        <LibraryList videos={videos} pausedUntil={activePause(profile)} />
      </div>
      <LearnedPanel
        lessons={(lessonRows ?? []) as Lesson[]}
        top={((topRows ?? []) as { id: string; title: string | null; views: number }[]).map((v) => ({ id: v.id, title: v.title ?? "Untitled", views: v.views })) as TopVideo[]}
        summary={reviewSummary}
      />
      <div className="mt-3">
        <InlineAd planId={profile.plan_id} offset={3} />
      </div>
    </div>
  );
}
