"use client";

import { useEffect, useState } from "react";

// The look of the site. Saved in this browser (like the sound settings), applied to every page.
export type ThemeName = "default" | "christmas";
export type ThemePrefs = { theme: ThemeName; snow: boolean; calm: boolean };
const KEY = "autotube-theme";
// Christmas is the look everyone starts with. `v: 2` marks a choice made after that change, so older saved choices are replaced once.
const DEFAULT: ThemePrefs = { theme: "christmas", snow: true, calm: false };

export function getThemePrefs(): ThemePrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<ThemePrefs> & { v?: number };
      if (p.v !== 2) return { ...DEFAULT, snow: p.snow !== false, calm: p.calm === true };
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
    localStorage.setItem(KEY, JSON.stringify({ ...next, v: 2 }));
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
