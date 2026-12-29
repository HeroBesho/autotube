"use client";

import { forcedLookOf, type CategoryGroup } from "@/lib/story";

// Tick a category and everything inside it is ticked; untick the ones you do not want.
export default function CategoryTree({ groups, value, onChange }: { groups: CategoryGroup[]; value: string[]; onChange: (v: string[]) => void }) {
  const toggle = (c: string) => onChange(value.includes(c) ? value.filter((x) => x !== c) : [...value, c]);
  return (
    <div className="space-y-3">
      {groups.map((gr) => {
        const n = gr.items.filter((i) => value.includes(i)).length;
        const all = n === gr.items.length;
        const forced = forcedLookOf(gr.name);
        return (
          <div key={gr.name}>
            <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                ref={(el) => {
                  if (el) el.indeterminate = n > 0 && !all;
                }}
                checked={all}
                onChange={() => onChange(all ? value.filter((x) => !gr.items.includes(x)) : Array.from(new Set([...value, ...gr.items])))}
              />
              {gr.name}
              {forced && <span className="text-xs font-normal text-tally">{forced === "real" ? "always real video clips" : "always Roblox animation"}</span>}
            </label>
            {n > 0 && (
              <div className="mt-2 flex flex-wrap gap-2 pl-6">
                {gr.items.map((c) => (
                  <label key={c} className="cursor-pointer">
                    <input type="checkbox" className="peer sr-only" checked={value.includes(c)} onChange={() => toggle(c)} />
                    <span className="block rounded-full border border-ink-line px-3 py-1 text-xs transition peer-checked:border-tally peer-checked:bg-tally/10 peer-checked:text-tally peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-tally">{c}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
