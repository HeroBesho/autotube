"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { VideoRow } from "@/lib/video-status";

// Re-queues a failed video. The worker continues from the saved script or the saved finished video.
export default function RetryButton({ video }: { video: VideoRow }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const label = video.has_render ? "Retry upload" : video.has_plan ? "Retry from visuals" : "Retry";
  const hint = video.has_render
    ? "The finished video is saved, so only the upload runs again."
    : video.has_plan
    ? "The script is saved, so it continues from the visuals."
    : "Starts again from the beginning.";

  async function go() {
    setBusy(true);
    setError("");
    const res = await fetch(`/api/videos/${video.id}/retry`, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(data.error ?? "Could not retry.");
    router.refresh();
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" onClick={go} disabled={busy} title={hint} className="btn-tally !px-3 !py-1.5 text-xs">
        {busy ? "Queuing..." : label}
      </button>
      {error && <p role="alert" className="max-w-[16rem] text-right text-xs text-live">{error}</p>}
    </div>
  );
}
