"use client";

import { useEffect, useState } from "react";
// Small sound engine. Every sound is made by the browser itself (no files to download), and it obeys the person's sound setting.
export type SoundName = "lock" | "unlock" | "claim" | "click" | "error" | "tab" | "select" | "open" | "close" | "success" | "generate" | "credit" | "config" | "jingle" | "snowroll" | "snowpat" | "snowpop" | "crumble";
export type SoundPrefs = { on: boolean; volume: number };
const KEY = "autotube-sound";
const DEFAULT: SoundPrefs = { on: true, volume: 0.6 };

export function getSoundPrefs(): SoundPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<SoundPrefs>;
      return { on: p.on !== false, volume: typeof p.volume === "number" ? Math.min(1, Math.max(0, p.volume)) : DEFAULT.volume };
    }
  } catch {
    /* storage can be blocked; the defaults are fine */
  }
  return DEFAULT;
}

/** Re-renders a component whenever the sound settings change (in this tab or another). */
export function useSoundPrefs(): SoundPrefs {
  const [p, setP] = useState<SoundPrefs>(DEFAULT);
  useEffect(() => {
    setP(getSoundPrefs());
    const on = () => setP(getSoundPrefs());
    window.addEventListener("autotube-sound", on);
    window.addEventListener("storage", on);
    return () => {
      window.removeEventListener("autotube-sound", on);
      window.removeEventListener("storage", on);
    };
  }, []);
  return p;
}

export function setSoundPrefs(patch: Partial<SoundPrefs>) {
  const next = { ...getSoundPrefs(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent("autotube-sound", { detail: next }));
}

let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
    } catch {
      return null;
    }
  }
  return ctx;
}

// Browsers only allow sound after the person has pressed or tapped something. Call this from any press.
export function unlockAudio() {
  const c = audio();
  if (c && c.state === "suspended") void c.resume().catch(() => undefined);
}

/** True when a sound would be heard right now (sound on, and the browser allows it). */
export function canPlay(): boolean {
  const c = audio();
  return Boolean(c && c.state === "running" && getSoundPrefs().on && getSoundPrefs().volume > 0);
}

function noise(c: AudioContext, at: number, dur: number, freq: number, gain: number, out: AudioNode) {
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const bp = c.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = freq;
  bp.Q.value = 4;
  const g = c.createGain();
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(bp).connect(g).connect(out);
  src.start(at);
}

function ping(c: AudioContext, at: number, freq: number, dur: number, gain: number, out: AudioNode, type: OscillatorType = "sine") {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  const g = c.createGain();
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(out);
  o.start(at);
  o.stop(at + dur + 0.02);
}

// One metal clink: a short rattle of noise plus two ringing tones that are not quite in tune, which sounds like steel.
function clink(c: AudioContext, at: number, out: AudioNode, level = 1) {
  const f = 1800 + Math.random() * 1600;
  noise(c, at, 0.05, f, 0.5 * level, out);
  ping(c, at, f, 0.12, 0.18 * level, out);
  ping(c, at, f * 1.51, 0.09, 0.1 * level, out);
}

// Sleigh bells: a quick run of high, bright, slightly out-of-tune pings with a shimmer of noise.
function bells(c: AudioContext, at: number, out: AudioNode, n: number) {
  const notes = [1568, 1318, 1568, 1760, 1568, 1318, 1046, 1318];
  for (let i = 0; i < n; i++) {
    const d = at + i * 0.11;
    ping(c, d, notes[i % notes.length], 0.22, 0.16, out, "sine");
    ping(c, d, notes[i % notes.length] * 2.76, 0.12, 0.05, out, "sine");
    noise(c, d, 0.07, 6500, 0.12, out);
  }
}

