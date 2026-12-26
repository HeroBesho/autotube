"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { API_CARD_REGISTRY, CATEGORY_REGISTRY, DEFAULT_PRICE_PER_15S, TAB_REGISTRY, type PlatformSettings } from "@/lib/platform-registry";

type Msg = { kind: "ok" | "error"; text: string } | null;

async function call(body: Record<string, unknown>): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  const res = await fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

function Note({ msg }: { msg: Msg }) {
  if (!msg) return null;
  return (
    <p role="status" className={`text-sm ${msg.kind === "ok" ? "text-tally" : "text-live"}`}>
      {msg.text}
    </p>
  );
}

const box = "h-4 w-4 accent-[#FFC933]";

// Site-wide controls: how many channels, what is hidden for everyone, and what each category costs.
export function SiteSettingsAdmin({ settings }: { settings: PlatformSettings }) {
  const router = useRouter();
  const [maxChannels, setMax] = useState(String(settings.max_channels));
  const [hiddenCats, setHiddenCats] = useState<string[]>(settings.hidden_categories);
  const [hiddenTabs, setHiddenTabs] = useState<string[]>(settings.hidden_tabs);
  const [hiddenCards, setHiddenCards] = useState<string[]>(settings.hidden_api_cards);
  const [prices, setPrices] = useState<Record<string, string>>(
    Object.fromEntries(CATEGORY_REGISTRY.map((c) => [c.id, String(settings.credit_prices[c.id] ?? DEFAULT_PRICE_PER_15S)])),
  );
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  const toggle = (list: string[], set: (v: string[]) => void, id: string, shown: boolean) => set(shown ? list.filter((x) => x !== id) : [...list, id]);

  async function save() {
    setBusy(true);
    setMsg(null);
    const clean: Record<string, number> = {};
    for (const c of CATEGORY_REGISTRY) {
      const n = Math.round(Number(prices[c.id]));
      clean[c.id] = Number.isFinite(n) && n >= 0 ? Math.min(1000, n) : DEFAULT_PRICE_PER_15S;
    }
    const { ok, data } = await call({
      action: "platform",
      maxChannels: Math.max(1, Math.min(100, Math.round(Number(maxChannels) || 1))),
      hiddenCategories: hiddenCats,
      hiddenTabs,
      hiddenApiCards: hiddenCards,
      prices: clean,
    });
    setBusy(false);
    setMsg(ok ? { kind: "ok", text: "Saved. It applies to everyone right away." } : { kind: "error", text: String(data.error ?? "Could not save.") });
    if (ok) router.refresh();
  }

  return (
    <div className="space-y-4">
      <section className="panel space-y-3 p-5">
        <h3 className="font-display text-lg font-bold tracking-tight">Channels</h3>
        <label className="block text-sm">
          <span className="mb-1 block text-mist">Most channels anyone can have (each plan can allow fewer)</span>
          <input className="field w-28 py-1.5" type="number" min="1" max="100" value={maxChannels} onChange={(e) => setMax(e.target.value)} />
        </label>
      </section>

      <section className="panel space-y-3 p-5">
        <h3 className="font-display text-lg font-bold tracking-tight">Show or hide for everyone</h3>
        <p className="text-sm text-mist">Hidden items disappear for all users except you. Nothing is deleted, and what people already saved stays safe.</p>
        <fieldset className="rounded-xl border border-ink-line p-3">
          <legend className="px-1 text-xs font-semibold text-mist">Categories</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {CATEGORY_REGISTRY.map((c) => (
              <label key={c.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" className={box} checked={!hiddenCats.includes(c.id)} onChange={(e) => toggle(hiddenCats, setHiddenCats, c.id, e.target.checked)} />
                {c.label}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="rounded-xl border border-ink-line p-3">
          <legend className="px-1 text-xs font-semibold text-mist">Tabs</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {TAB_REGISTRY.map((c) => (
              <label key={c.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" className={box} checked={!hiddenTabs.includes(c.id)} onChange={(e) => toggle(hiddenTabs, setHiddenTabs, c.id, e.target.checked)} />
                {c.label}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="rounded-xl border border-ink-line p-3">
          <legend className="px-1 text-xs font-semibold text-mist">API cards</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {API_CARD_REGISTRY.map((c) => (
              <label key={c.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" className={box} checked={!hiddenCards.includes(c.id)} onChange={(e) => toggle(hiddenCards, setHiddenCards, c.id, e.target.checked)} />
                {c.label}
              </label>
            ))}
          </div>
        </fieldset>
      </section>

      <section className="panel space-y-3 p-5">
        <h3 className="font-display text-lg font-bold tracking-tight">Credit price per category</h3>
        <p className="text-sm text-mist">Credits for every started 15 seconds. A 30 second video costs twice this, a 60 second video four times.</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CATEGORY_REGISTRY.map((c) => {
            const n = Math.max(0, Math.round(Number(prices[c.id]) || 0));
            return (
              <label key={c.id} className="text-sm">
                <span className="mb-1 block text-mist">{c.label}</span>
                <input className="field py-1.5" type="number" min="0" max="1000" value={prices[c.id]} onChange={(e) => setPrices({ ...prices, [c.id]: e.target.value })} />
                <span className="mt-1 block text-xs text-mist">
                  15s = {n} · 30s = {n * 2} · 60s = {n * 4} credits
                </span>
              </label>
            );
          })}
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-4">
        <button onClick={save} disabled={busy} className="btn-tally">
          {busy ? "Saving..." : "Save site settings"}
        </button>
        <Note msg={msg} />
      </div>
    </div>
  );
}

export type AdminQuest = {
  id: string;
  title: string;
  description: string;
  reward: number;
  kind: string;
  target: number;
  repeatable: boolean;
  max_claims: number | null;
  enabled: boolean;
};

export const QUEST_KINDS: [string, string][] = [
  ["videos_created", "Videos made"],
  ["videos_published", "Videos published"],
  ["stories_created", "Character stories made"],
  ["categories_explored", "Different categories tried"],
  ["channels_configured", "Channels set up"],
  ["keys_added", "API keys added"],
  ["youtube_connected", "YouTube connected"],
];

function QuestRow({ quest }: { quest: AdminQuest | null }) {
  const router = useRouter();
  const blank = { title: "", description: "", reward: "10", kind: "videos_created", target: "1", repeatable: false, maxClaims: "", enabled: true };
  const [q, setQ] = useState(
    quest
      ? { title: quest.title, description: quest.description, reward: String(quest.reward), kind: quest.kind, target: String(quest.target), repeatable: quest.repeatable, maxClaims: quest.max_claims == null ? "" : String(quest.max_claims), enabled: quest.enabled }
      : blank,
  );
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const input = "field py-1.5";

  async function save() {
    setBusy(true);
    const { ok, data } = await call({
      action: "quest_save",
      id: quest?.id,
      title: q.title,
      description: q.description,
      reward: Math.round(Number(q.reward)),
      kind: q.kind,
      target: Math.round(Number(q.target)),
      repeatable: q.repeatable,
      maxClaims: q.maxClaims === "" ? null : Math.round(Number(q.maxClaims)),
      enabled: q.enabled,
    });
    setBusy(false);
    setMsg(ok ? { kind: "ok", text: "Saved." } : { kind: "error", text: String(data.error ?? "Could not save.") });
    if (ok) {
      if (!quest) setQ(blank);
      router.refresh();
    }
  }

  async function remove() {
    if (!quest) return;
    setBusy(true);
    const { ok, data } = await call({ action: "quest_delete", id: quest.id });
    setBusy(false);
    if (!ok) return setMsg({ kind: "error", text: String(data.error ?? "Could not delete.") });
    setMsg({ kind: "ok", text: data.disabled ? "People already claimed it, so it was switched off instead of deleted." : "Deleted." });
    router.refresh();
  }

  return (
    <div className="panel space-y-3 p-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm lg:col-span-2">
          <span className="mb-1 block text-mist">Title</span>
          <input className={input} maxLength={80} value={q.title} onChange={(e) => setQ({ ...q, title: e.target.value })} placeholder="Make your first video" />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-mist">Reward (credits)</span>
          <input className={input} type="number" min="1" max="100000" value={q.reward} onChange={(e) => setQ({ ...q, reward: e.target.value })} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-mist">Goal</span>
          <input className={input} type="number" min="1" max="100000" value={q.target} onChange={(e) => setQ({ ...q, target: e.target.value })} />
        </label>
        <label className="text-sm lg:col-span-2">
          <span className="mb-1 block text-mist">Description</span>
          <input className={input} maxLength={240} value={q.description} onChange={(e) => setQ({ ...q, description: e.target.value })} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-mist">What counts</span>
          <select className={input} value={q.kind} onChange={(e) => setQ({ ...q, kind: e.target.value })}>
            {QUEST_KINDS.map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-mist">Most times claimable</span>
          <input className={input} type="number" min="1" value={q.maxClaims} placeholder="No limit" disabled={!q.repeatable} onChange={(e) => setQ({ ...q, maxClaims: e.target.value })} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className={box} checked={q.repeatable} onChange={(e) => setQ({ ...q, repeatable: e.target.checked, maxClaims: e.target.checked ? q.maxClaims : "" })} />
          Repeatable (counts only what people do after they first see it)
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className={box} checked={q.enabled} onChange={(e) => setQ({ ...q, enabled: e.target.checked })} />
          Shown to users
        </label>
        <button onClick={save} disabled={busy || q.title.trim().length < 2} className="btn-tally">
          {quest ? "Save quest" : "Add quest"}
        </button>
        {quest && (
          <button onClick={remove} disabled={busy} className="btn-ghost">
            Delete
          </button>
        )}
        <Note msg={msg} />
      </div>
    </div>
  );
}

export function QuestsAdmin({ quests }: { quests: AdminQuest[] }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-mist">Quests are checked against what really happened on the site and paid once, on the server. Reward and goal changes apply to the next claim.</p>
      {quests.map((q) => (
        <QuestRow key={q.id} quest={q} />
      ))}
      <h3 className="pt-2 font-display text-lg font-bold tracking-tight">Add a quest</h3>
      <QuestRow quest={null} />
    </div>
  );
}
