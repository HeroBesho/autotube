"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getKind, kindsFor, EDGE_VOICES, type BackupSlot } from "@/lib/providers";

const TEXT: Record<BackupSlot, { title: string; blurb: string; none: string }> = {
  script: { title: "1b. Backup script writer (optional)", blurb: "If your main writer is busy or out of free requests, this one takes over automatically, so videos stop failing for that reason.", none: "Save your main script writer above first." },
  voice: { title: "2b. Backup voice (optional)", blurb: "If your main voice fails or runs out of free characters, this one speaks instead. The free Edge voice is always the last fallback.", none: "" },
  art: { title: "4b. Backup Drawing AI (optional)", blurb: "A second painter with its own free limit. When your main Drawing AI is used up for the day, this one paints the rest, so videos keep being made instead of waiting until tomorrow.", none: "" },
  video: { title: "3b. Backup visuals (optional)", blurb: "If your main picture or clip provider fails or runs out, this one is used for that scene before falling back to text graphics.", none: "" },
};

// A second script writer. It takes over by itself whenever the main one fails or is overloaded.
export default function BackupWriter({ backupKind, hasMain, slot = "script" }: { backupKind: string | null; hasMain: boolean; slot?: BackupSlot }) {
  const router = useRouter();
  const options = kindsFor(slot).filter((k) => !(slot === "art" && k.id === "cloudflare"));
  const [kind, setKind] = useState(backupKind && getKind(backupKind) ? backupKind : slot === "script" ? "groq" : slot === "voice" ? "elevenlabs" : slot === "art" ? "art-api" : "pexels");
  const info = getKind(kind)!;
  const [key, setKey] = useState("");
  const [baseUrl, setBaseUrl] = useState(info.defaults.baseUrl ?? "");
  const [model, setModel] = useState(info.defaults.model ?? "");
  const [voice, setVoice] = useState(info.defaults.voice ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  function pick(id: string) {
    const k = getKind(id)!;
    setKind(id);
    setBaseUrl(k.defaults.baseUrl ?? "");
    setModel(k.defaults.model ?? "");
    setVoice(k.defaults.voice ?? "");
    setKey("");
  }

  async function save() {
    if (info.needsKey && !key.trim()) return setMsg({ kind: "error", text: "Paste your key first." });
    setBusy(true);
    const res = await fetch("/api/keys/backup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slot,
        kind,
        key: key.trim() || undefined,
        voice: info.fields.includes("voice") ? voice.trim() : undefined,
        baseUrl: info.fields.includes("baseUrl") ? baseUrl.trim() : undefined,
        model: info.fields.includes("model") ? model.trim() : undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setMsg({ kind: "error", text: data.error ?? "Could not save." });
    setKey("");
    setMsg({ kind: "ok", text: info.needsKey ? "Backup saved and checked." : "Backup saved." });
    router.refresh();
  }

  async function remove() {
    setBusy(true);
    await fetch(`/api/keys/backup?slot=${slot}`, { method: "DELETE" });
    setBusy(false);
    setMsg({ kind: "ok", text: "Backup removed." });
    router.refresh();
  }

  return (
    <li className="panel p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold tracking-tight">{TEXT[slot].title}</h2>
          <p className="mt-0.5 max-w-[60ch] text-sm text-mist">
            {TEXT[slot].blurb}
          </p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${backupKind ? "bg-emerald-400/15 text-emerald-300" : "bg-ink-line text-mist"}`}>
          {backupKind ? `Using ${getKind(backupKind)?.name ?? backupKind}` : "Not set"}
        </span>
      </div>

      {!hasMain ? (
        <p className="mt-4 text-sm text-mist">{TEXT[slot].none}</p>
      ) : (
        <div className="mt-4 space-y-3">
          <div>
            <label htmlFor="backup-kind" className="text-sm font-semibold">
              Provider
            </label>
            <select id="backup-kind" value={kind} onChange={(e) => pick(e.target.value)} className="field mt-1 w-full max-w-md">
              {options.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name}
                  {k.free ? " - free" : ""}
                </option>
              ))}
            </select>
            <p className="mt-1 text-sm text-mist">Choose a different provider from the main one.</p>
          </div>
          {info.link && (
            <a href={info.link} target="_blank" rel="noreferrer" className="inline-block text-sm font-semibold text-tally underline underline-offset-2">
              {info.linkLabel}
            </a>
          )}
          {info.fields.includes("baseUrl") && (
            <div>
              <label htmlFor="backup-base" className="text-sm text-mist">Provider address (https://...)</label>
              <input id="backup-base" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} className="field mt-1 w-full max-w-md" />
            </div>
          )}
          {info.fields.includes("model") && (
            <div>
              <label htmlFor="backup-model" className="text-sm text-mist">Model name</label>
              <input id="backup-model" value={model} onChange={(e) => setModel(e.target.value)} className="field mt-1 w-full max-w-md" />
            </div>
          )}
          {info.fields.includes("voice") && (
            <div>
              <label htmlFor="backup-voice" className="text-sm text-mist">Voice name</label>
              <input id="backup-voice" value={voice} onChange={(e) => setVoice(e.target.value)} list={info.id === "edge" ? "backup-edge-voices" : undefined} className="field mt-1 w-full max-w-md" />
              {info.id === "edge" && (
                <datalist id="backup-edge-voices">
                  {EDGE_VOICES.map((v) => (
                    <option key={v} value={v} />
                  ))}
                </datalist>
              )}
            </div>
          )}
          <div className="flex flex-wrap gap-3">
            {info.needsKey && <label htmlFor="backup-key" className="sr-only">Backup API key</label>}
            {info.needsKey && <input
              id="backup-key"
              type="password"
              autoComplete="off"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder={backupKind ? "Paste a new key to replace it" : info.placeholder ?? "Paste your key"}
              className="field min-w-[14rem] flex-1"
            />}
            <button onClick={save} disabled={busy} className="btn-tally">
              {busy ? "Checking..." : "Save backup"}
            </button>
            {backupKind && (
              <button onClick={remove} disabled={busy} className="btn-ghost">
                Remove
              </button>
            )}
          </div>
          <p role="status" className={`min-h-[1.25rem] text-sm ${msg?.kind === "error" ? "text-live" : "text-tally"}`}>
            {msg?.text}
          </p>
        </div>
      )}
    </li>
  );
}
