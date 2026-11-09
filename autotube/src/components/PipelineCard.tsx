"use client";

import { motion } from "framer-motion";
import { STAGE_INDEX, STATUS_LABELS } from "@/lib/video-status";

const STEPS = ["Queued", "Write", "Safety", "Render", "Voice", "Upload", "Live"];

type Props = { video: { title: string | null; prompt: string | null; status: string } | null };

// Shows the video that is being made right now, one segment per stage.
export default function PipelineCard({ video }: Props) {
  const stage = video ? STAGE_INDEX[video.status] ?? 0 : -1;
  const label = video ? STATUS_LABELS[video.status]?.text ?? "Working" : "Idle";

  return (
    <motion.section
      aria-live="polite"
      className="panel p-6"
      initial={{ opacity: 0.3, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, delay: 0.1, ease: "easeOut" }}
      whileHover={{ y: -3 }}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <p className="text-sm text-mist">Now making</p>
          <p className={`mt-0.5 break-words font-display text-xl font-bold tracking-tight ${video ? "" : "text-mist"}`}>
            {video ? video.title ?? video.prompt ?? "Choosing an idea..." : "Nothing is being made right now"}
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold ${
            video ? "bg-tally/15 text-tally" : "bg-ink-line text-mist"
          }`}
        >
          {label}
        </span>
      </div>

      <div className="mt-5 grid grid-cols-7 gap-1.5">
        {STEPS.map((name, i) => {
          const filled = i < stage;
          const now = i === stage;
          return (
            <div key={name} className="min-w-0">
              <div className="relative h-1.5 overflow-hidden rounded-full bg-ink-line">
                <motion.div
                  className={`absolute inset-0 origin-left rounded-full ${now ? "shimmer" : "bg-tally"}`}
                  initial={false}
                  animate={{ scaleX: filled || now ? 1 : 0 }}
                  transition={{ duration: 0.6, ease: [0.3, 0.7, 0.3, 1] }}
                />
              </div>
              <span className={`mt-2 hidden truncate text-[11px] sm:block ${now ? "font-semibold text-tally" : "text-mist"}`}>{name}</span>
            </div>
          );
        })}
      </div>
      {stage >= 0 && (
        <p className="mt-3 text-xs font-semibold text-tally sm:hidden">
          Step {Math.min(stage + 1, STEPS.length)} of {STEPS.length}: {STEPS[Math.min(stage, STEPS.length - 1)]}
        </p>
      )}
    </motion.section>
  );
}
