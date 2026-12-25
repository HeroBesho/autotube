"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useStudioSettings, type StudioSettings } from "@/components/StudioShell";
import { CATEGORIES, DURATIONS } from "@/lib/credits";
import { LANGUAGES, TONES } from "@/lib/languages";
import CustomCategories from "@/components/CustomCategories";
import type { CustomCategory } from "@/lib/story";

type Prefs = { language: string; tone: string; privacy: string; footer: string; duration: number; category: string; series: boolean; captions: boolean; autoThumbnail: boolean };

const TOGGLES: { key: keyof StudioSettings; label: string; hint: string }[] = [
  { key: "animations", label: "Animations", hint: "Turn off for a calmer, faster page" },
  { key: "cursor", label: "Cursor ring", hint: "The ring that follows your mouse" },
  { key: "confetti", label: "Confetti", hint: "When a video starts" },
];

const SECTIONS = [
  { id: "videos", label: "Videos" },
  { id: "categories", label: "My categories" },
  { id: "publishing", label: "Publishing" },
  { id: "appearance", label: "Appearance" },
  { id: "account", label: "Account" },
  { id: "library", label: "Library" },
  { id: "danger", label: "Delete account" },
];

export default function SettingsForm({ email, planName, isAdmin, initial, customCategories }: { email: string; planName: string; isAdmin: boolean; initial: Prefs; customCategories: CustomCategory[] }) {
  const router = useRouter();
  const { settings, set } = useStudioSettings();
  const [prefs, setPrefs] = useState<Prefs>(initial);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [libMsg, setLibMsg] = useState("");
  const [confirm, setConfirm] = useState("");
  const [delMsg, setDelMsg] = useState("");

  const up = <K extends keyof Prefs>(k: K, v: Prefs[K]) => {
    setPrefs((p) => ({ ...p, [k]: v }));
    setMsg(null);
  };

  async function save() {
    setSaving(true);
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(prefs),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    setMsg(res.ok ? { kind: "ok", text: "Saved. New videos will use these settings." } : { kind: "error", text: data.error ?? "Could not save." });
  }

  async function clearLibrary() {
    if (!window.confirm("Remove every finished video from your library? Videos on YouTube stay.")) return;
    await fetch("/api/videos", { method: "DELETE" });
    setLibMsg("Finished videos removed from the library.");
    router.refresh();
  }

  async function signOut() {
    await createClient().auth.signOut();
    router.push("/");
    router.refresh();
  }

  async function deleteAccount() {
    const res = await fetch("/api/account", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return setDelMsg(data.error ?? "Could not delete the account.");
    await createClient().auth.signOut();
    window.location.href = "/";
  }

  const card = "panel scroll-mt-24 p-6 sm:p-8";
  const h2 = "font-display text-xl font-bold tracking-tight";
  const lbl = "text-sm font-semibold";

  return (
    <div className="max-w-5xl">
      <h1 className="font-display text-3xl font-bold tracking-tight">Settings</h1>
      <p className="mt-2 text-sm text-mist">Everything about how your videos are made, published and shown.</p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[12rem_1fr]">
        <nav aria-label="Settings sections" className="hidden lg:block">
          <ul className="sticky top-24 space-y-1">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="block rounded-lg px-3 py-2 text-sm text-mist transition hover:bg-ink-raised hover:text-paper">
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="space-y-6">
          <section id="videos" className={card}>
            <h2 className={h2}>Videos</h2>
            <p className="mt-1 text-sm text-mist">Used for every new video, including the ones autopilot makes.</p>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="lang" className={lbl}>Language of the videos</label>
                <select id="lang" value={prefs.language} onChange={(e) => up("language", e.target.value)} className="field mt-1 w-full">
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>{l.name}</option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-mist">Title, description, narration and voice.</p>
              </div>
              <div>
                <label htmlFor="tone" className={lbl}>Style of the narration</label>
                <select id="tone" value={prefs.tone} onChange={(e) => up("tone", e.target.value)} className="field mt-1 w-full">
                  {TONES.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="dur" className={lbl}>Default length</label>
                <select id="dur" value={prefs.duration} onChange={(e) => up("duration", Number(e.target.value))} className="field mt-1 w-full">
                  {DURATIONS.map((d) => (
                    <option key={d} value={d}>{d} seconds</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="cat" className={lbl}>Default category</label>
                <select id="cat" value={prefs.category} onChange={(e) => up("category", e.target.value)} className="field mt-1 w-full">
                  <option value="">Choose automatically</option>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>
            <label className="mt-5 flex items-center gap-3 text-sm">
              <input type="checkbox" checked={prefs.series} onChange={(e) => up("series", e.target.checked)} className="h-4 w-4 accent-tally" />
              Make autopilot videos part of a series
            </label>
            <label className="mt-3 flex items-center gap-3 text-sm">
              <input type="checkbox" checked={prefs.captions} onChange={(e) => up("captions", e.target.checked)} className="h-4 w-4 accent-tally" />
              Show captions in the video (words appear as they are spoken)
            </label>
            <label className="mt-3 flex items-center gap-3 text-sm">
              <input type="checkbox" checked={prefs.autoThumbnail} onChange={(e) => up("autoThumbnail", e.target.checked)} className="h-4 w-4 accent-tally" />
              Make a thumbnail automatically (YouTube may need your channel verified)
            </label>
          </section>

          <section id="categories" className={card}>
            <h2 className={h2}>My categories</h2>
            <p className="mt-1 mb-4 text-sm text-mist">Make your own categories and put things in them. They are saved and appear in the Character Story form every time.</p>
            <CustomCategories initial={customCategories} />
          </section>

          <section id="publishing" className={card}>
            <h2 className={h2}>Publishing</h2>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="priv" className={lbl}>Visibility on YouTube</label>
                <select id="priv" value={prefs.privacy} onChange={(e) => up("privacy", e.target.value)} className="field mt-1 w-full">
                  <option value="private">Private</option>
                  <option value="unlisted">Unlisted</option>
                  <option value="public">Public</option>
                </select>
                <p className="mt-1 text-xs text-mist">Until Google verifies your app, YouTube may force Private.</p>
              </div>
            </div>
            <div className="mt-5">
              <label htmlFor="footer" className={lbl}>Text added to every description</label>
              <textarea
                id="footer"
                rows={4}
                maxLength={500}
                value={prefs.footer}
                onChange={(e) => up("footer", e.target.value)}
                placeholder="Subscribe for more! Follow me on..."
                className="field mt-1 w-full"
              />
            </div>
          </section>

          <div className="flex flex-wrap items-center gap-4">
            <button onClick={save} disabled={saving} className="btn-tally">
              {saving ? "Saving..." : "Save settings"}
            </button>
            <p role="status" className={`text-sm ${msg?.kind === "error" ? "text-live" : "text-tally"}`}>{msg?.text}</p>
          </div>

          <section id="appearance" className={card}>
            <h2 className={h2}>Appearance</h2>
            <p className="mt-1 text-sm text-mist">Saved on this device only.</p>
            <div className="mt-4 divide-y divide-ink-line">
              {TOGGLES.map((t) => (
                <div key={t.key} className="flex items-center justify-between gap-4 py-3">
                  <div>
                    <p className="text-sm font-medium">{t.label}</p>
                    <p className="text-xs text-mist">{t.hint}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings[t.key]}
                    aria-label={t.label}
                    onClick={() => set({ [t.key]: !settings[t.key] } as Partial<StudioSettings>)}
                    className={`relative h-6 w-10 shrink-0 rounded-full transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-tally ${settings[t.key] ? "bg-tally" : "bg-ink-line"}`}
                  >
                    <span className={`absolute top-0.5 h-5 w-5 rounded-full shadow transition-all ${settings[t.key] ? "left-[1.1rem] bg-ink" : "left-0.5 bg-paper"}`} />
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section id="account" className={card}>
            <h2 className={h2}>Account</h2>
            <p className="mt-2 text-sm">{email}</p>
            <p className="text-xs text-mist">{planName} plan</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link href="/studio/plan" className="btn-ghost">Plan and credits</Link>
              <Link href="/studio/keys" className="btn-ghost">API keys</Link>
              <Link href="/reset-password" className="btn-ghost">Change password</Link>
              {isAdmin && <Link href="/studio/admin" className="btn-ghost">Admin panel</Link>}
              <button onClick={(e) => { e.currentTarget.textContent = "Logging out..."; void signOut(); }} className="btn-ghost">Log out</button>
            </div>
          </section>

          <section id="library" className={card}>
            <h2 className={h2}>Library</h2>
            <p className="mt-1 text-sm text-mist">Removes finished videos from this site only. Your YouTube channel is not touched.</p>
            <button onClick={clearLibrary} className="btn-ghost mt-4">Clear finished videos</button>
            <p role="status" className="mt-2 text-sm text-tally">{libMsg}</p>
          </section>

          <section id="danger" className={`${card} border-live/40`}>
            <h2 className={`${h2} text-live`}>Delete my account</h2>
            <p className="mt-1 text-sm text-mist">
              This deletes your account, videos, saved keys and credits for good. Videos already on YouTube stay there.
            </p>
            <label htmlFor="confirm" className={`${lbl} mt-4 block`}>Type DELETE to confirm</label>
            <div className="mt-1 flex flex-wrap gap-3">
              <input id="confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="field w-48" autoComplete="off" />
              <button onClick={deleteAccount} disabled={confirm !== "DELETE"} className="btn-ghost text-live disabled:opacity-40">
                Delete account
              </button>
            </div>
            <p role="alert" className="mt-2 text-sm text-live">{delMsg}</p>
          </section>
        </div>
      </div>
    </div>
  );
}
