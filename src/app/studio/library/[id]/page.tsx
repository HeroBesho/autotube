import { redirect } from "next/navigation";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

type Pic = { role: string; source: string; provider?: string; url?: string; note?: string };
type SceneD = {
  n: number; used?: boolean; narration?: string; emotion?: string; side?: string; action?: string; motion?: string | null;
  subject?: string | null; plannedPicture?: string; backdropPrompt?: string; search?: string; onScreenText?: string; sound?: string;
  subscribeScene?: boolean; loopEnd?: boolean; voiceSeconds?: number; pictures?: Pic[];
};
type Details = {
  madeAt?: string; pictures?: string; format?: string; language?: string; voice?: string; music?: string; musicVolume?: number;
  title?: string; description?: string; tags?: string[]; category?: string; credits?: string[]; look?: string | null; scenes?: SceneD[];
};

const SOURCE_LABEL: Record<string, { text: string; tone: string }> = {
  "AI drawing": { text: "Drawn by AI", tone: "bg-tally/15 text-tally" },
  "real photo": { text: "Real photo", tone: "bg-ink-line text-snow" },
  failed: { text: "Failed", tone: "bg-live/15 text-live" },
  "cut-out": { text: "Cut out", tone: "bg-ink-line text-snow" },
  "built-in": { text: "Built-in picture", tone: "bg-ink-line text-snow" },
  "code-drawn shapes": { text: "Shapes drawn by code", tone: "bg-ink-line text-snow" },
  "same as scene 1": { text: "Same as scene 1 (loop)", tone: "bg-ink-line text-snow" },
};

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  if (children === null || children === undefined || children === "") return null;
  return (
    <div className="grid grid-cols-[130px_1fr] gap-3 py-1 text-sm">
      <dt className="text-mist">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

export default async function VideoDetailsPage({ params }: { params: { id: string } }) {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/");
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) notFound();
  const db = createAdminClient();
  const { data: v } = await db.from("videos").select("*").eq("id", params.id).eq("user_id", profile.id).maybeSingle();
  if (!v) notFound();

  const d = (v.details ?? null) as Details | null;
  const plan = (v.plan ?? null) as { title?: string; description?: string; tags?: string[]; category?: string; scenes?: Record<string, unknown>[] } | null;
  const qc = (v.qc ?? null) as { checked?: number; fixed?: number; skipped?: number; notes?: string[] } | null;
  const review = (v.review ?? null) as { summary?: string; good?: string[]; bad?: string[] } | null;
  const title = d?.title ?? v.title ?? plan?.title ?? v.prompt ?? "Untitled video";
  const description = d?.description ?? v.description ?? plan?.description ?? "";
  const tags = d?.tags ?? plan?.tags ?? [];
  const when = (s?: string) => (s ? new Date(s).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "");

  // older videos have no saved details; show the script that was planned
  const scenes: SceneD[] =
    d?.scenes ??
    (plan?.scenes ?? []).map((s, i) => ({
      n: i + 1, used: undefined, narration: String(s.narration ?? ""), emotion: String(s.emote ?? ""), side: String(s.side ?? ""),
      action: String(s.action ?? ""), motion: (s.motion as string) ?? null, subject: (s.subject as string) ?? null,
      plannedPicture: String(s.visual ?? ""), backdropPrompt: String(s.prompt ?? ""), search: String(s.search ?? ""),
      onScreenText: String(s.text ?? ""), sound: String(s.sfx ?? ""), pictures: [],
    }));

  const counts = { ai: 0, real: 0, failed: 0, other: 0 };
  for (const s of scenes) for (const p of s.pictures ?? []) {
    if (p.source === "AI drawing") counts.ai++;
    else if (p.source === "real photo") counts.real++;
    else if (p.source === "failed") counts.failed++;
    else counts.other++;
  }

  return (
    <div className="max-w-3xl space-y-6">
      <Link href="/studio/library" className="text-sm text-mist underline underline-offset-2">
        Back to the library
      </Link>
      <header>
        <h1 className="font-display text-2xl font-bold tracking-tight break-words">{title}</h1>
        <p className="mt-1 text-sm text-mist">Every detail of how this video was made.</p>
      </header>

      <section className="panel p-5">
        <h2 className="font-display text-lg font-bold">Overview</h2>
        <dl className="mt-2">
          <Row label="Status">{v.status}</Row>
          <Row label="Created">{when(v.created_at)}</Row>
          <Row label="Made by">{v.source === "auto" ? "Autopilot" : "Manual"}</Row>
          <Row label="Length">{v.duration_sec ? `${v.duration_sec}s planned` : ""}</Row>
          <Row label="Format">{d?.format}</Row>
          <Row label="Pictures">{d?.pictures === "drawn" ? "Drawn by AI" : d?.pictures === "wan" ? "Real AI video (Wan 2.2)" : d?.pictures === "photos" ? "Real photos" : d?.pictures}</Row>
          <Row label="Language">{d?.language}</Row>
          <Row label="Picture look">{d?.look ? ({ cute: "Cute flat cartoon", street: "Street cartoon", space: "Space", history: "History storybook", tech: "Neon tech", nature: "Nature", science: "Science lab", mystery: "Mystery" } as Record<string, string>)[d.look] ?? d.look : ""}</Row>
          <Row label="Voice">{d?.voice}</Row>
          <Row label="Music">{d?.music ? `${d.music}${d.musicVolume != null ? ` (volume ${d.musicVolume}%)` : ""}` : ""}</Row>
          <Row label="Category">{d?.category ?? v.category}</Row>
          <Row label="Views and likes">{v.views != null ? `${v.views} views, ${v.likes ?? 0} likes` : ""}</Row>
          <Row label="YouTube">
            {v.youtube_video_id ? (
              <a className="text-tally underline underline-offset-2" href={`https://www.youtube.com/watch?v=${v.youtube_video_id}`} target="_blank" rel="noreferrer">
                Open on YouTube
              </a>
            ) : null}
          </Row>
          <Row label="Error">{v.error ? <span className="text-live">{v.error}</span> : null}</Row>
        </dl>
        {!d && (
          <p className="mt-3 rounded-lg bg-ink-line/60 p-3 text-sm text-mist">
            This video was made before details were recorded, so only the planned script is shown. New videos show every picture, source and prompt.
          </p>
        )}
        {d && (
          <p className="mt-3 text-sm text-mist">
            Pictures: {counts.ai} drawn by AI, {counts.real} real photos, {counts.other} built-in or code-drawn, {counts.failed} failed.
          </p>
        )}
      </section>

      <section className="panel p-5">
        <h2 className="font-display text-lg font-bold">Title, description and tags</h2>
        <p className="mt-2 font-medium break-words">{title}</p>
        {description && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-mist">{description}</p>}
        {tags.length > 0 && (
          <p className="mt-3 flex flex-wrap gap-1.5">
            {tags.map((t) => (
              <span key={t} className="rounded-full bg-ink-line px-2.5 py-0.5 text-xs">{t}</span>
            ))}
          </p>
        )}
        {(d?.credits?.length ?? 0) > 0 && (
          <div className="mt-3 text-sm">
            <p className="text-mist">Photo credits</p>
            <ul className="list-disc pl-5">{d!.credits!.map((c, i) => <li key={i} className="break-words">{c}</li>)}</ul>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold">The script, scene by scene ({scenes.length})</h2>
        {scenes.length === 0 && <p className="text-sm text-mist">No script was saved for this video.</p>}
        {scenes.map((s) => (
          <article key={s.n} className="panel p-5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold">Scene {s.n}</h3>
              {s.used === false && <span className="rounded-full bg-live/15 px-2.5 py-0.5 text-xs font-semibold text-live">Skipped (not in the final video)</span>}
              {s.subscribeScene && <span className="rounded-full bg-ink-line px-2.5 py-0.5 text-xs">Subscribe scene</span>}
              {s.loopEnd && <span className="rounded-full bg-ink-line px-2.5 py-0.5 text-xs">Loop ending</span>}
              {s.voiceSeconds ? <span className="text-xs text-mist">{s.voiceSeconds}s of voice</span> : null}
            </div>
            <blockquote className="mt-2 border-l-2 border-tally pl-3 text-sm break-words">{s.narration || "(no narration)"}</blockquote>
            <dl className="mt-3">
              <Row label="Feeling">{s.emotion}</Row>
              <Row label="Side">{s.side}</Row>
              <Row label="Action">{s.action}</Row>
              <Row label="Motion">{s.motion}</Row>
              <Row label="Object shown">{s.subject}</Row>
              <Row label="Planned picture">{s.plannedPicture === "ai" ? "AI drawing" : s.plannedPicture === "photo" ? "Real photo" : s.plannedPicture}</Row>
              <Row label="Backdrop idea">{s.backdropPrompt}</Row>
              <Row label="Photo search">{s.search}</Row>
              <Row label="On-screen text">{s.onScreenText}</Row>
              <Row label="Sound effect">{s.sound}</Row>
            </dl>
            {(s.pictures?.length ?? 0) > 0 && (
              <div className="mt-3 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-mist">What was actually used</p>
                {s.pictures!.map((p, i) => {
                  const l = SOURCE_LABEL[p.source] ?? { text: p.source, tone: "bg-ink-line text-snow" };
                  return (
                    <div key={i} className="rounded-lg border border-ink-line p-3 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-mist">{p.role === "subject" ? "Object" : p.role === "backdrop" ? "Backdrop" : p.role}</span>
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${l.tone}`}>{l.text}</span>
                        {p.provider && <span className="text-xs text-mist">{p.provider}</span>}
                      </div>
                      {p.note && <p className="mt-1 break-words text-mist">{p.note}</p>}
                      {p.url && /^https?:\/\//.test(p.url) && (
                        <a href={p.url} target="_blank" rel="noreferrer" className="mt-1 inline-block break-all text-tally underline underline-offset-2">
                          Open the picture source
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </article>
        ))}
      </section>

      <section className="panel p-5">
        <h2 className="font-display text-lg font-bold">Quality check</h2>
        {qc ? (
          <>
            <p className="mt-2 text-sm">{qc.checked ?? 0} pictures checked, {qc.fixed ?? 0} fixed, {qc.skipped ?? 0} skipped.</p>
            {(qc.notes?.length ?? 0) > 0 && <ul className="mt-2 list-disc pl-5 text-sm text-mist">{qc.notes!.map((n, i) => <li key={i}>{n}</li>)}</ul>}
          </>
        ) : (
          <p className="mt-2 text-sm text-mist">No quality check was saved for this video.</p>
        )}
      </section>

      <section className="panel p-5">
        <h2 className="font-display text-lg font-bold">AI review of the finished video</h2>
        {review?.summary ? (
          <>
            <p className="mt-2 text-sm">{review.summary}</p>
            {(review.good?.length ?? 0) > 0 && (
              <><p className="mt-3 text-sm font-semibold">Worked well</p><ul className="list-disc pl-5 text-sm text-mist">{review.good!.map((t, i) => <li key={i}>{t}</li>)}</ul></>
            )}
            {(review.bad?.length ?? 0) > 0 && (
              <><p className="mt-3 text-sm font-semibold">Do better next time</p><ul className="list-disc pl-5 text-sm text-mist">{review.bad!.map((t, i) => <li key={i}>{t}</li>)}</ul></>
            )}
          </>
        ) : (
          <p className="mt-2 text-sm text-mist">No review yet.</p>
        )}
      </section>
    </div>
  );
}
