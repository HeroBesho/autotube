"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// One button that re-queues every failed video.
export default function RetryAllButton({ count }: { count: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  if (count < 1) return null;

  async function go() {
    setBusy(true);
    setMsg("");
    const res = await fetch("/api/videos/retry-failed", { method: "POST" });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setMsg(data.error ?? "Could not retry.");
    setMsg(`Queued ${data.queued} video${data.queued === 1 ? "" : "s"}.${data.note ? ` ${data.note}` : ""}`);
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" onClick={go} disabled={busy} className="btn-tally !px-4 !py-2 text-sm">
        {busy ? "Queuing..." : `Retry all failed (${count})`}
      </button>
      {msg && <p role="status" className="text-xs text-mist">{msg}</p>}
    </div>
  );
}
