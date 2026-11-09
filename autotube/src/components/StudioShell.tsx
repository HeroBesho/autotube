"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { MotionConfig } from "framer-motion";
import CursorRing from "@/components/CursorRing";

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
        {children}
      </MotionConfig>
    </SettingsContext.Provider>
  );
}
