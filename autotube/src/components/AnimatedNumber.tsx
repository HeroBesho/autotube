"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";

// Shows a number and counts to the new value whenever it changes.
// With showDelta, a small +/- figure floats up after each change.
export default function AnimatedNumber({
  value,
  from,
  showDelta = false,
  className,
}: {
  value: number;
  from?: number;
  showDelta?: boolean;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(from ?? value);
  const text = useTransform(mv, (v) => Math.round(v));
  const prev = useRef(from ?? value);
  const [delta, setDelta] = useState(0);

  useEffect(() => {
    const before = prev.current;
    prev.current = value;
    if (showDelta && from === undefined && value !== before) setDelta(value - before);
    const controls = animate(mv, value, { duration: reduce ? 0 : 0.7, ease: "easeOut" });
    return () => controls.stop();
  }, [value, reduce, showDelta, from, mv]);

  return (
    <span className="relative inline-block">
      <motion.span className={className}>{text}</motion.span>
      <AnimatePresence>
        {delta !== 0 && (
          <motion.span
            key={`${value}-${delta}`}
            className="pointer-events-none absolute -top-2 left-0 text-sm font-bold"
            style={{ color: delta > 0 ? "#6ee7b7" : "#ff4545" }}
            initial={{ opacity: 1, y: 0 }}
            animate={{ opacity: 0, y: -28 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.1, ease: "easeOut" }}
            onAnimationComplete={() => setDelta(0)}
          >
            {delta > 0 ? "+" : ""}
            {delta}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}