export function playSound(name: SoundName, level = 1) {
  const prefs = getSoundPrefs();
  if (!prefs.on || prefs.volume <= 0) return;
  const c = audio();
  if (!c || c.state !== "running") return;
  const master = c.createGain();
  master.gain.value = prefs.volume * 0.5 * Math.max(0, Math.min(1.5, level));
  master.connect(c.destination);
  const t = c.currentTime + 0.01;
  if (name === "lock") {
    // two plan cards snapping together, then the padlock clicking shut
    ping(c, t, 160, 0.12, 0.4, master);
    ping(c, t + 0.1, 180, 0.12, 0.35, master);
    noise(c, t + 0.1, 0.04, 1200, 0.35, master);
    clink(c, t + 0.2, master, 1.1);
    ping(c, t + 0.22, 120, 0.18, 0.45, master); // heavy thunk
  } else if (name === "unlock") {
    clink(c, t, master, 1);
    ping(c, t + 0.05, 150, 0.1, 0.3, master);
    [0.14, 0.22, 0.3].forEach((d) => clink(c, t + d, master, 0.6));
  } else if (name === "claim") {
    ping(c, t, 880, 0.25, 0.4, master, "triangle");
    ping(c, t + 0.09, 1320, 0.35, 0.4, master, "triangle");
    ping(c, t + 0.18, 1760, 0.45, 0.3, master, "triangle");
    if (document.documentElement.dataset.theme === "christmas") bells(c, t + 0.3, master, 3);
  } else if (name === "tab") {
    ping(c, t, 520, 0.06, 0.2, master, "triangle");
    ping(c, t + 0.045, 780, 0.07, 0.18, master, "triangle");
  } else if (name === "select") {
    ping(c, t, 990, 0.045, 0.22, master, "sine");
  } else if (name === "open") {
    ping(c, t, 420, 0.09, 0.18, master, "sine");
    ping(c, t + 0.06, 630, 0.12, 0.18, master, "sine");
  } else if (name === "close") {
    ping(c, t, 630, 0.07, 0.16, master, "sine");
    ping(c, t + 0.05, 420, 0.1, 0.16, master, "sine");
  } else if (name === "success") {
    ping(c, t, 660, 0.12, 0.3, master, "triangle");
    ping(c, t + 0.1, 990, 0.2, 0.3, master, "triangle");
  } else if (name === "generate") {
    // a rising whoosh and a bright finish: a video has started
    [0, 0.06, 0.12, 0.18].forEach((d, i) => ping(c, t + d, 440 * Math.pow(1.26, i), 0.14, 0.26, master, "triangle"));
    noise(c, t, 0.25, 3000, 0.18, master);
    ping(c, t + 0.26, 1760, 0.3, 0.22, master, "sine");
  } else if (name === "credit") {
    // two soft coin ticks: credits were spent
    ping(c, t, 1320, 0.07, 0.22, master, "square");
    ping(c, t + 0.08, 1760, 0.1, 0.2, master, "square");
  } else if (name === "config") {
    ping(c, t, 600, 0.05, 0.2, master, "triangle");
    ping(c, t + 0.05, 900, 0.08, 0.2, master, "triangle");
  } else if (name === "jingle") {
    bells(c, t, master, 6);
  } else if (name === "snowroll") {
    // a soft squeaky crunch of packing snow
    noise(c, t, 0.07, 1700 + Math.random() * 900, 0.32, master);
    noise(c, t + 0.02, 0.05, 3800, 0.12, master);
  } else if (name === "snowpat") {
    // a ball landing on another: a dull pat and a little crunch
    ping(c, t, 130, 0.12, 0.35, master);
    noise(c, t, 0.09, 900, 0.4, master);
  } else if (name === "snowpop") {
    ping(c, t, 520, 0.05, 0.2, master, "triangle");
    noise(c, t, 0.05, 2400, 0.25, master);
  } else if (name === "crumble") {
    // a burst of crunch followed by chunks hitting the floor
    ping(c, t, 90, 0.2, 0.5, master);
    noise(c, t, 0.16, 1200, 0.6, master);
    noise(c, t + 0.03, 0.12, 3200, 0.3, master);
    for (let i = 0; i < 6; i++) noise(c, t + 0.1 + Math.random() * 0.45, 0.05, 700 + Math.random() * 1400, 0.22, master);
  } else if (name === "error") {
    ping(c, t, 190, 0.18, 0.4, master, "square");
    ping(c, t + 0.12, 150, 0.22, 0.4, master, "square");
  } else {
    ping(c, t, 700, 0.05, 0.25, master, "triangle");
  }
}
