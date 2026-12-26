"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { MotionConfig } from "framer-motion";
import CursorRing from "@/components/CursorRing";
import { LockProvider } from "@/components/LockPrompt";

export type StudioSettings = { animations: boolean; cursor: boolean; confetti: boolean };
const DEFAULTS: StudioSettings = { animations: true, cursor: true, confetti: true };
const KEY = "autotube-settings";

type Ctx = { settings: StudioSettings; set: (patch: Partial<StudioSettings>) => void };
const SettingsContext = createContext<Ctx>({ settings: DEFAULTS, set: () => {} });
export const useStudioSettings = () => useContext(SettingsContext);

// Wraps the whole studio. Animations follow the visitor's own settings and their device's reduced-motion setting.
export default function StudioShell({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<StudioSettings>(DEFAULTS);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setSettings({ ...DEFAULTS, ...JSON.parse(raw) });
    } catch {
      /* storage can be blocked; the defaults are fine */
    }
  }, []);

  useEffect(() => {
    document.documentElement.dataset.motion = settings.animations ? "on" : "off";
  }, [settings.animations]);

  // A soft light ripple from the exact spot of every button press.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!settings.animations || e.button > 0) return;
      const btn = (e.target as Element | null)?.closest<HTMLElement>(".btn-tally,.btn-ghost,.btn-ink,.btn-outline-light,.btn-base");
      if (!btn || (btn as HTMLButtonElement).disabled) return;
      const r = btn.getBoundingClientRect();
      const d = Math.max(r.width, r.height) * 2;
      const dot = document.createElement("span");
      dot.className = "ripple-dot";
      dot.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
      if (getComputedStyle(btn).position === "static") btn.style.position = "relative";
      btn.style.overflow = "hidden";
      btn.appendChild(dot);
      setTimeout(() => dot.remove(), 600);
    };
    document.addEventListener("pointerdown", onDown, { passive: true });
    return () => document.removeEventListener("pointerdown", onDown);
  }, [settings.animations]);

  const set = useCallback((patch: Partial<StudioSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const value = useMemo(() => ({ settings, set }), [settings, set]);

  return (
    <SettingsContext.Provider value={value}>
      <MotionConfig reducedMotion={settings.animations ? "user" : "always"}>
        {settings.cursor && settings.animations && <CursorRing />}
        <LockProvider>{children}</LockProvider>
      </MotionConfig>
    </SettingsContext.Provider>
  );
}
