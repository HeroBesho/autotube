"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { VideoRow } from "@/lib/video-status";

// Re-queues a failed video. The worker continues from the saved script or the saved finished video.
export default function RetryButton({
  video,
  onChange,
  onUndo,
}: {
  video: VideoRow;
  onChange?: (id: string, from: string, patch: Partial<VideoRow> | null) => void;
  onUndo?: (id: string, message?: string) => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const label = video.has_render ? "Retry upload" : video.has_plan ? "Retry from visuals" : "Retry";
  const hint = video.has_render
    ? "The finished video is saved, so only the upload runs again."
    : video.has_plan
    ? "The script is saved, so it continues from the visuals."
    : "Starts again from the beginning.";

  // The video shows as queued at once; the server catches up in the background and the change is undone if it refuses.
  function go() {
    if (busy) return;
    setError("");
    setBusy(true);
    onChange?.(video.id, video.status, { status: "queued", error: null });
    fetch(`/api/videos/${video.id}/retry`, { method: "POST" })
      .then(async (res) => {
        if (res.ok) return router.refresh();
        const data = await res.json().catch(() => ({}));
        const message = data.error ?? "Could not retry.";
        if (onUndo) onUndo(video.id, message);
        else setError(message);
      })
      .catch(() => {
        const message = "No connection. Try again.";
        if (onUndo) onUndo(video.id, message);
        else setError(message);
      })
      .finally(() => setBusy(false));
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" onClick={go} disabled={busy} title={hint} className="btn-tally !px-3 !py-1.5 text-xs">
        {label}
      </button>
      {error && <p role="alert" className="max-w-[16rem] text-right text-xs text-live">{error}</p>}
    </div>
  );
}
