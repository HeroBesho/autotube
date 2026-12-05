"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Row = { id: string; name: string; niche: string | null; videos: number; views: number; autopilot: boolean };

export default function ChannelsManager({ rows, activeId, max }: { rows: Row[]; activeId: string; max: number }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [niche, setNiche] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function call(url: string, method: string, body?: unknown) {
    setBusy(true);
    setMsg("");
    const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).catch(() => null);
    const j = (await r?.json().catch(() => ({}))) as { error?: string };
    setBusy(false);
    if (!r?.ok) setMsg(j.error ?? "Something went wrong.");
    else router.refresh();
    return r?.ok ?? false;
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((c) => (
          <div key={c.id} className={`rounded-2xl border p-5 ${c.id === activeId ? "border-tally" : "border-ink-line"}`}>
            <div className="font-display text-lg font-extrabold">{c.name}</div>
            <div className="text-sm text-mist">{c.niche || "No niche set"}</div>
            <div className="mt-3 text-sm text-mist">
              {c.videos} videos · {c.views} views · Autopilot {c.autopilot ? "on" : "off"}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {c.id === activeId ? (
                <span className="text-sm font-semibold text-tally">Working here</span>
              ) : (
                <button disabled={busy} onClick={() => call("/api/channels/select", "POST", { id: c.id })} className="rounded-lg border border-ink-line px-3 py-1 text-sm font-semibold">
                  Open
                </button>
              )}
              <button
                disabled={busy}
                onClick={() => {
                  const n = window.prompt("New channel name", c.name);
                  if (n) void call(`/api/channels/${c.id}`, "PATCH", { name: n });
                }}
                className="rounded-lg border border-ink-line px-3 py-1 text-sm"
              >
                Rename
              </button>
              {rows.length > 1 && (
                <button
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm(`Delete "${c.name}" and everything in it?`)) void call(`/api/channels/${c.id}`, "DELETE");
                  }}
                  className="rounded-lg border border-ink-line px-3 py-1 text-sm text-red-400"
                >
                  Delete
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      {rows.length < max ? (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await call("/api/channels", "POST", { name, niche })) {
              setName("");
              setNiche("");
            }
          }}
        >
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Channel name" maxLength={40} required className="rounded-lg border border-ink-line bg-ink px-3 py-2" />
          <input value={niche} onChange={(e) => setNiche(e.target.value)} placeholder="Niche (optional)" maxLength={60} className="rounded-lg border border-ink-line bg-ink px-3 py-2" />
          <button disabled={busy} className="rounded-lg bg-tally px-4 py-2 font-semibold text-ink">
            Add channel
          </button>
        </form>
      ) : (
        <p className="text-sm text-mist">Your plan allows {max} channel{max === 1 ? "" : "s"}. Upgrade your plan for more.</p>
      )}
      {msg && <p className="text-sm text-red-400">{msg}</p>}
    </div>
  );
}
