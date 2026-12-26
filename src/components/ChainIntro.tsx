"use client";

import { useEffect, useState } from "react";
import ChainLock from "@/components/ChainLock";
import { canPlay, getSoundPrefs, playSound, setSoundPrefs, unlockAudio } from "@/lib/sound";

const SEEN = "autotube-intro";

// A short cinematic chain-lock moment when someone enters the site (once per visit). Click anywhere to skip.
// Browsers only allow sound after a press, so when sound is not allowed yet it plays silently and the first press makes the sound.
export default function ChainIntro() {
  const [show, setShow] = useState(false);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    let seen = false;
    try {
      seen = sessionStorage.getItem(SEEN) === "1";
      sessionStorage.setItem(SEEN, "1");
    } catch {
      /* private mode: just show it */
    }
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (seen || reduce) return;
    setMuted(!getSoundPrefs().on);
    setShow(true);
    unlockAudio();
    let played = false;
    const go = () => {
      if (played) return;
      unlockAudio();
      if (canPlay()) {
        played = true;
        playSound("chain");
      }
    };
    const t1 = setTimeout(go, 250);
    const press = () => go();
    window.addEventListener("pointerdown", press, { once: true });
    const t2 = setTimeout(() => setShow(false), 2400);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener("pointerdown", press);
    };
  }, []);

  if (!show) return null;
  return (
    <div
      className="chain-intro fixed inset-0 z-[100] grid place-items-center bg-[#0b0606]"
      role="dialog"
      aria-label="Welcome"
      onClick={() => setShow(false)}
    >
      <div className="flex flex-col items-center gap-3">
        <ChainLock size={180} play />
        <p className="font-display text-sm font-semibold uppercase tracking-[0.3em] text-tally/80">AutoTube</p>
      </div>
      <button
        type="button"
        className="absolute right-4 top-4 rounded-lg border border-ink-line px-3 py-1.5 text-xs font-semibold text-mist transition hover:text-paper"
        aria-pressed={muted}
        onClick={(e) => {
          e.stopPropagation();
          const next = !muted;
          setMuted(next);
          setSoundPrefs({ on: !next });
        }}
      >
        {muted ? "Sound off" : "Mute"}
      </button>
      <span className="absolute bottom-5 text-xs text-mist">Click to skip</span>
    </div>
  );
}
