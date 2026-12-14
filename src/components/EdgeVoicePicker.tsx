"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { EDGE_VOICES } from "@/lib/providers";

type V = { name: string; locale: string; gender: string; label: string };
const FALLBACK: V[] = EDGE_VOICES.map((name) => ({ name, locale: name.split("-").slice(0, 2).join("-"), gender: "", label: name }));
let loaded: V[] | null = null;

const LANGS: Record<string, string> = {
  ar: "Arabic", en: "English", fr: "French", es: "Spanish", de: "German", it: "Italian", pt: "Portuguese", tr: "Turkish", ru: "Russian",
  hi: "Hindi", ja: "Japanese", ko: "Korean", zh: "Chinese", id: "Indonesian", nl: "Dutch", pl: "Polish", sv: "Swedish", uk: "Ukrainian",
  fa: "Persian", ur: "Urdu", he: "Hebrew", vi: "Vietnamese", th: "Thai", el: "Greek", cs: "Czech", ro: "Romanian", hu: "Hungarian",
};

// Pick a free Edge voice by listening: choose a language, press Play on any voice, and select the one you like.
export default function EdgeVoicePicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [voices, setVoices] = useState<V[]>(loaded ?? FALLBACK);
  const [lang, setLang] = useState((value || "en-US").slice(0, 2));
  const [gender, setGender] = useState("");
  const [playing, setPlaying] = useState<string | null>(null);
  const [error, setError] = useState("");
  const audio = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (loaded) return;
    fetch("/api/voice/edge?list=1")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { voices?: V[] } | null) => {
        if (d?.voices?.length) {
          loaded = d.voices;
          setVoices(d.voices);
        }
      })
      .catch(() => {});
    return () => audio.current?.pause();
  }, []);

  const langs = useMemo(() => Array.from(new Set<string>(voices.map((v) => v.locale.slice(0, 2)))).sort((a: string, b: string) => (LANGS[a] ?? a).localeCompare(LANGS[b] ?? b)), [voices]);
  const shown = voices.filter((v) => v.locale.startsWith(lang) && (!gender || v.gender === gender));

  function play(name: string) {
    setError("");
    audio.current?.pause();
    if (playing === name) return setPlaying(null);
    const a = new Audio(`/api/voice/edge?voice=${encodeURIComponent(name)}`);
    audio.current = a;
    setPlaying(name);
    a.onended = () => setPlaying((p) => (p === name ? null : p));
    a.onerror = () => {
      setPlaying(null);
      setError("Could not play that voice sample. Try again in a moment.");
    };
    a.play().catch(() => {
      setPlaying(null);
      setError("Could not play that voice sample. Try again in a moment.");
    });
  }

  return (
    <div className="mt-1 w-full max-w-md space-y-2">
      <div className="flex flex-wrap gap-2">
        <select aria-label="Language" className="field" value={lang} onChange={(e) => setLang(e.target.value)}>
          {langs.map((l) => <option key={l} value={l}>{LANGS[l] ?? l}</option>)}
        </select>
        <select aria-label="Voice type" className="field" value={gender} onChange={(e) => setGender(e.target.value)}>
          <option value="">All voices</option>
          <option value="Male">Male</option>
          <option value="Female">Female</option>
        </select>
      </div>
      <ul className="max-h-64 divide-y divide-ink-line overflow-y-auto rounded-lg border border-ink-line">
        {shown.map((v) => {
          const on = v.name === value;
          return (
            <li key={v.name} className={`flex items-center gap-2 px-3 py-2 text-sm ${on ? "bg-tally/10" : ""}`}>
              <button type="button" onClick={() => play(v.name)} className="btn-ghost shrink-0 !px-3 !py-1 text-xs" aria-label={`${playing === v.name ? "Stop" : "Play"} ${v.name}`}>
                {playing === v.name ? "Stop" : "Play"}
              </button>
              <span className="min-w-0 flex-1 break-words">
                {v.label}
                <span className="block text-xs text-mist">{v.name}{v.gender ? `, ${v.gender.toLowerCase()}` : ""}</span>
              </span>
              <button type="button" onClick={() => onChange(v.name)} className={`shrink-0 text-xs font-semibold ${on ? "text-tally" : "text-snow underline underline-offset-2"}`} aria-pressed={on}>
                {on ? "Chosen" : "Choose"}
              </button>
            </li>
          );
        })}
        {shown.length === 0 && <li className="px-3 py-3 text-sm text-mist">No voices for this choice.</li>}
      </ul>
      <p className="text-xs text-mist">Chosen voice: <span className="font-semibold text-snow">{value || "none yet"}</span></p>
      {error && <p role="alert" className="text-xs text-live">{error}</p>}
    </div>
  );
}
