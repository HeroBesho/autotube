"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import AnimatedNumber from "@/components/AnimatedNumber";

type Props = {
  planName: string;
  used: number;
  limit: number | null;
  credits: number;
  unlimited?: boolean;
  autopilot: boolean;
  nextRunAt: string | null;
};

const pad = (n: number) => (n < 10 ? `0${n}` : String(n));

function countdown(target: number, now: number) {
  const s = Math.max(0, Math.floor((target - now) / 1000));
  if (s === 0) return "Starting";
  const h = Math.floor(s / 3600);
  if (h > 99) return `${Math.floor(h / 24)}d ${h % 24}h`;
  return `${pad(h)}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

export default function StudioHero({ planName, used, limit, credits, unlimited, autopilot, nextRunAt }: Props) {
  const [greeting, setGreeting] = useState("Welcome back");
  const [now, setNow] = useState<number | null>(null);
  const running = autopilot && Boolean(nextRunAt);

  useEffect(() => {
    const h = new Date().getHours();
    setGreeting(h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening");
  }, []);

  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);

  const frac = limit ? Math.min(1, used / limit) : 1;
  const next = !running ? "Off" : now === null ? "..." : countdown(new Date(nextRunAt as string).getTime(), now);

  return (
    <motion.section
      aria-label="Today at a glance"
      className="panel relative flex flex-wrap items-center justify-between gap-x-10 gap-y-6 overflow-hidden p-5 sm:p-6"
      initial={{ opacity: 0.3, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, ease: "easeOut" }}
      whileHover={{ y: -3 }}
    >
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute -right-28 -top-56 h-[420px] w-[420px] bg-[radial-gradient(closest-side,rgba(217,30,43,0.55),transparent)]"
        animate={{ x: [0, -140], y: [0, 70], scale: [1, 1.2] }}
        transition={{ duration: 14, repeat: Infinity, repeatType: "reverse", ease: "easeInOut" }}
      />

      <div className="relative">
        <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">{greeting}</h1>
        <p className="mt-1.5 text-sm text-mist">
          {planName} plan. Autopilot is {running ? "running" : "off"}.
        </p>
      </div>

      <div className="relative flex flex-wrap items-center gap-x-9 gap-y-6">
        <div className="flex items-center gap-3.5">
          <div className="relative grid h-[84px] w-[84px] place-items-center">
            <svg viewBox="0 0 80 80" className="absolute inset-0" aria-hidden="true">
              <circle cx="40" cy="40" r="34" fill="none" stroke="#4a1b1b" strokeWidth="7" />
              <g transform="rotate(-90 40 40)">
                <motion.circle
                  cx="40"
                  cy="40"
                  r="34"
                  fill="none"
                  stroke={limit ? "#ffc933" : "#ff5a36"}
                  strokeWidth="7"
                  strokeLinecap="round"
                  initial={{ pathLength: 0 } as never}
                  animate={{ pathLength: frac } as never}
                  transition={{ duration: 0.9, ease: [0.3, 0.7, 0.3, 1] }}
                />
              </g>
            </svg>
            <span className="relative font-display text-xl font-bold tabular-nums">{limit ? `${used}/${limit}` : used}</span>
          </div>
          <span className="max-w-[9ch] text-sm text-mist">videos made today</span>
        </div>

        <div>
          <p className="font-display text-[40px] font-extrabold leading-none tabular-nums">
            {unlimited ? <span className="text-tally">Unlimited</span> : <AnimatedNumber value={credits} from={0} showDelta />}
          </p>
          <p className="mt-1.5 text-sm text-mist">{unlimited ? "credits" : "credits left"}</p>
        </div>

        <div>
          <p className="pt-1.5 font-display text-3xl font-extrabold leading-none tabular-nums">{next}</p>
          <p className="mt-1.5 text-sm text-mist">until the next autopilot video</p>
        </div>
      </div>
    </motion.section>
  );
}
