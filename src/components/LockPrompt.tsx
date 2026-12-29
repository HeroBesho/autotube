"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import Padlock from "@/components/Padlock";
import PlansLockAnimation from "@/components/PlansLockAnimation";
import { playSound, unlockAudio } from "@/lib/sound";

type Target = { id: string; label: string; kind?: "tab" | "category" | "card" };
type Ctx = { ask: (t: Target) => void };
const LockContext = createContext<Ctx>({ ask: () => {} });
/** Call ask({id,label}) when someone presses a feature their plan does not include. */
export const useLock = () => useContext(LockContext);

// The "Subscribe to unlock this feature" message. It never moves the page by itself: the person chooses.
export function LockProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [target, setTarget] = useState<Target | null>(null);
  const btn = useRef<HTMLButtonElement>(null);

  const ask = useCallback((t: Target) => {
    unlockAudio();
    setTarget(t);
    // the plans slide in, then the padlock drops and clicks shut: the sound lands with the padlock
    setTimeout(() => playSound("lock"), 760);
  }, []);
  const close = useCallback(() => setTarget(null), []);

  useEffect(() => {
    if (!target) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("keydown", key);
    btn.current?.focus();
    return () => document.removeEventListener("keydown", key);
  }, [target, close]);

  const value = useMemo(() => ({ ask }), [ask]);
  return (
    <LockContext.Provider value={value}>
      {children}
      <AnimatePresence>
        {target && (
          <motion.div
            className="fixed inset-0 z-[90] grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={close}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="lock-title"
              className="panel max-h-[90dvh] w-full max-w-sm overflow-y-auto p-6 text-center"
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.97 }}
              transition={{ type: "spring", stiffness: 420, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
            >
              <PlansLockAnimation />
              <h2 id="lock-title" className="mt-2 font-display text-xl font-bold tracking-tight">
                {target.label} is locked
              </h2>
              <p className="mt-2 text-sm text-mist">Subscribe to unlock this feature.</p>
              <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
                <button
                  ref={btn}
                  type="button"
                  className="btn-tally"
                  onClick={() => {
                    const t = target;
                    close();
                    router.push(`/studio/plan?locked=${encodeURIComponent(t.id)}&label=${encodeURIComponent(t.label)}`);
                  }}
                >
                  See plans
                </button>
                <button type="button" className="btn-ghost" onClick={close}>
                  Not now
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </LockContext.Provider>
  );
}

// Wraps a card or section the person's plan does not include. It stays visible and unchanged underneath,
// dimmed, with a padlock over it. Pressing it asks to subscribe. When the plan includes it, `locked` turns false and it works again.
export function Lockable({ locked, id, label, children, className = "", as = "div" }: { locked: boolean; id: string; label: string; children: React.ReactNode; className?: string; as?: "div" | "li" }) {
  const { ask } = useLock();
  const Tag = as;
  if (!locked) return <>{children}</>;
  return (
    <Tag className={`lock-card ${className}`}>
      <div className="lock-body" aria-hidden="true" {...({ inert: "" } as Record<string, string>)}>
        {children}
      </div>
      <button type="button" className="lock-veil" onClick={() => ask({ id, label })} aria-label={`${label} is locked. Subscribe to unlock this feature.`}>
        <span className="flex flex-col items-center gap-1">
          <Padlock size={96} />
          <span className="rounded-full bg-ink/80 px-3 py-1 text-xs font-semibold text-tally">Subscribe to unlock</span>
        </span>
      </button>
    </Tag>
  );
}
