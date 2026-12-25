"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const pad = (n: number) => String(n).padStart(2, "0");

/** h:mm:ss (or mm:ss under an hour) */
export function formatLeft(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
}

/** The exact time in the viewer's own clock; the day is added when it is not today. */
export function clockAt(end: number): string {
  const d = new Date(end);
  const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return d.toDateString() === new Date().toDateString() ? time : `${d.toLocaleDateString([], { weekday: "short" })} ${time}`;
}

// ticks every second; nothing is shown before the page is in the browser (the server does not know the viewer's clock)
function useLeft(until: string | null | undefined): { ready: boolean; left: number; end: number } {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const end = until ? new Date(until).getTime() : NaN;
  if (now === null || !Number.isFinite(end)) return { ready: false, left: 0, end };
  return { ready: true, left: Math.max(0, end - now), end };
}

// when the timer ends, ask the page for fresh data now and then: the worker either continues or sets a new exact time
function useReloadWhenDone(done: boolean) {
  const router = useRouter();
  useEffect(() => {
    if (!done) return;
    router.refresh();
    const t = setInterval(() => router.refresh(), 20000);
    return () => clearInterval(t);
  }, [done, router]);
}

/** Small live text for one waiting video: "resumes at 14:37, in 12:09". */
export function LimitInline({ until }: { until: string }) {
  const { ready, left, end } = useLeft(until);
  if (!ready) return <span>Waiting for the free AI limit to refresh…</span>;
  if (left <= 0) return <span>The free AI limit should be back. Trying again now…</span>;
  return (
    <span>
      Waiting for the free AI limit. It continues by itself at <b>{clockAt(end)}</b>, in <b className="tabular-nums">{formatLeft(left)}</b>
    </span>
  );
}

/** The big live timer at the top of the studio while the free AI limit is used up. */
export default function LimitBanner({ until }: { until: string }) {
  const { ready, left, end } = useLeft(until);
  useReloadWhenDone(ready && left <= 0);
  if (!ready) return null;
  return (
    <div className="mb-6 rounded-xl border border-live/40 bg-live/10 px-5 py-4" role="status">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div>
          <p className="text-sm font-semibold text-live">The free AI limit is used up</p>
          <p className="mt-0.5 text-sm text-mist">
            {left > 0 ? (
              <>All your waiting videos continue by themselves at <b className="text-paper">{clockAt(end)}</b>.</>
            ) : (
              "The time is over. Trying again now…"
            )}
          </p>
        </div>
        <p className="font-display text-3xl font-extrabold tabular-nums tracking-tight text-paper" aria-label="Time left">
          {left > 0 ? formatLeft(left) : "00:00"}
        </p>
      </div>
    </div>
  );
}
