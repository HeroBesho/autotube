"use client";

import { Fragment, useState } from "react";
import BackupWriter from "@/components/BackupWriter";
import { Lockable } from "@/components/LockPrompt";
import EdgeVoicePicker from "@/components/EdgeVoicePicker";
import { useRouter } from "next/navigation";
import LibraryCopy, { type ChannelLite } from "@/components/LibraryCopy";
import { COPYABLE_CARDS, type CopyableCard } from "@/lib/key-scope";
import type { ChannelSetup } from "@/lib/keys";
import {
  KEY_SLOTS,
  SLOT_INFO,
  getKind,
  kindsFor,
  type Field,
  type KeySlot,
  type Slot,
  type SlotStatus,
} from "@/lib/providers";


type Form = { key: string; baseUrl: string; model: string; voice: string; account: string };
type Msg = { kind: "ok" | "error"; text: string };

const blank = (kindId: string): Form => {
  const d = getKind(kindId)?.defaults ?? {};
  return { key: "", baseUrl: d.baseUrl ?? "", model: d.model ?? "", voice: d.voice ?? "", account: "" };
};

const FIELD_LABEL: Record<Field, string> = { baseUrl: "Provider address (https://...)", model: "Model name", voice: "Voice name", account: "Cloudflare Account ID (32 letters and numbers)" };

type SaveScope = "channel" | "shared";

