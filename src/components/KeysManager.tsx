"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PROVIDERS, type ProviderId } from "@/lib/providers";

type Status = Partial<Record<ProviderId, { last4: string | null; label: string | null }>>;

export default function KeysManager({ status, youtubeFlag }: { status: Status; youtubeFlag?: string }) {
  const router = useRouter();
  const [values, setValues] = useState<Partial<Record<ProviderId, string>>>({});
  const [busy, setBusy] = useState<ProviderId | null>(null);
  const [messages, setMessages] = useState<Partial<Record<ProviderId, { kind: "ok" | "error"; text: string }>>>(() => {
    if (youtubeFlag === "connected") return { youtube: { kind: "ok", text: "Channel connected." } };
    if (youtubeFlag === "denied") return { youtube: { kind: "error", text: "Google access was not granted. Try again." } };
    if (youtubeFlag === "norefresh")
      return {
        youtube: {
          kind: "error",
          text: "Google did not give long-term access. Remove this app at myaccount.google.com/permissions, then connect again.",
        },
      };
    if (youtubeFlag === "nochannel")
      return {
        youtube: {
          kind: "error",
          text: "That Google account has no YouTube channel. Create one at youtube.com, or choose the account or Brand Account that owns your channel, then connect again.",
        },
      };
    if (youtubeFlag === "apidisabled")
      return {
        youtube: {
          kind: "error",
          text: "The YouTube Data API is not turned on in the Google Cloud project. Enable YouTube Data API v3 there, wait a minute, then connect again.",
        },
      };
    if (youtubeFlag === "noscope")
      return {
        youtube: {
          kind: "error",
          text: "Google did not give all the permissions. Connect again and tick every permission box on Google's screen.",
        },
      };
    if (youtubeFlag) return { youtube: { kind: "error", text: "Could not connect YouTube. Try again." } };
    return {};
  });

  function setMsg(id: ProviderId, kind: "ok" | "error", text: string) {
    setMessages((m) => ({ ...m, [id]: { kind, text } }));
  }

  async function save(id: ProviderId) {
    const key = values[id]?.trim();
    if (!key) return setMsg(id, "error", "Paste your key first.");
    setBusy(id);
    const res = await fetch("/api/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: id, key }),
    });
    const data = await res.json();
    setBusy(null);
    if (!res.ok) return setMsg(id, "error", data.error ?? "Could not save the key.");
    setValues((v) => ({ ...v, [id]: "" }));
    setMsg(id, "ok", "Key saved and checked.");
    router.refresh();
  }

  async function remove(id: ProviderId) {
    setBusy(id);
    await fetch(`/api/keys?provider=${id}`, { method: "DELETE" });
    setBusy(null);
    setMsg(id, "ok", id === "youtube" ? "Channel disconnected." : "Key removed.");
    router.refresh();
  }

  return (
    <ul className="space-y-4">
      {PROVIDERS.map((p) => {
        const s = status[p.id];
        const connected = Boolean(s);
        const msg = messages[p.id];

        return (
          <li key={p.id} className="panel p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold tracking-tight">{p.name}</h2>
                <p className="mt-0.5 text-sm text-mist">{p.job}</p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  connected ? "bg-emerald-400/15 text-emerald-300" : "bg-ink-line text-mist"
                }`}
              >
                {connected
                  ? p.id === "youtube"
                    ? `Connected: ${s?.label ?? "channel"}`
                    : `Saved, ends in ${s?.last4 ?? "****"}`
                  : "Not connected"}
              </span>
            </div>

            <details className="group mt-4">
              <summary className="cursor-pointer text-sm font-semibold text-tally focus-visible:outline focus-visible:outline-2 focus-visible:outline-tally">
                How to get this
              </summary>
              <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-paper/85">
                {p.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <a
                href={p.link}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-block text-sm font-semibold text-tally underline underline-offset-2"
              >
                {p.linkLabel}
              </a>
            </details>

            <div className="mt-4">
              {p.id === "youtube" ? (
                <div className="flex flex-wrap items-center gap-3">
                  <a href="/api/youtube/connect" className="btn-tally">
                    {connected ? "Reconnect channel" : "Connect channel"}
                  </a>
                  {connected && (
                    <button onClick={() => remove(p.id)} disabled={busy === p.id} className="btn-ghost">
                      Disconnect
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap gap-3">
                  <label htmlFor={`key-${p.id}`} className="sr-only">
                    {p.name} API key
                  </label>
                  <input
                    id={`key-${p.id}`}
                    type="password"
                    autoComplete="off"
                    value={values[p.id] ?? ""}
                    onChange={(e) => setValues((v) => ({ ...v, [p.id]: e.target.value }))}
                    placeholder={connected ? "Paste a new key to replace it" : p.placeholder ?? "Paste your key"}
                    className="field min-w-[14rem] flex-1"
                  />
                  <button onClick={() => save(p.id)} disabled={busy === p.id} className="btn-tally">
                    {busy === p.id ? "Checking..." : "Save key"}
                  </button>
                  {connected && (
                    <button onClick={() => remove(p.id)} disabled={busy === p.id} className="btn-ghost">
                      Remove
                    </button>
                  )}
                </div>
              )}
              <p role="status" className={`mt-2 min-h-[1.25rem] text-sm ${msg?.kind === "error" ? "text-live" : "text-tally"}`}>
                {msg?.text}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
