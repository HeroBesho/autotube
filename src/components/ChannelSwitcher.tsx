"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export default function ChannelSwitcher({ channels, activeId }: { channels: { id: string; name: string }[]; activeId: string }) {
  const router = useRouter();
  // The chosen channel shows at once; if the server says no, it goes back.
  const [value, setValue] = useState(activeId);
  useEffect(() => setValue(activeId), [activeId]);
  async function pick(id: string) {
    if (id === value) return;
    const before = value;
    setValue(id);
    const res = await fetch("/api/channels/select", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => null);
    if (!res?.ok) return setValue(before);
    router.refresh();
  }
  if (channels.length < 2) return null;
  return (
    <label className="flex min-w-0 max-w-full items-center gap-2 text-sm text-mist">
      <span className="hidden sm:inline">Channel</span>
      <select
        aria-label="Active channel"
        value={value}
        onChange={(e) => pick(e.target.value)}
        className="min-w-0 max-w-[min(16rem,70vw)] truncate rounded-lg border border-ink-line bg-ink px-2 py-1 text-sm font-semibold text-paper"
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
