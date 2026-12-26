"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { playSound, unlockAudio } from "@/lib/sound";

type Quest = {
  id: string;
  title: string;
  description: string;
  reward: number;
  target: number;
  progress: number;
  claims: number;
  repeatable: boolean;
  max_claims: number | null;
};

// "Done for good" = a one-time quest already claimed, or a repeatable one that hit its claim limit.
const finished = (q: Quest) => (!q.repeatable && q.claims >= 1) || (q.max_claims != null && q.claims >= q.max_claims);
const ready = (q: Quest) => !finished(q) && q.progress >= q.target;

export default function QuestsButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [quests, setQuests] = useState<Quest[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/quests", { cache: "no-store" });
      const d = await r.json();
      setQuests(Array.isArray(d.quests) ? d.quests : []);
    } catch {
      setQuests((q) => q ?? []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!open) return;
    load();
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open, load]);

  async function claim(q: Quest) {
    unlockAudio();
    setBusy(q.id);
    setNote(null);
    try {
      const res = await fetch("/api/quests/claim", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: q.id }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error ?? "Could not claim.");
      playSound("claim");
      setNote({ kind: "ok", text: `+${d.reward} credits` });
      await load();
      router.refresh();
    } catch (e) {
      setNote({ kind: "error", text: e instanceof Error ? e.message : "Could not claim." });
      load();
    } finally {
      setBusy(null);
    }
  }

  const waiting = (quests ?? []).filter(ready).length;

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => {
          unlockAudio();
          setOpen((o) => !o);
        }}
        aria-expanded={open}
        className="relative flex items-center gap-1.5 rounded-lg border border-ink-line px-3 py-1.5 text-sm font-semibold text-paper transition hover:border-tally hover:text-tally focus-visible:outline focus-visible:outline-2 focus-visible:outline-tally"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17l-6.1 3.4 1.5-6.8L2.2 9l6.9-.7L12 2z" />
        </svg>
        Quests
        {waiting > 0 && (
          <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-tally px-1 text-[11px] font-bold text-ink" aria-label={`${waiting} rewards ready`}>
            {waiting}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label="Quests"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
            className="panel fixed inset-x-3 top-16 z-50 max-h-[75dvh] overflow-y-auto p-4 shadow-2xl md:absolute md:inset-x-auto md:right-0 md:top-full md:mt-2 md:w-[22rem]"
          >
            <h2 className="font-display text-base font-bold tracking-tight">Quests</h2>
            <p className="mt-0.5 text-xs text-mist">Finish a goal, then claim free credits.</p>
            {note && (
              <p role="status" className={`mt-2 text-sm font-semibold ${note.kind === "ok" ? "text-tally" : "text-live"}`}>
                {note.text}
              </p>
            )}
            {quests === null ? (
              <p className="mt-4 text-sm text-mist">Loading...</p>
            ) : quests.length === 0 ? (
              <p className="mt-4 text-sm text-mist">No quests right now.</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {quests.map((q) => {
                  const done = finished(q);
                  const shown = Math.min(q.progress, q.target);
                  const pct = done ? 100 : Math.round((shown / q.target) * 100);
                  return (
                    <li key={q.id} className="rounded-xl border border-ink-line p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold">{q.title}</p>
                          {q.description && <p className="mt-0.5 text-xs text-mist">{q.description}</p>}
                        </div>
                        <span className="shrink-0 rounded-full bg-tally/15 px-2 py-0.5 text-xs font-bold text-tally">+{q.reward}</span>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-ink-line" role="progressbar" aria-valuemin={0} aria-valuemax={q.target} aria-valuenow={done ? q.target : shown}>
                        <motion.div className="h-full rounded-full bg-tally" initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.7, ease: "easeOut" }} />
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-3">
                        <span className="text-xs tabular-nums text-mist">
                          {done ? "Claimed" : `${shown} / ${q.target}`}
                          {q.repeatable && q.claims > 0 && !done ? ` · claimed ${q.claims}×` : ""}
                        </span>
                        {!done && (
                          <button
                            type="button"
                            disabled={!ready(q) || busy === q.id}
                            onClick={() => claim(q)}
                            className={ready(q) ? "btn-tally px-3 py-1 text-xs" : "rounded-lg border border-ink-line px-3 py-1 text-xs text-mist opacity-60"}
                          >
                            {busy === q.id ? "Claiming..." : ready(q) ? "Claim" : "In progress"}
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
