"use client";

import { useState } from "react";

export type Lesson = { id: string; kind: "good" | "bad"; text: string };
export type TopVideo = { id: string; title: string; views: number };

// Shows what the AI learned from reviewing the videos (5 good, 5 bad points per video, no duplicates) and how the videos perform.
export default function LearnedPanel({ lessons, top, summary }: { lessons: Lesson[]; top: TopVideo[]; summary: string }) {
  const [items, setItems] = useState(lessons);

  async function remove(id: string) {
    setItems((x) => x.filter((l) => l.id !== id));
    await fetch(`/api/lessons/${id}`, { method: "DELETE" }).catch(() => undefined);
  }

  const col = (kind: "good" | "bad", title: string, tone: string) => (
    <div>
      <h3 className={`text-sm font-semibold ${tone}`}>{title}</h3>
      <ul className="mt-2 space-y-1.5">
        {items.filter((l) => l.kind === kind).map((l) => (
          <li key={l.id} className="flex items-start justify-between gap-2 text-sm text-mist">
            <span>{l.text}</span>
            <button type="button" onClick={() => void remove(l.id)} aria-label="Remove this lesson" className="shrink-0 text-xs underline underline-offset-2 hover:text-live">Remove</button>
          </li>
        ))}
        {!items.some((l) => l.kind === kind) && <li className="text-sm text-mist">Nothing yet. It fills in after the next video is made.</li>}
      </ul>
    </div>
  );

  return (
    <section className="panel mt-3 px-6 py-5">
      <h2 className="font-display text-lg font-bold tracking-tight">What the AI learned</h2>
      <p className="mt-1 text-sm text-mist">After every video the AI reviews it and keeps 5 good and 5 bad points. The next videos repeat the good ones and avoid the bad ones. Points that say the same thing are merged, so nothing stacks up.</p>
      {summary && <p className="mt-3 text-sm"><span className="font-semibold">Latest review:</span> {summary}</p>}
      <div className="mt-4 grid gap-6 md:grid-cols-2">
        {col("good", "Keep doing", "text-tally")}
        {col("bad", "Never repeat", "text-live")}
      </div>
      {top.length > 0 && (
        <div className="mt-5">
          <h3 className="text-sm font-semibold">Most viewed videos</h3>
          <ul className="mt-2 space-y-1 text-sm text-mist">
            {top.map((v) => <li key={v.id}>{v.views.toLocaleString()} views — {v.title}</li>)}
          </ul>
          <p className="mt-2 text-xs text-mist">A video with 3 times your channel's average views gets a similar video made automatically.</p>
        </div>
      )}
    </section>
  );
}
