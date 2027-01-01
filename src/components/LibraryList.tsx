"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { friendlyError } from "@/lib/errors";
import { AnimatePresence, motion } from "framer-motion";
import LibraryMenu from "@/components/LibraryMenu";
import RetryButton from "@/components/RetryButton";
import WatchButton from "@/components/WatchButton";
import FeedbackButtons from "@/components/FeedbackButtons";
import { STAGE_INDEX, STATUS_LABELS, type VideoRow } from "@/lib/video-status";
import { LimitInline } from "@/components/LimitCountdown";

// New videos slide in at the top. Videos still in progress show their own stage bar.
// What the screen shows right away, before the server has answered. patch null means "removed".
// A change only applies while the server still has the status it was made from, so a later retry is never hidden by it.
type Local = { from: string; patch: Partial<VideoRow> | null };

export default function LibraryList({ videos: fromServer, pausedUntil = null }: { videos: VideoRow[]; pausedUntil?: string | null }) {
  const [local, setLocal] = useState<Record<string, Local>>({});
  const [notice, setNotice] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);

  const change = useCallback((id: string, from: string, patch: Partial<VideoRow> | null) => {
    setLocal((m) => ({ ...m, [id]: { from, patch } }));
  }, []);
  const say = useCallback((message: string) => {
    setNotice(message);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNotice(""), 8000);
  }, []);
  const undo = useCallback(
    (id: string, message?: string) => {
      setLocal((m) => {
        const n = { ...m };
        delete n[id];
        return n;
      });
      if (message) say(message);
    },
    [say]
  );
  const router = useRouter();

  const videos = fromServer.flatMap((v) => {
    const l = local[v.id];
    if (!l) return [v];
    if (l.patch === null) return [];
    return l.from === v.status ? [{ ...v, ...l.patch }] : [v];
  });

  const waiting = videos.filter((v) => v.status === "queued");
  const junk = videos.filter((v) => v.status === "failed" || v.status === "blocked");

  // Discard all / Delete all change the whole list at once; the server catches up in the background and everything comes back if it refuses.
  function bulk(action: "discard" | "delete") {
    const targets = action === "discard" ? waiting : junk;
    if (!targets.length) return;
    for (const v of targets) {
      change(v.id, v.status, action === "delete" ? null : { status: "failed", error: "You discarded this video. Your credits were returned." });
    }
    const back = (message: string) => {
      targets.forEach((v) => undo(v.id));
      say(message);
    };
    fetch("/api/videos/bulk", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) })
      .then(async (res) => {
        if (res.ok) return router.refresh();
        const data = await res.json().catch(() => ({}));
        back(data.error ?? "Something went wrong.");
      })
      .catch(() => back("No connection. Nothing was changed."));
  }

  return (
    <>
      {(waiting.length > 0 || junk.length > 0) && (
        <div className="flex flex-wrap items-center gap-2 pb-3 pt-2">
          {waiting.length > 0 && (
            <button type="button" onClick={() => bulk("discard")} className="btn-ghost !px-4 !py-2 text-sm" title="Cancels every waiting video and gives the credits back">
              Discard all ({waiting.length})
            </button>
          )}
          {junk.length > 0 && (
            <button type="button" onClick={() => bulk("delete")} className="btn-ghost !px-4 !py-2 text-sm text-live" title="Removes every failed or blocked video from the library. Published videos stay.">
              Delete all ({junk.length})
            </button>
          )}
        </div>
      )}
    <ul>
      {notice && (
        <li role="alert" className="mb-2 rounded-lg bg-live/10 px-3 py-2 text-sm text-live">
          {notice}
        </li>
      )}
      <AnimatePresence initial={false}>
        {videos.map((v, i) => {
          const label = STATUS_LABELS[v.status] ?? STATUS_LABELS.queued;
          const stage = STAGE_INDEX[v.status];
          const working = stage !== undefined && stage < 6;
          return (
            <motion.li
              key={v.id}
              layout="position"
              initial={{ opacity: 0, y: -14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
              transition={{ duration: 0.3, delay: Math.min(i, 5) * 0.03, ease: "easeOut" }}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 border-t border-ink-line py-3.5 first:border-t-0"
            >
              <div className="min-w-0 flex-1 basis-60">
                <p className="break-words font-medium">{v.title ?? v.prompt ?? "Idea being chosen..."}</p>
                <p className="mt-0.5 text-xs text-mist">
                  {new Date(v.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })},{" "}
                  {v.duration_sec}s, {v.category ?? "Auto category"}, {v.source === "auto" ? "Autopilot" : "Manual"}
                  {v.is_series ? ", Series" : ""}
                </p>
                {working && (
                  <div className="mt-2 flex max-w-[260px] gap-[3px]" aria-hidden="true">
                    {Array.from({ length: 7 }, (_, k) => (
                      <i
                        key={k}
                        className={`block h-[3px] flex-1 rounded-full transition-colors duration-500 ${
                          k < stage ? "bg-tally" : k === stage ? "animate-pulse bg-tally" : "bg-ink-line"
                        }`}
                      />
                    ))}
                  </div>
                )}
                {v.error && v.error.startsWith("Waiting") ? (
                  <p className="mt-1.5 text-sm text-live">{pausedUntil ? <LimitInline until={pausedUntil} /> : "Waiting for its next try. It continues by itself."}</p>
                ) : (
                  v.error && <p className="mt-1.5 text-sm text-live">{friendlyError(v.error)}</p>
                )}
              </div>
              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-3 gap-y-2">
                {v.watch_url ? <WatchButton url={v.watch_url} /> : v.status === "published" && <span className="text-xs text-mist">Watch here works for new videos (older ones are on YouTube only)</span>}
                {v.youtube_video_id && (
                  <a
                    href={`https://www.youtube.com/watch?v=${v.youtube_video_id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm font-semibold text-tally underline underline-offset-2"
                  >
                    Open on YouTube
                  </a>
                )}
                <a href={`/studio/library/${v.id}`} className="text-sm font-semibold text-tally underline underline-offset-2">
                  Details
                </a>
                {v.status === "review" && (
                  <a href={`/studio/library/${v.id}/review`} className="btn-tally !px-3 !py-1.5 text-xs">
                    Review script
                  </a>
                )}
                {v.status === "failed" && <RetryButton video={v} onChange={change} onUndo={undo} />}
                {v.status === "published" && <FeedbackButtons area="video" itemRef={v.id} prompt={v.title ?? v.prompt ?? undefined} size="sm" rightLabel="Good video" />}
                <span className="flex items-center gap-2">
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${label.tone}`}>{label.text}</span>
                  <LibraryMenu video={v} onChange={change} onUndo={undo} />
                </span>
              </div>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
    </>
  );
}
