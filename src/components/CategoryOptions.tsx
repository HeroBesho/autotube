"use client";

import { useRef, useState } from "react";
import { OPTION_GROUPS, type OptionKey } from "@/lib/categories";
import { playSound } from "@/lib/sound";

type Props = {
  channelId: string;
  /** which groups to show (hidden or locked categories are left out by the page) */
  groups: OptionKey[];
  /** what this channel has ticked now */
  chosen: Record<OptionKey, string[]>;
};

// One list of tick boxes per category, saved for this channel only. Ticking changes the screen at once; the save follows in the background.
export default function CategoryOptions({ channelId, groups, chosen }: Props) {
  const [sel, setSel] = useState<Record<OptionKey, string[]>>(chosen);
  const [note, setNote] = useState<string | null>(null);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const last = useRef(chosen);

  function save(key: OptionKey, values: string[]) {
    setSel((s) => ({ ...s, [key]: values }));
    chain.current = chain.current.then(async () => {
      try {
        const res = await fetch("/api/channels/options", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key, values }) });
        if (!res.ok) throw new Error();
        last.current = { ...last.current, [key]: values };
        setNote(null);
      } catch {
        setSel((s) => ({ ...s, [key]: last.current[key] }));
        setNote("Could not save that change. It was put back.");
        playSound("error");
      }
    });
  }

  const shown = OPTION_GROUPS.filter((g) => groups.includes(g.key));
  if (!shown.length) return null;

  return (
    <section className="panel space-y-3 p-6" key={channelId}>
      <div>
        <h2 className="font-display text-xl font-bold tracking-tight">What this channel makes</h2>
        <p className="mt-1 text-sm text-mist">Saved for this channel only. Every channel has its own choices.</p>
      </div>
      {shown.map((g) => {
        const on = sel[g.key];
        return (
          <details key={g.key} className="group rounded-xl border border-ink-line p-3" open={g.key === "facts"}>
            <summary className="flex cursor-pointer items-center justify-between gap-3 text-sm font-semibold">
              <span>
                {g.category}: {g.title}
              </span>
              <span className="text-xs font-normal tabular-nums text-mist">
                {on.length} of {g.items.length} on
              </span>
            </summary>
            <p className="mt-2 text-xs text-mist">{g.hint}</p>
            <div className="mt-2 flex gap-2">
              <button type="button" className="btn-ghost px-3 py-1 text-xs" onClick={() => save(g.key, [...g.items])}>
                Select all
              </button>
              <button type="button" className="btn-ghost px-3 py-1 text-xs" onClick={() => save(g.key, [])}>
                Deselect all
              </button>
            </div>
            <div className="mt-3 grid gap-x-4 gap-y-2 sm:grid-cols-2">
              {g.items.map((item) => (
                <label key={item} className="flex min-h-9 cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[#FFC933]"
                    checked={on.includes(item)}
                    onChange={(e) => save(g.key, e.target.checked ? g.items.filter((x) => x === item || on.includes(x)) : on.filter((x) => x !== item))}
                  />
                  {item}
                </label>
              ))}
            </div>
            {on.length === 0 && <p className="mt-2 text-xs font-semibold text-live">Nothing is ticked, so {g.category} videos cannot be made for this channel.</p>}
          </details>
        );
      })}
      {note && (
        <p role="status" className="text-sm text-live">
          {note}
        </p>
      )}
    </section>
  );
}
