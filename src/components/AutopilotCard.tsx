"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CATEGORIES, DURATIONS } from "@/lib/credits";
import { SHORT_GROUPS } from "@/lib/story";
import CategoryTree from "@/components/CategoryTree";

type Props = {
  enabled: boolean;
  everyHours: number;
  topic: string;
  category: string;
  duration: number;
  series: boolean;
  mode: "classic" | "story";
  storyCategories?: string[];
  note: { text: string; at: string } | null;
};

const INTERVALS = [1, 2, 4, 6, 8, 12, 24, 48, 168];

function intervalLabel(h: number) {
  if (h === 168) return "Every week";
  if (h === 48) return "Every 2 days";
  if (h === 24) return "Every day";
  return h === 1 ? "Every hour" : `Every ${h} hours`;
}

export default function AutopilotCard(p: Props) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(p.enabled);
  const [everyHours, setEveryHours] = useState(p.everyHours);
  const [topic, setTopic] = useState(p.topic);
  const [category, setCategory] = useState(p.category);
  const [duration, setDuration] = useState(p.duration);
  const [series, setSeries] = useState(p.series);
  const [mode, setMode] = useState(p.mode);
  const [storyCats, setStoryCats] = useState<string[]>(p.storyCategories ?? []);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  // The last state the server confirmed. If a save fails the switch goes back to this.
  const confirmed = useRef(p.enabled);
  // Saves run one after another, so quickly pressing the switch twice always ends on what you pressed last.
  const chain = useRef<Promise<void>>(Promise.resolve());

  // The switch and the message change the moment you press; the server catches up in the background.
  function save(nextEnabled: boolean, fromButton = false) {
    setEnabled(nextEnabled);
    setMsg({ kind: "ok", text: fromButton ? "Saving..." : nextEnabled ? "Autopilot is on. Starting..." : "Autopilot is off." });
    if (fromButton) setBusy(true);
    const body = JSON.stringify({
      enabled: nextEnabled,
      everyHours,
      topic: topic || undefined,
      category: category || undefined,
      duration,
      series,
      mode,
      storyCategories: mode === "story" ? storyCats : undefined,
    });
    chain.current = chain.current.then(async () => {
      try {
        const res = await fetch("/api/autopilot", { method: "POST", headers: { "Content-Type": "application/json" }, body });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error ?? "Could not save.");
        confirmed.current = nextEnabled;
        setMsg({
          kind: "ok",
          text: nextEnabled ? (data.woke ? "Autopilot is on. The first video is starting now." : "Autopilot is on. The first video starts at the next worker run, within the hour.") : "Autopilot is off.",
        });
        router.refresh();
      } catch (e) {
        setEnabled(confirmed.current);
        setMsg({ kind: "error", text: e instanceof Error ? e.message : "Something went wrong." });
      } finally {
        if (fromButton) setBusy(false);
      }
    });
  }

  return (
    <section className="panel relative overflow-hidden p-6">
      {enabled && <span className="apline" aria-hidden="true" />}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="flex flex-wrap items-center gap-2.5 font-display text-xl font-bold tracking-tight">
            Run by itself
            {enabled && (
              <span className="inline-flex items-center gap-1.5 font-sans text-xs font-semibold text-live">
                <span className="h-2 w-2 animate-pulse rounded-full bg-live" />
                Running
              </span>
            )}
          </h2>
          <p className="mt-1 max-w-[40ch] text-sm text-mist">
            Publishes on a schedule, 24 hours a day, as long as you have credits.
          </p>
        </div>
        <button
          role="switch"
          aria-checked={enabled}
          aria-label="Autopilot"
          onClick={() => save(!enabled)}
          className={`relative h-7 w-12 shrink-0 rounded-full transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tally ${
            enabled ? "bg-tally" : "bg-ink-line"
          }`}
        >
          <span
            className={`absolute top-0.5 h-6 w-6 rounded-full bg-ink shadow transition-all ${
              enabled ? "left-[1.4rem] bg-ink" : "left-0.5 bg-paper"
            }`}
          />
        </button>
      </div>

      {p.note && (
        <p className="mt-4 rounded-lg bg-ink px-3 py-2 text-xs text-mist">
          Last run: <span className="text-paper">{p.note.text}</span>
        </p>
      )}

      <div className="mt-5 space-y-4">
        <div>
          <label htmlFor="ap-mode" className="mb-1.5 block text-sm font-medium">
            Kind of video
          </label>
          <select id="ap-mode" value={mode} onChange={(e) => setMode(e.target.value as "classic" | "story")} className="field">
            <option value="classic">Classic video</option>
            <option value="story">Character Story (repeats your last Story settings)</option>
          </select>
        </div>

        {mode === "story" && (
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Categories for autopilot (tick a category, then the ones inside it)</legend>
            <CategoryTree groups={SHORT_GROUPS} value={storyCats} onChange={setStoryCats} />
            <p className="mt-1 text-xs text-mist">The look (real, AI photos, mix, Roblox or AI animation) is the one from your last Story video. ASMR always uses real video and "In this town" always uses Roblox animation.</p>
          </fieldset>
        )}

        <div>
          <label htmlFor="ap-every" className="mb-1.5 block text-sm font-medium">
            How often
          </label>
          <select id="ap-every" value={everyHours} onChange={(e) => setEveryHours(Number(e.target.value))} className="field">
            {INTERVALS.map((h) => (
              <option key={h} value={h}>
                {intervalLabel(h)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="ap-topic" className="mb-1.5 block text-sm font-medium">
            Topic to stick to
          </label>
          <input
            id="ap-topic"
            value={topic}
            maxLength={200}
            onChange={(e) => setTopic(e.target.value)}
            className="field"
            placeholder="Leave empty to let the site choose"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="ap-cat" className="mb-1.5 block text-sm font-medium">
              Category
            </label>
            <select id="ap-cat" value={category} onChange={(e) => setCategory(e.target.value)} className="field">
              <option value="">Choose for me</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ap-dur" className="mb-1.5 block text-sm font-medium">
              Length
            </label>
            <select id="ap-dur" value={duration} onChange={(e) => setDuration(Number(e.target.value))} className="field">
              {DURATIONS.map((d) => (
                <option key={d} value={d}>
                  {d} seconds
                </option>
              ))}
            </select>
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-2.5 text-sm">
          <input
            type="checkbox"
            checked={series}
            onChange={(e) => setSeries(e.target.checked)}
            className="h-4 w-4 accent-[#FFC933]"
          />
          Make each video the next episode of a series
        </label>

        <div className="flex flex-wrap items-center gap-4">
          <button onClick={() => save(enabled, true)} disabled={busy} className="btn-ghost">
            {busy ? "Saving..." : "Save settings"}
          </button>
          {msg && (
            <p role="status" className={`text-sm ${msg.kind === "ok" ? "text-tally" : "text-live"}`}>
              {msg.text}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