export default function KeysManager({ status, youtubeFlag, redirectUri, hiddenCards = [], lockedCards = [], channels = [], activeId = "", setups = {} }: { status: SlotStatus; youtubeFlag?: string; redirectUri: string; hiddenCards?: string[]; lockedCards?: string[]; channels?: ChannelLite[]; activeId?: string; setups?: Record<string, ChannelSetup> }) {
  const router = useRouter();
  // With one channel nothing changes: everything stays shared. With several, each card can be this channel's own or shared.
  const multi = channels.length > 1 && Boolean(activeId);
  const activeName = channels.find((c) => c.id === activeId)?.name ?? "this channel";
  const [scopeSel, setScopeSel] = useState<Record<string, SaveScope>>({});
  const scopeOf = (card: string): SaveScope => scopeSel[card] ?? (status[card as KeySlot]?.scope === "own" ? "channel" : status[card as KeySlot] ? "shared" : "channel");
  const scopeParam = (card: string) => (multi ? scopeOf(card) : undefined);
  const noteFor = (e: SlotStatus[keyof SlotStatus]) => (!multi || !e ? null : e.incomplete ? "Copied without its key: paste the key to finish" : e.scope === "own" ? `${activeName}'s own setup` : "Shared by all channels");
  const copyHere = (card: CopyableCard) => (multi ? <LibraryCopy cards={[card]} channels={channels} activeId={activeId} setups={setups} label={`This card, for ${activeName}`} /> : null);
  const scopePicker = (card: string) =>
    multi ? (
      <div>
        <label htmlFor={`scope-${card}`} className="text-sm text-mist">Save for</label>
        <select id={`scope-${card}`} value={scopeOf(card)} onChange={(e) => setScopeSel((o) => ({ ...o, [card]: e.target.value as SaveScope }))} className="field mt-1 w-full max-w-md">
          <option value="channel">{activeName} only</option>
          <option value="shared">Shared: every channel without its own setup</option>
        </select>
      </div>
    ) : null;
  const removeScope = (card: string) => (multi && status[card as KeySlot]?.scope === "own" ? "&scope=channel" : "");
  const [sel, setSel] = useState<Record<KeySlot, string>>(() => {
    const o = {} as Record<KeySlot, string>;
    for (const slot of KEY_SLOTS) o[slot] = status[slot]?.kind && getKind(status[slot]?.kind) ? (status[slot]!.kind as string) : SLOT_INFO[slot].defaultKind!;
    return o;
  });
  const [forms, setForms] = useState<Record<string, Form>>({});
  const [busy, setBusy] = useState<Slot | null>(null);
  const [messages, setMessages] = useState<Partial<Record<Slot, Msg>>>(() => {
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
    if (youtubeFlag === "noapp")
      return { youtube: { kind: "error", text: "Add your own Google app ID and secret first (step 1 below), then connect." } };
    if (youtubeFlag) return { youtube: { kind: "error", text: "Could not connect YouTube. Try again." } };
    return {};
  });

  const formFor = (slot: KeySlot): Form => forms[`${slot}:${sel[slot]}`] ?? blank(sel[slot]);
  const setField = (slot: KeySlot, f: keyof Form, v: string) =>
    setForms((all) => ({ ...all, [`${slot}:${sel[slot]}`]: { ...formFor(slot), [f]: v } }));
  const setMsg = (slot: Slot, kind: Msg["kind"], text: string) => setMessages((m) => ({ ...m, [slot]: { kind, text } }));

  async function save(slot: KeySlot) {
    const info = getKind(sel[slot])!;
    const f = formFor(slot);
    if (info.needsKey && !f.key.trim()) return setMsg(slot, "error", "Paste your key first.");
    setBusy(slot);
    const res = await fetch("/api/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slot,
        kind: info.id,
        key: info.needsKey ? f.key.trim() : undefined,
        baseUrl: info.fields.includes("baseUrl") ? f.baseUrl.trim() : undefined,
        model: info.fields.includes("model") ? f.model.trim() : undefined,
        voice: info.fields.includes("voice") ? f.voice.trim() : undefined,
        account: info.fields.includes("account") ? f.account.trim() : undefined,
        scope: scopeParam(slot),
      }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) return setMsg(slot, "error", data.error ?? "Could not save.");
    setField(slot, "key", "");
    setMsg(slot, "ok", "Saved and checked.");
    router.refresh();
  }

  async function remove(slot: Slot) {
    setBusy(slot);
    const own = slot !== "youtube" && removeScope(slot) !== "";
    await fetch(`/api/keys?slot=${slot}${removeScope(slot)}`, { method: "DELETE" });
    setBusy(null);
    setMsg(slot, "ok", slot === "youtube" ? "Channel disconnected." : own ? `Removed from ${activeName}. It uses the shared setup again.` : slot === "art" ? "Removed." : "Removed. The free default will be used.");
    router.refresh();
  }

  const yt = status.youtube;
  const app = status.ytapp;
  const [appId, setAppId] = useState("");
  const [appSecret, setAppSecret] = useState("");
  const [appMsg, setAppMsg] = useState<Msg | null>(null);
  const [appBusy, setAppBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const kg = status.kaggle;
  const [kgKey, setKgKey] = useState("");
  const [kgName, setKgName] = useState("");
  const [kgMsg, setKgMsg] = useState<Msg | null>(null);
  const [kgBusy, setKgBusy] = useState(false);

  async function saveKaggle() {
    setKgBusy(true);
    setKgMsg(null);
    const res = await fetch("/api/kaggle", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: kgKey, username: kgName, scope: scopeParam("kaggle") }) });
    const data = await res.json().catch(() => ({}));
    setKgBusy(false);
    if (!res.ok) return setKgMsg({ kind: "error", text: data.error ?? "Could not save." });
    setKgKey("");
    setKgName("");
    setKgMsg({ kind: "ok", text: "Saved and checked. Your next videos can use your free Kaggle GPU." });
    router.refresh();
  }

  async function removeKaggle() {
    setKgBusy(true);
    await fetch(`/api/kaggle${multi && kg?.scope === "own" ? "?scope=channel" : ""}`, { method: "DELETE" });
    setKgBusy(false);
    setKgMsg({ kind: "ok", text: "Removed." });
    router.refresh();
  }

  async function saveApp() {
    setAppBusy(true);
    setAppMsg(null);
    const res = await fetch("/api/youtube/app", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientId: appId, clientSecret: appSecret, scope: scopeParam("ytapp") }),
    });
    const data = await res.json().catch(() => ({}));
    setAppBusy(false);
    if (!res.ok) return setAppMsg({ kind: "error", text: data.error ?? "Could not save." });
    setAppId("");
    setAppSecret("");
    setAppMsg({ kind: "ok", text: "Saved and checked. Now connect your channel (step 2)." });
    router.refresh();
  }

  async function removeApp() {
    setAppBusy(true);
    await fetch(`/api/youtube/app${multi && app?.scope === "own" ? "?scope=channel" : ""}`, { method: "DELETE" });
    setAppBusy(false);
    setAppMsg({ kind: "ok", text: "Removed. Your channel was disconnected too." });
    router.refresh();
  }

  const libraryCards = (COPYABLE_CARDS as readonly string[]).filter((c) => !hiddenCards.includes(c)) as CopyableCard[];

  return (
    <div className="space-y-4">
      {multi && libraryCards.length > 0 && (
        <div className="panel p-6">
          <h2 className="font-display text-lg font-bold tracking-tight">Channel setups</h2>
          <p className="mt-0.5 max-w-[62ch] text-sm text-mist">
            You are setting up <b>{activeName}</b>. Every channel can have its own setup for each card below, or share the account&apos;s setup. Copy one card with the button inside it, or copy the whole library here. No channel has to match Channel 1.
          </p>
          <div className="mt-3">
            <LibraryCopy cards={libraryCards} channels={channels} activeId={activeId} setups={setups} label={`The whole library, for ${activeName}`} />
          </div>
        </div>
      )}
      {KEY_SLOTS.filter((slot) => !hiddenCards.includes(slot)).map((slot) => {
        const info = getKind(sel[slot])!;
        const f = formFor(slot);
        const saved = status[slot];
        const savedName = getKind(saved?.kind)?.name ?? saved?.kind;
        const msg = messages[slot];

        return (
          <Lockable key={slot} locked={lockedCards.includes(slot)} id={slot} label={SLOT_INFO[slot].title}>
          <Fragment>
          <div className="panel p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold tracking-tight">{SLOT_INFO[slot].title}</h2>
                <p className="mt-0.5 max-w-[60ch] text-sm text-mist">{SLOT_INFO[slot].desc}</p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  saved ? "bg-emerald-400/15 text-emerald-300" : "bg-ink-line text-mist"
                }`}
              >
                {saved
                  ? `Using ${savedName}${saved.last4 ? `, key ends in ${saved.last4}` : ""}`
                  : slot === "script" || slot === "art"
                  ? "Not set"
                  : "Using the free default"}
              </span>
              {noteFor(saved) && <span className="rounded-full bg-ink-line px-3 py-1 text-xs font-semibold text-mist">{noteFor(saved)}</span>}
            </div>

            <div className="mt-4">
              <label htmlFor={`kind-${slot}`} className="text-sm font-semibold">
                Provider
              </label>
              <select
                id={`kind-${slot}`}
                value={sel[slot]}
                onChange={(e) => setSel((s) => ({ ...s, [slot]: e.target.value }))}
                className="field mt-1 w-full max-w-md"
              >
                {kindsFor(slot).map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.name}
                    {k.free ? " - free" : ""}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-sm text-mist">{info.note}</p>
            </div>

            <details className="group mt-3">
              <summary className="cursor-pointer text-sm font-semibold text-tally focus-visible:outline focus-visible:outline-2 focus-visible:outline-tally">
                How to get this
              </summary>
              <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-paper/85">
                {info.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              {info.link && (
                <a href={info.link} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm font-semibold text-tally underline underline-offset-2">
                  {info.linkLabel}
                </a>
              )}
            </details>

            <div className="mt-4 space-y-3">
              {info.fields.map((field) => (
                <div key={field}>
                  <label htmlFor={`${slot}-${field}`} className="text-sm text-mist">
                    {FIELD_LABEL[field]}
                  </label>
                  {field === "voice" && info.id === "edge" ? (
                    <EdgeVoicePicker value={f[field]} onChange={(v) => setField(slot, field, v)} />
                  ) : (
                    <input
                      id={`${slot}-${field}`}
                      type="text"
                      autoComplete="off"
                      value={f[field]}
                      onChange={(e) => setField(slot, field, e.target.value)}
                      className="field mt-1 w-full max-w-md"
                    />
                  )}
                </div>
              ))}
              {scopePicker(slot)}
              <div className="flex flex-wrap gap-3">
                {info.needsKey && (
                  <>
                    <label htmlFor={`key-${slot}`} className="sr-only">
                      {info.name} API key
                    </label>
                    <input
                      id={`key-${slot}`}
                      type="password"
                      autoComplete="off"
                      value={f.key}
                      onChange={(e) => setField(slot, "key", e.target.value)}
                      placeholder={saved?.last4 ? "Paste a new key to replace it" : info.placeholder ?? "Paste your key"}
                      className="field min-w-[14rem] flex-1"
                    />
                  </>
                )}
                <button onClick={() => save(slot)} disabled={busy === slot} className="btn-tally">
                  {busy === slot ? "Checking..." : info.needsKey ? "Save key" : "Use this"}
                </button>
                {saved && (
                  <button onClick={() => remove(slot)} disabled={busy === slot} className="btn-ghost">
                    Remove
                  </button>
                )}
              </div>
              <p role="status" className={`min-h-[1.25rem] text-sm ${msg?.kind === "error" ? "text-live" : "text-tally"}`}>
                {msg?.text}
              </p>
              {copyHere(slot as CopyableCard)}
            </div>
          </div>
          {(slot === "script" || slot === "voice" || slot === "video" || slot === "art") && (
            <BackupWriter scope={multi && saved?.scope === "own" ? "channel" : "shared"} slot={slot} backupKind={status[slot]?.backup ?? null} hasMain={slot === "script" ? Boolean(status.script) : true} />
          )}
          </Fragment>
          </Lockable>
        );
      })}

      {!hiddenCards.includes("ytapp") && (
      <Lockable locked={lockedCards.includes("ytapp")} id="ytapp" label="YouTube app (Google)">
      <div className="panel p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold tracking-tight">YouTube, step 1: your own Google app</h2>
            <p className="mt-0.5 max-w-[60ch] text-sm text-mist">
              Everyone uses their own Google app, so your upload limit belongs to you and is not shared with other people.
            </p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${app ? "bg-emerald-400/15 text-emerald-300" : "bg-ink-line text-mist"}`}>
            {app ? `${app.incomplete ? "Copied: add the secret" : `Saved: ${app.label ?? "your app"}...`}` : yt ? "Using the site's shared app" : "Not set"}
          </span>
          {noteFor(app) && <span className="rounded-full bg-ink-line px-3 py-1 text-xs font-semibold text-mist">{noteFor(app)}</span>}
        </div>

        <details className="group mt-4" open={!app && !yt}>
          <summary className="cursor-pointer text-sm font-semibold text-tally focus-visible:outline focus-visible:outline-2 focus-visible:outline-tally">
            How to get your ID and secret (5 minutes, free)
          </summary>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-paper/85">
            <li>
              Open{" "}
              <a href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noreferrer" className="font-semibold text-tally underline underline-offset-2">
                Google Cloud, new project
              </a>
              , name it anything and create it.
            </li>
            <li>
              Open{" "}
              <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noreferrer" className="font-semibold text-tally underline underline-offset-2">
                YouTube Data API v3
              </a>{" "}
              and press Enable.
            </li>
            <li>
              Open{" "}
              <a href="https://console.cloud.google.com/auth/overview" target="_blank" rel="noreferrer" className="font-semibold text-tally underline underline-offset-2">
                Google Auth platform
              </a>
              , press Get started, choose External, and add your own Gmail as a Test user.
            </li>
            <li>
              Open Clients, press Create client, choose <b>Web application</b>, and under Authorised redirect URIs add exactly the address below.
            </li>
            <li>Create it, then copy the Client ID and the Client secret into the boxes below.</li>
          </ol>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="break-all rounded-lg bg-ink px-3 py-2 text-xs">{redirectUri}</code>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                navigator.clipboard?.writeText(redirectUri).then(() => setCopied(true));
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? "Copied" : "Copy address"}
            </button>
          </div>
        </details>

        <div className="mt-4 space-y-3">
          <div>
            <label htmlFor="app-id" className="text-sm text-mist">
              Client ID
            </label>
            <input id="app-id" value={appId} onChange={(e) => setAppId(e.target.value)} autoComplete="off" placeholder="1234-abc.apps.googleusercontent.com" className="field mt-1 w-full max-w-xl" />
          </div>
          <div>
            <label htmlFor="app-secret" className="text-sm text-mist">
              Client secret
            </label>
            <input id="app-secret" type="password" value={appSecret} onChange={(e) => setAppSecret(e.target.value)} autoComplete="off" placeholder="GOCSPX-..." className="field mt-1 w-full max-w-xl" />
          </div>
          {scopePicker("ytapp")}
          <div className="flex flex-wrap gap-3">
            <button onClick={saveApp} disabled={appBusy} className="btn-tally">
              {appBusy ? "Checking..." : "Save"}
            </button>
            {app && (
              <button onClick={removeApp} disabled={appBusy} className="btn-ghost">
                Remove
              </button>
            )}
          </div>
          <p role="status" className={`min-h-[1.25rem] text-sm ${appMsg?.kind === "error" ? "text-live" : "text-tally"}`}>
            {appMsg?.text}
          </p>
          {copyHere("ytapp")}
        </div>
      </div>
      </Lockable>
      )}

      {!hiddenCards.includes("youtube") && (
      <Lockable locked={lockedCards.includes("youtube")} id="youtube" label="YouTube channel connection">
      <div className="panel p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold tracking-tight">YouTube, step 2: connect your channel</h2>
            <p className="mt-0.5 text-sm text-mist">{SLOT_INFO.youtube.desc}</p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${yt ? "bg-emerald-400/15 text-emerald-300" : "bg-ink-line text-mist"}`}>
            {yt ? `Connected: ${yt.label ?? "channel"}` : "Not connected"}
          </span>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <a href="/api/youtube/connect" className="btn-tally">
            {yt ? "Reconnect channel" : "Connect channel"}
          </a>
          {yt && (
            <button onClick={() => remove("youtube")} disabled={busy === "youtube"} className="btn-ghost">
              Disconnect
            </button>
          )}
        </div>
        <p role="status" className={`mt-2 min-h-[1.25rem] text-sm ${messages.youtube?.kind === "error" ? "text-live" : "text-tally"}`}>
          {messages.youtube?.text}
        </p>
      </div>
      </Lockable>
      )}
      {!hiddenCards.includes("kaggle") && (
      <Lockable locked={lockedCards.includes("kaggle")} id="kaggle" label="Kaggle free GPU">
      <div className="panel p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold tracking-tight">Kaggle: free GPU for real animated clips</h2>
            <p className="mt-0.5 max-w-[60ch] text-sm text-mist">
              Optional. Your own free Kaggle account turns the pictures of your videos into real moving clips (about 30 free GPU hours a week). Without it your videos still get the drawn motion.
            </p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${kg ? "bg-emerald-400/15 text-emerald-300" : "bg-ink-line text-mist"}`}>
            {kg ? (kg.incomplete ? "Copied: add the token" : `Saved, token ends in ${kg.last4 ?? "..."}`) : "Not set"}
          </span>
          {noteFor(kg) && <span className="rounded-full bg-ink-line px-3 py-1 text-xs font-semibold text-mist">{noteFor(kg)}</span>}
        </div>
        <details className="group mt-4" open={!kg}>
          <summary className="cursor-pointer text-sm font-semibold text-tally focus-visible:outline focus-visible:outline-2 focus-visible:outline-tally">How to get this (3 minutes, free)</summary>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-paper/85">
            <li>
              Sign up at{" "}
              <a href="https://www.kaggle.com/account/login" target="_blank" rel="noreferrer" className="font-semibold text-tally underline underline-offset-2">kaggle.com</a>
              {" "}and verify your phone number in your profile settings. Kaggle only gives the free GPU to verified accounts.
            </li>
            <li>
              Open{" "}
              <a href="https://www.kaggle.com/settings" target="_blank" rel="noreferrer" className="font-semibold text-tally underline underline-offset-2">Settings</a>
              , scroll to API Tokens and click Create New Token. Copy the token (it starts with KGAT_). Kaggle shows it only once. Paste it below.
            </li>
            <li>
              Log in at{" "}
              <a href="https://huggingface.co/stabilityai/stable-video-diffusion-img2vid-xt" target="_blank" rel="noreferrer" className="font-semibold text-tally underline underline-offset-2">this Hugging Face page</a>
              {" "}and accept the model terms. Add a Hugging Face key in the Drawing AI card above if you have not.
            </li>
          </ol>
        </details>
        <div className="mt-4 space-y-3">
          <div>
            <label htmlFor="kg-key" className="text-sm text-mist">Kaggle API token</label>
            <input id="kg-key" type="password" value={kgKey} onChange={(e) => setKgKey(e.target.value)} autoComplete="off" placeholder="KGAT_..." className="field mt-1 w-full max-w-xl" />
          </div>
          <div>
            <label htmlFor="kg-name" className="text-sm text-mist">Kaggle username (the name in your profile address, kaggle.com/<b>name</b>)</label>
            <input id="kg-name" value={kgName} onChange={(e) => setKgName(e.target.value)} autoComplete="off" placeholder="your-kaggle-username" className="field mt-1 w-full max-w-xl" />
          </div>
          {scopePicker("kaggle")}
          <div className="flex flex-wrap gap-3">
            <button onClick={saveKaggle} disabled={kgBusy} className="btn-tally">{kgBusy ? "Checking..." : "Save"}</button>
            {kg && (
              <button onClick={removeKaggle} disabled={kgBusy} className="btn-ghost">Remove</button>
            )}
          </div>
          <p role="status" className={`min-h-[1.25rem] text-sm ${kgMsg?.kind === "error" ? "text-live" : "text-tally"}`}>{kgMsg?.text}</p>
          {copyHere("kaggle")}
        </div>
      </div>
      </Lockable>
      )}
    </div>
  );
}
