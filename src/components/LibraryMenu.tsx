"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { VideoRow } from "@/lib/video-status";

const DONE = ["published", "failed", "blocked"];

type Props = {
  video: VideoRow;
  onChange?: (id: string, from: string, patch: Partial<VideoRow> | null) => void;
  onUndo?: (id: string, message?: string) => void;
};

export default function LibraryMenu({ video, onChange, onUndo }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  const link = video.youtube_video_id ? `https://www.youtube.com/watch?v=${video.youtube_video_id}` : null;
  const canDiscard = video.status === "queued";
  const canDelete = DONE.includes(video.status);

  // The screen changes first and the server catches up in the background. If the server says no, the change is undone with a message.
  function act(method: "POST" | "DELETE") {
    if (busy) return;
    if (method === "DELETE" && !confirm("Remove this video from your library? The copy on YouTube stays.")) return;
    setOpen(false);
    if (onChange) {
      onChange(video.id, video.status, method === "DELETE" ? null : { status: "failed", error: "You discarded this video. Your credits were returned." });
    }
    setBusy(true);
    fetch(`/api/videos/${video.id}`, { method })
      .then(async (res) => {
        if (res.ok) return router.refresh(); // updates the credits and counts in the background
        const data = await res.json().catch(() => ({}));
        const message = data.error ?? "Something went wrong.";
        if (onUndo) onUndo(video.id, message);
        else setNote(message);
      })
      .catch(() => {
        const message = "No connection. The video was not changed.";
        if (onUndo) onUndo(video.id, message);
        else setNote(message);
      })
      .finally(() => setBusy(false));
  }

  const item =
    "block w-full rounded-lg px-3 py-2 text-left text-sm text-paper/90 transition hover:bg-ink-line/60 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-tally";

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-label="Video options"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => {
          setNote("");
          setOpen((v) => !v);
        }}
        className="grid h-8 w-8 place-items-center rounded-lg text-mist transition hover:bg-ink-line/60 hover:text-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-tally"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="12" cy="5" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="12" cy="19" r="2" />
        </svg>
      </button>

      {open && (
        <div role="menu" className="absolute right-0 top-full z-30 mt-1 w-56 rounded-xl border border-ink-line bg-ink-raised p-1.5 shadow-slate">
          {link && (
            <>
              <a href={link} target="_blank" rel="noreferrer" className={item} role="menuitem">
                Open on YouTube
              </a>
              <button
                type="button"
                role="menuitem"
                className={item}
                onClick={() => {
                  navigator.clipboard?.writeText(link).then(() => setNote("Link copied."));
                }}
              >
                Copy link
              </button>
            </>
          )}
          {canDiscard && (
            <button type="button" role="menuitem" className={item} onClick={() => act("POST")}>
              Discard (get credits back)
            </button>
          )}
          {canDelete && (
            <button type="button" role="menuitem" className={`${item} text-live`} onClick={() => act("DELETE")}>
              Delete from library
            </button>
          )}
          {!link && !canDiscard && !canDelete && <p className="px-3 py-2 text-xs text-mist">This video is being made. Options appear when it finishes.</p>}
          {note && <p className="px-3 pb-1 pt-1 text-xs text-tally">{note}</p>}
        </div>
      )}
    </div>
  );
}
