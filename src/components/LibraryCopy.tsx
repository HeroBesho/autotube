"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CARD_NAMES, type CopyableCard } from "@/lib/key-scope";
import { getKind } from "@/lib/providers";
import type { ChannelSetup } from "@/lib/keys";

export type ChannelLite = { id: string; name: string };
type Action = "use" | "send" | "reset";
type Hit = { to: string; toName: string; card: string; cardName: string; needsKey?: boolean };

// Copy, send or reset API setups between channels. Works for one card or the whole library. Nothing is forced to match Channel 1.
export default function LibraryCopy({ cards, channels, activeId, setups, label }: { cards: CopyableCard[]; channels: ChannelLite[]; activeId: string; setups: Record<string, ChannelSetup>; label: string }) {
  const router = useRouter();
  const others = channels.filter((c) => c.id !== activeId);
  const activeName = channels.find((c) => c.id === activeId)?.name ?? "this channel";
  const [open, setOpen] = useState(false);
  const [action, setAction] = useState<Action>("use");
  const [from, setFrom] = useState<string>(others[0]?.id ?? "shared");
  const [to, setTo] = useState<string[]>([]);
  const [secrets, setSecrets] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [pending, setPending] = useState<Hit[] | null>(null);

  const summary = (id: string) => {
    const s = setups[id] ?? {};
    if (cards.length === 1) {
      const e = s[cards[0]];
      if (!e) return "nothing saved";
      return `${getKind(e.kind ?? undefined)?.name ?? e.kind ?? "saved"}${e.incomplete ? ", key missing" : ""}`;
    }
    const n = cards.filter((c) => s[c]).length;
    return `${n} of ${cards.length} cards set`;
  };

  const sourceOptions = [...others.map((c) => ({ id: c.id, name: c.name })), { id: "shared", name: "Shared setup" }];
  const targetOptions = [...others.map((c) => ({ id: c.id, name: c.name })), { id: "shared", name: "Shared setup (used by channels without their own)" }];

  function body(confirm: boolean) {
    if (action === "reset") return { action: "reset", cards, to: [activeId], confirm };
    if (action === "use") return { action: "copy", cards, from, to: [activeId], includeSecrets: secrets, confirm };
    return { action: "copy", cards, from: activeId, to, includeSecrets: secrets, confirm };
  }

  async function run(confirm: boolean) {
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/keys/copy", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body(confirm)) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.status === 409 && data.needsConfirm) return setPending(data.replaces as Hit[]);
    setPending(null);
    if (!res.ok) return setMsg({ kind: "error", text: data.error ?? "Could not do that." });
    const changed = (data.changed ?? []) as Hit[];
    if (!changed.length) return setMsg({ kind: "ok", text: action === "reset" ? "Nothing to reset: this channel already uses the shared setup." : "Nothing changed." });
    const need = Array.from(new Set(changed.filter((c) => c.needsKey).map((c) => c.cardName)));
    const where = Array.from(new Set(changed.map((c) => c.toName))).join(", ");
    setMsg({
      kind: "ok",
      text:
        (action === "reset" ? `Reset: ${where} uses the shared setup again.` : `Copied ${changed.length} ${changed.length === 1 ? "card" : "cards"} to ${where}.`) +
        (need.length ? ` Add the key yourself for: ${need.join(", ")}.` : ""),
    });
    router.refresh();
  }

  const canRun = action === "send" ? to.length > 0 : action === "use" ? Boolean(from) : true;

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-ghost text-sm">
        Copy or reset...
      </button>
    );
  }

  return (
    <div className="mt-3 rounded-xl border border-ink-line bg-ink/40 p-4 text-sm" role="group" aria-label={`Copy or reset: ${label}`}>
      <div className="flex items-start justify-between gap-3">
        <p className="font-semibold">{label}</p>
        <button type="button" onClick={() => { setOpen(false); setPending(null); setMsg(null); }} className="text-mist underline underline-offset-2">Close</button>
      </div>
      <p className="mt-1 text-mist">Working in <b>{activeName}</b>. Each channel keeps its own setup: changing one never changes another.</p>

      <div className="mt-3 space-y-2">
        {([
          ["use", `Use another channel's setup for ${activeName}`],
          ["send", `Send ${activeName}'s setup to other channels`],
          ["reset", `Reset ${activeName} (go back to the shared setup)`],
        ] as [Action, string][]).map(([id, text]) => (
          <label key={id} className="flex items-start gap-2">
            <input type="radio" name={`act-${label}`} checked={action === id} onChange={() => { setAction(id); setPending(null); setMsg(null); }} className="mt-1" />
            <span>{text}</span>
          </label>
        ))}
      </div>

      {action === "use" && (
        <div className="mt-3">
          <label className="text-mist" htmlFor={`from-${label}`}>Copy from</label>
          <select id={`from-${label}`} value={from} onChange={(e) => setFrom(e.target.value)} className="field mt-1 w-full max-w-md">
            {sourceOptions.map((o) => (
              <option key={o.id} value={o.id}>{o.name} ({summary(o.id)})</option>
            ))}
          </select>
        </div>
      )}

      {action === "send" && (
        <div className="mt-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-mist">Send to</span>
            <button type="button" className="text-tally underline underline-offset-2" onClick={() => setTo(others.map((c) => c.id))}>All other channels</button>
            <button type="button" className="text-tally underline underline-offset-2" onClick={() => setTo([])}>None</button>
          </div>
          <div className="mt-1 space-y-1">
            {targetOptions.map((o) => (
              <label key={o.id} className="flex items-center gap-2">
                <input type="checkbox" checked={to.includes(o.id)} onChange={(e) => setTo((t) => (e.target.checked ? [...t, o.id] : t.filter((x) => x !== o.id)))} />
                <span>{o.name} <span className="text-mist">({summary(o.id)})</span></span>
              </label>
            ))}
          </div>
        </div>
      )}

      {action !== "reset" && (
        <label className="mt-3 flex items-start gap-2">
          <input type="checkbox" checked={secrets} onChange={(e) => setSecrets(e.target.checked)} className="mt-1" />
          <span>Also copy the secret keys <span className="text-mist">(off by default: the provider and settings are copied, and you paste the keys yourself. A key a channel already has for the same provider is kept.)</span></span>
        </label>
      )}

      {pending && (
        <div className="mt-3 rounded-lg border border-live/50 bg-live/10 p-3" role="alert">
          <p className="font-semibold">This will replace what is already saved:</p>
          <ul className="mt-1 list-disc pl-5">
            {pending.map((h, i) => (
              <li key={i}>{h.cardName} on {h.toName}</li>
            ))}
          </ul>
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={() => run(true)} disabled={busy} className="btn-tally">{busy ? "Working..." : "Yes, replace"}</button>
            <button type="button" onClick={() => setPending(null)} className="btn-ghost">Cancel</button>
          </div>
        </div>
      )}

      {!pending && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => run(false)} disabled={busy || !canRun} className="btn-tally">
            {busy ? "Working..." : action === "reset" ? "Reset" : "Copy"}
          </button>
        </div>
      )}
      <p role="status" className={`mt-2 min-h-[1.25rem] ${msg?.kind === "error" ? "text-live" : "text-tally"}`}>{msg?.text}</p>
      {cards.length > 1 && <p className="text-mist">Cards: {cards.map((c) => CARD_NAMES[c]).join(", ")}.</p>}
    </div>
  );
}
