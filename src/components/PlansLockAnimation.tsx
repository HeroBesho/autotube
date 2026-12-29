"use client";

import { motion, useReducedMotion } from "framer-motion";
import Padlock from "@/components/Padlock";

// Plays when someone presses a locked feature: the plan cards slide in from both sides and lock into place,
// a padlock drops between them and clicks shut, then "Subscribe for more" appears.
const PLANS = [
  { name: "Free", note: "What you have now", from: -90 },
  { name: "Pro", note: "Everything unlocked", from: 90 },
];

export default function PlansLockAnimation() {
  const calm = useReducedMotion();
  const t = (d: number) => ({ delay: calm ? 0 : d, duration: calm ? 0 : 0.45, type: "spring" as const, stiffness: 380, damping: 24 });
  return (
    <div className="relative mx-auto flex h-44 w-full max-w-[17rem] items-center justify-center" aria-hidden="true">
      {PLANS.map((p, i) => (
        <motion.div
          key={p.name}
          className={`absolute top-3 w-[7.6rem] rounded-xl border px-3 py-4 text-left ${i === 1 ? "border-tally bg-tally/10" : "border-ink-line bg-ink"}`}
          style={{ left: i === 0 ? 0 : undefined, right: i === 1 ? 0 : undefined }}
          initial={{ x: p.from, opacity: 0, rotate: i === 0 ? -8 : 8 }}
          animate={{ x: 0, opacity: 1, rotate: 0 }}
          transition={t(0.1 + i * 0.12)}
        >
          <div className="font-display text-base font-bold">{p.name}</div>
          <div className="mt-1 text-xs text-mist">{p.note}</div>
          <div className="mt-3 h-1.5 w-3/4 rounded-full bg-ink-line" />
          <div className="mt-1.5 h-1.5 w-1/2 rounded-full bg-ink-line" />
        </motion.div>
      ))}
      <motion.div
        className="absolute left-1/2 top-9 -translate-x-1/2"
        initial={{ y: -70, opacity: 0, scale: 1.25 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        transition={{ delay: calm ? 0 : 0.7, duration: calm ? 0 : 0.35, type: "spring", stiffness: 520, damping: 20 }}
      >
        <Padlock size={92} />
      </motion.div>
      <motion.div
        className="absolute inset-x-0 bottom-0 text-center text-sm font-semibold text-tally"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: calm ? 0 : 1.05, duration: calm ? 0 : 0.3 }}
      >
        Subscribe for more
      </motion.div>
    </div>
  );
}
