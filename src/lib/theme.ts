"use client";

import { useEffect, useState } from "react";

// The look of the site. Saved in this browser (like the sound settings), applied to every page.
export type ThemeName = "default" | "christmas";
export type ThemePrefs = { theme: ThemeName; snow: boolean; calm: boolean };
const KEY = "autotube-theme";
const DEFAULT: ThemePrefs = { theme: "default", snow: true, calm: false };

export function getThemePrefs(): ThemePrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<ThemePrefs>;
      return { theme: p.theme === "christmas" ? "christmas" : "default", snow: p.snow !== false, calm: p.calm === true };
    }
  } catch {
    /* storage can be blocked; the default look is fine */
  }
  return DEFAULT;
}

export function setThemePrefs(patch: Partial<ThemePrefs>) {
  const next = { ...getThemePrefs(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent("autotube-theme", { detail: next }));
}

export function useThemePrefs(): ThemePrefs {
  const [p, setP] = useState<ThemePrefs>(DEFAULT);
  useEffect(() => {
    setP(getThemePrefs());
    const on = () => setP(getThemePrefs());
    window.addEventListener("autotube-theme", on);
    window.addEventListener("storage", on);
    return () => {
      window.removeEventListener("autotube-theme", on);
      window.removeEventListener("storage", on);
    };
  }, []);
  return p;
}
