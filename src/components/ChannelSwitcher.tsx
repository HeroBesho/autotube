"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function ChannelSwitcher({ channels, activeId }: { channels: { id: string; name: string }[]; activeId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function pick(id: string) {
    if (id === activeId) return;
    setBusy(true);
    await fetch("/api/channels/select", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => undefined);
    router.refresh();
    setBusy(false);
  }
  if (channels.length < 2) return null;
  return (
    <label className="flex items-center gap-2 text-sm text-mist">
      <span className="hidden sm:inline">Channel</span>
      <select
        aria-label="Active channel"
        value={activeId}
        disabled={busy}
        onChange={(e) => pick(e.target.value)}
        className="rounded-lg border border-ink-line bg-ink px-2 py-1 text-sm font-semibold text-paper"
      >
        {channels.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </label>
  );
}
