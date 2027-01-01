"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SiteSettingsAdmin, QuestsAdmin, type AdminQuest } from "@/components/PlatformAdmin";
import { CATEGORY_REGISTRY, API_CARD_REGISTRY, type PlatformSettings } from "@/lib/platform-registry";
import { AnimatePresence, MotionConfig, animate, motion, useInView, useReducedMotion } from "framer-motion";

export type AdminUser = {
  id: string;
  email: string;
  role: string;
  plan_id: string;
  credits: number;
  created_at: string;
  videos30: number;
};
export type AdminPlan = {
  id: string;
  name: string;
  price_usd: number;
  monthly_credits: number;
  daily_video_limit: number | null;
  active: boolean;
  show_ads?: boolean;
  unlimited_credits?: boolean;
  credit_refresh?: "daily" | "monthly" | "never";
  hidden_tabs?: string[] | null;
  max_channels?: number | null;
  locked_categories?: string[] | null;
  locked_api_cards?: string[] | null;
};
const TAB_CHOICES = [
  ["channels", "Channels"],
  ["story", "Story"],
  ["character", "Character"],
  ["training", "Training"],
  ["library", "Library"],
  ["upload", "Upload"],
  ["keys", "API keys"],
  ["plan", "Plan"],
  ["settings", "Settings"],
] as const;
export type AdminAd = {
  id: string;
  title: string;
  image_url: string;
  link_url: string;
  active: boolean;
  clicks: number;
};
export type AdminAdSettings = {
  mode: "own" | "adsense" | "both";
  adsense_client: string | null;
  slot_top: string | null;
  slot_bottom: string | null;
};
export type AdminCode = {
  code: string;
  credits: number;
  plan_id: string | null;
  max_uses: number;
  used_count: number;
  expires_at: string | null;
};
export type AdminPayout = {
  account_holder: string | null;
  bank_name: string | null;
  account_details: string | null;
  notes: string | null;
  payment_link?: string | null;
};
export type AdminStats = { users: number; paid: number; monthly: number; videosToday: number };
export type DailyPoint = { label: string; count: number };

type Section = "users" | "plans" | "site" | "quests" | "ads" | "codes" | "payout";
type Msg = { kind: "ok" | "error"; text: string } | null;

async function call(body: Record<string, unknown>): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  const res = await fetch("/api/admin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

// Counts up to the value the first time it scrolls into view.
function CountUp({ value, prefix = "", decimals = 0 }: { value: number; prefix?: string; decimals?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!inView || reduce || !ref.current) return;
    const node = ref.current;
    const controls = animate(0, value, {
      duration: 1.2,
      ease: "easeOut",
      onUpdate: (v) => {
        node.textContent = `${prefix}${v.toFixed(decimals)}`;
      },
    });
    return () => controls.stop();
  }, [inView, reduce, value, prefix, decimals]);
  return (
    <span ref={ref}>
      {prefix}
      {value.toFixed(decimals)}
    </span>
  );
}

// Bars grow up from the baseline one after another. Today's bar is highlighted.
function DailyChart({ data }: { data: DailyPoint[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.4 });
  const max = Math.max(1, ...data.map((d) => d.count));
  const total = data.reduce((sum, d) => sum + d.count, 0);

  return (
    <div ref={ref} className="panel p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-bold tracking-tight">Videos in the last 7 days</h2>
        <span className="text-sm tabular-nums text-mist">{total} total</span>
      </div>
      <div className="mt-5 flex gap-2 sm:gap-3" role="img" aria-label={`Videos made per day: ${data.map((d) => `${d.label} ${d.count}`).join(", ")}`}>
        {data.map((d, i) => {
          const today = i === data.length - 1;
          return (
            <div key={`${d.label}-${i}`} className="flex flex-1 flex-col items-center">
              <div className="flex h-[140px] w-full flex-col items-center justify-end">
                <span className="mb-1 text-xs tabular-nums text-mist">{d.count}</span>
                <motion.div
                  className={`w-full rounded-t-md ${today ? "bg-tally" : "bg-cobalt-soft"}`}
                  initial={{ height: 0 }}
                  animate={{ height: inView ? Math.max(4, (d.count / max) * 110) : 0 }}
                  transition={{ delay: i * 0.07, duration: 0.7, ease: "easeOut" }}
                />
              </div>
              <span className={`mt-2 text-xs ${today ? "font-semibold text-paper" : "text-mist"}`}>{d.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Notice({ msg }: { msg: Msg }) {
  return (
    <p role="status" className={`min-h-[1.25rem] text-sm ${msg?.kind === "error" ? "text-live" : "text-tally"}`}>
      {msg?.text}
    </p>
  );
}

const th = "px-4 py-3 text-left text-xs font-semibold text-mist";
const td = "px-4 py-3 text-sm";

export default function AdminPanel(props: {
  users: AdminUser[];
  plans: AdminPlan[];
  codes: AdminCode[];
  payout: AdminPayout;
  ads: AdminAd[];
  adSettings: AdminAdSettings;
  stats: AdminStats;
  daily: DailyPoint[];
  platform: PlatformSettings;
  quests: AdminQuest[];
}) {
  const [section, setSection] = useState<Section>("users");
  const sections: { id: Section; label: string }[] = [
    { id: "users", label: "Users" },
    { id: "plans", label: "Plans" },
    { id: "site", label: "Site settings" },
    { id: "quests", label: "Quests" },
    { id: "ads", label: "Ads" },
    { id: "codes", label: "Codes" },
    { id: "payout", label: "Payout account" },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: "Users", value: props.stats.users, prefix: "", decimals: 0 },
            { label: "Paid subscribers", value: props.stats.paid, prefix: "", decimals: 0 },
            { label: "Monthly revenue", value: props.stats.monthly, prefix: "$", decimals: 2 },
            { label: "Videos today", value: props.stats.videosToday, prefix: "", decimals: 0 },
          ].map((s, i) => (
            <motion.div
              key={s.label}
              className="panel px-5 py-4"
              initial={{ opacity: 0.3, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.08, duration: 0.5, ease: "easeOut" }}
              whileHover={{ y: -3 }}
            >
              <p className="text-sm text-mist">{s.label}</p>
              <p className="mt-1 font-display text-3xl font-extrabold tabular-nums">
                <CountUp value={s.value} prefix={s.prefix} decimals={s.decimals} />
              </p>
            </motion.div>
          ))}
        </div>

        <DailyChart data={props.daily} />

        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Admin sections">
          {sections.map((s) => (
            <button
              key={s.id}
              role="tab"
              aria-selected={section === s.id}
              onClick={() => setSection(s.id)}
              className={`relative rounded-lg px-4 py-2 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-tally ${
                section === s.id ? "text-ink" : "bg-ink-raised text-mist hover:text-paper"
              }`}
            >
              {section === s.id && (
                <motion.span
                  layoutId="admin-pill"
                  className="absolute inset-0 rounded-lg bg-tally"
                  transition={{ type: "spring", stiffness: 500, damping: 40 }}
                />
              )}
              <span className="relative">{s.label}</span>
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={section}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
          >
            {section === "users" && <UsersTable users={props.users} plans={props.plans} />}
            {section === "plans" && <PlansEditor plans={props.plans} />}
            {section === "site" && <SiteSettingsAdmin settings={props.platform} />}
            {section === "quests" && <QuestsAdmin quests={props.quests} />}
            {section === "ads" && <AdsManager ads={props.ads} settings={props.adSettings} />}
            {section === "codes" && <CodesManager codes={props.codes} plans={props.plans} />}
            {section === "payout" && <PayoutForm payout={props.payout} />}
          </motion.div>
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}

function UsersTable({ users, plans }: { users: AdminUser[]; plans: AdminPlan[] }) {
  const router = useRouter();
  const [credits, setCredits] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<Msg>(null);

  async function update(userId: string, patch: { planId?: string; addCredits?: number }) {
    const { ok, data } = await call({ action: "user", userId, ...patch });
    setMsg(ok ? { kind: "ok", text: "Saved." } : { kind: "error", text: String(data.error ?? "Could not save.") });
    if (ok) router.refresh();
  }

  return (
    <div>
      <Notice msg={msg} />
      <div className="panel overflow-x-auto">
        <table className="stack-table w-full min-w-[44rem]">
          <thead>
            <tr className="border-b border-ink-line">
              <th className={th}>Email</th>
              <th className={th}>Plan</th>
              <th className={th}>Credits</th>
              <th className={th}>Videos (30 days)</th>
              <th className={th}>Joined</th>
              <th className={th}>Add credits</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u, i) => (
              <tr
                key={u.id}
                className="row-in border-b border-ink-line/60 last:border-0"
                style={{ ["--i" as string]: Math.min(i, 10) }}
              >
                <td className={td} data-label="Email">
                  {u.email}
                  {u.role === "admin" && <span className="ml-2 text-xs font-semibold text-tally">Admin</span>}
                </td>
                <td className={td} data-label="Plan">
                  <label className="sr-only" htmlFor={`plan-${u.id}`}>
                    Plan for {u.email}
                  </label>
                  <select
                    id={`plan-${u.id}`}
                    value={u.plan_id}
                    onChange={(e) => update(u.id, { planId: e.target.value })}
                    className="field w-auto py-1.5"
                  >
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td className={`${td} tabular-nums`} data-label="Credits">{u.credits}</td>
                <td className={`${td} tabular-nums`} data-label="Videos (30 days)">{u.videos30}</td>
                <td className={`${td} text-mist`} data-label="Joined">{new Date(u.created_at).toLocaleDateString("en-GB")}</td>
                <td className={td} data-label="Add credits">
                  <div className="flex gap-2">
                    <input
                      aria-label={`Credits to add for ${u.email}`}
                      type="number"
                      value={credits[u.id] ?? ""}
                      onChange={(e) => setCredits((c) => ({ ...c, [u.id]: e.target.value }))}
                      className="field w-24 py-1.5"
                      placeholder="0"
                    />
                    <button
                      className="btn-ghost px-3 py-1.5"
                      disabled={!Number(credits[u.id])}
                      onClick={async () => {
                        await update(u.id, { addCredits: Number(credits[u.id]) });
                        setCredits((c) => ({ ...c, [u.id]: "" }));
                      }}
                    >
                      Add
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PlanRow({ plan, isNew }: { plan: AdminPlan; isNew?: boolean }) {
  const router = useRouter();
  const [p, setP] = useState({
    id: plan.id,
    name: plan.name,
    price: String(plan.price_usd),
    credits: String(plan.monthly_credits),
    daily: plan.daily_video_limit == null ? "" : String(plan.daily_video_limit),
    active: plan.active,
    showAds: Boolean(plan.show_ads),
    unlimited: Boolean(plan.unlimited_credits),
    refresh: plan.credit_refresh ?? "daily",
    hidden: plan.hidden_tabs ?? [],
    maxChannels: String(plan.max_channels ?? 1),
    lockedCats: plan.locked_categories ?? [],
    lockedCards: plan.locked_api_cards ?? [],
  });
  const [msg, setMsg] = useState<Msg>(null);

  async function save() {
    const { ok, data } = await call({
      action: "plan",
      id: p.id,
      name: p.name,
      priceUsd: Number(p.price),
      monthlyCredits: Number(p.credits),
      dailyVideoLimit: p.daily === "" ? null : Number(p.daily),
      active: p.active,
      showAds: p.showAds,
      unlimitedCredits: p.unlimited,
      creditRefresh: p.refresh,
      hiddenTabs: p.hidden as never,
      maxChannels: Math.max(1, Math.min(100, Math.round(Number(p.maxChannels) || 1))),
      lockedCategories: p.lockedCats,
      lockedApiCards: p.lockedCards as never,
    });
    setMsg(ok ? { kind: "ok", text: "Saved." } : { kind: "error", text: String(data.error ?? "Could not save.") });
    if (ok) {
      if (isNew) setP({ id: "", name: "", price: "0", credits: "0", daily: "", active: true, showAds: false, unlimited: false, refresh: "daily", hidden: [], maxChannels: "1", lockedCats: [], lockedCards: [] });
      router.refresh();
    }
  }

  const input = "field py-1.5";
  return (
    <div className="panel space-y-3 p-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <label className="text-sm">
          <span className="mb-1 block text-mist">Plan id</span>
          <input
            className={input}
            value={p.id}
            disabled={!isNew}
            onChange={(e) => setP({ ...p, id: e.target.value.toLowerCase() })}
            placeholder="pro"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-mist">Name</span>
          <input className={input} value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} placeholder="Pro" />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-mist">Price per month (USD)</span>
          <input className={input} type="number" min="0" step="0.01" value={p.price} onChange={(e) => setP({ ...p, price: e.target.value })} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-mist">Credits (per refresh)</span>
          <input className={input} type="number" min="0" value={p.unlimited ? "" : p.credits} disabled={p.unlimited} placeholder={p.unlimited ? "Unlimited" : undefined} onChange={(e) => setP({ ...p, credits: e.target.value })} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-mist">Channels allowed</span>
          <input className={input} type="number" min="1" max="100" value={p.maxChannels} onChange={(e) => setP({ ...p, maxChannels: e.target.value })} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-mist">Videos per day</span>
          <input className={input} type="number" min="1" value={p.daily} onChange={(e) => setP({ ...p, daily: e.target.value })} placeholder="No limit" />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={p.unlimited} onChange={(e) => setP({ ...p, unlimited: e.target.checked })} className="h-4 w-4 accent-[#FFC933]" />
          Unlimited credits
        </label>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-mist">Credits come back</span>
          <select className="field w-auto py-1.5" value={p.refresh} disabled={p.unlimited} onChange={(e) => setP({ ...p, refresh: e.target.value as "daily" | "monthly" | "never" })}>
            <option value="daily">every day</option>
            <option value="monthly">every month</option>
            <option value="never">never</option>
          </select>
        </label>
      </div>
      <fieldset className="rounded-xl border border-ink-line p-3">
        <legend className="px-1 text-xs font-semibold text-mist">Tabs people on this plan can see</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {TAB_CHOICES.map(([id, label]) => (
            <label key={id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={!p.hidden.includes(id)}
                onChange={(e) => setP({ ...p, hidden: e.target.checked ? p.hidden.filter((x) => x !== id) : [...p.hidden, id] })}
                className="h-4 w-4 accent-[#FFC933]"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <p className="text-xs text-mist">Tabs, categories and cards that are not ticked stay visible to people on this plan with a padlock, and ask them to subscribe.</p>
      <fieldset className="rounded-xl border border-ink-line p-3">
        <legend className="px-1 text-xs font-semibold text-mist">Categories this plan can make</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {CATEGORY_REGISTRY.map((c) => (
            <label key={c.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={!p.lockedCats.includes(c.id)}
                onChange={(e) => setP({ ...p, lockedCats: e.target.checked ? p.lockedCats.filter((x) => x !== c.id) : [...p.lockedCats, c.id] })}
                className="h-4 w-4 accent-[#FFC933]"
              />
              {c.label}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="rounded-xl border border-ink-line p-3">
        <legend className="px-1 text-xs font-semibold text-mist">API cards this plan can use</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {API_CARD_REGISTRY.map((c) => (
            <label key={c.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={!p.lockedCards.includes(c.id)}
                onChange={(e) => setP({ ...p, lockedCards: e.target.checked ? p.lockedCards.filter((x) => x !== c.id) : [...p.lockedCards, c.id] })}
                className="h-4 w-4 accent-[#FFC933]"
              />
              {c.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={p.active} onChange={(e) => setP({ ...p, active: e.target.checked })} className="h-4 w-4 accent-[#FFC933]" />
          Shown to users
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={p.showAds} onChange={(e) => setP({ ...p, showAds: e.target.checked })} className="h-4 w-4 accent-[#FFC933]" />
          Show ads on this plan
        </label>
        <button onClick={save} className="btn-tally" disabled={!p.id || !p.name}>
          {isNew ? "Add plan" : "Save plan"}
        </button>
        <Notice msg={msg} />
      </div>
    </div>
  );
}

function PlansEditor({ plans }: { plans: AdminPlan[] }) {
  return (
    <div className="space-y-4">
      {plans.map((p) => (
        <PlanRow key={p.id} plan={p} />
      ))}
      <h3 className="pt-2 font-display text-lg font-bold tracking-tight">Add a plan</h3>
      <PlanRow isNew plan={{ id: "", name: "", price_usd: 0, monthly_credits: 0, daily_video_limit: null, active: true, show_ads: false }} />
    </div>
  );
}

function CodesManager({ codes, plans }: { codes: AdminCode[]; plans: AdminPlan[] }) {
  const router = useRouter();
  const [f, setF] = useState({ code: "", credits: "50", planId: "", maxUses: "1", expires: "" });
  const [msg, setMsg] = useState<Msg>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const { ok, data } = await call({
      action: "code_create",
      code: f.code || undefined,
      credits: Number(f.credits),
      planId: f.planId || null,
      maxUses: Number(f.maxUses),
      expiresAt: f.expires ? new Date(`${f.expires}T23:59:59Z`).toISOString() : null,
    });
    setMsg(ok ? { kind: "ok", text: `Created code ${data.code}.` } : { kind: "error", text: String(data.error ?? "Could not create the code.") });
    if (ok) {
      setF({ ...f, code: "" });
      router.refresh();
    }
  }

  async function remove(code: string) {
    await call({ action: "code_delete", code });
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <form onSubmit={create} className="panel space-y-3 p-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="text-sm">
            <span className="mb-1 block text-mist">Code</span>
            <input className="field py-1.5 uppercase" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} placeholder="Leave empty to generate" />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-mist">Credits to add</span>
            <input className="field py-1.5" type="number" min="0" value={f.credits} onChange={(e) => setF({ ...f, credits: e.target.value })} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-mist">Also set plan</span>
            <select className="field py-1.5" value={f.planId} onChange={(e) => setF({ ...f, planId: e.target.value })}>
              <option value="">Keep current plan</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-mist">Times it can be used</span>
            <input className="field py-1.5" type="number" min="1" value={f.maxUses} onChange={(e) => setF({ ...f, maxUses: e.target.value })} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-mist">Expires on</span>
            <input className="field py-1.5" type="date" value={f.expires} onChange={(e) => setF({ ...f, expires: e.target.value })} />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <button type="submit" className="btn-tally">
            Create code
          </button>
          <Notice msg={msg} />
        </div>
      </form>

      <div className="panel overflow-x-auto">
        <table className="stack-table w-full min-w-[36rem]">
          <thead>
            <tr className="border-b border-ink-line">
              <th className={th}>Code</th>
              <th className={th}>Credits</th>
              <th className={th}>Plan</th>
              <th className={th}>Used</th>
              <th className={th}>Expires</th>
              <th className={th}></th>
            </tr>
          </thead>
          <tbody>
            {codes.length === 0 && (
              <tr>
                <td colSpan={6} className={`${td} text-mist`}>
                  No codes yet. Create one above.
                </td>
              </tr>
            )}
            {codes.map((c, i) => (
              <tr
                key={c.code}
                className="row-in border-b border-ink-line/60 last:border-0"
                style={{ ["--i" as string]: Math.min(i, 10) }}
              >
                <td className={`${td} break-all font-semibold tracking-wide`} data-label="Code">{c.code}</td>
                <td className={`${td} tabular-nums`} data-label="Credits">{c.credits}</td>
                <td className={td} data-label="Plan">{c.plan_id ?? "None"}</td>
                <td className={`${td} tabular-nums`} data-label="Used">
                  {c.used_count} / {c.max_uses}
                </td>
                <td className={`${td} text-mist`} data-label="Expires">{c.expires_at ? new Date(c.expires_at).toLocaleDateString("en-GB") : "Never"}</td>
                <td className={td}>
                  <button className="text-sm font-semibold text-live hover:underline" onClick={() => remove(c.code)}>
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PayoutForm({ payout }: { payout: AdminPayout }) {
  const router = useRouter();
  const [f, setF] = useState({
    holder: payout.account_holder ?? "",
    bank: payout.bank_name ?? "",
    details: payout.account_details ?? "",
    notes: payout.notes ?? "",
    link: payout.payment_link ?? "",
  });
  const [msg, setMsg] = useState<Msg>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const { ok, data } = await call({
      action: "payout",
      accountHolder: f.holder,
      bankName: f.bank,
      accountDetails: f.details,
      notes: f.notes,
      paymentLink: f.link,
    });
    setMsg(ok ? { kind: "ok", text: "Saved. Users now see these details on the Plan tab." } : { kind: "error", text: String(data.error ?? "Could not save.") });
    if (ok) router.refresh();
  }

  return (
    <form onSubmit={save} className="panel max-w-2xl space-y-4 p-6">
      <p className="text-sm text-mist">
        Subscribers see these details on the Plan tab to pay for a plan. Change them any time to send payments to a
        different account.
      </p>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Account holder</span>
        <input className="field" value={f.holder} onChange={(e) => setF({ ...f, holder: e.target.value })} />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Bank or wallet name</span>
        <input className="field" value={f.bank} onChange={(e) => setF({ ...f, bank: e.target.value })} />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Account details</span>
        <textarea className="field resize-none" rows={3} value={f.details} onChange={(e) => setF({ ...f, details: e.target.value })} placeholder="Account number, IBAN or wallet number" />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Payment link (optional)</span>
        <input className="field" value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} placeholder="https://..." />
        <span className="mt-1 block text-xs text-mist">
          A checkout or payment link from your payment provider (for example Paymob, PayPal or Payoneer). It shows as a Pay now button on the Plan tab, and the provider pays out to your bank account.
        </span>
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Instructions for users</span>
        <textarea className="field resize-none" rows={3} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="For example: send the receipt to this email and you will get a code within 24 hours." />
      </label>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" className="btn-tally">
          Save payout account
        </button>
        <Notice msg={msg} />
      </div>
    </form>
  );
}

function AdRow({ ad, isNew }: { ad?: AdminAd; isNew?: boolean }) {
  const router = useRouter();
  const [f, setF] = useState({
    title: ad?.title ?? "",
    image: ad?.image_url ?? "",
    link: ad?.link_url ?? "",
    active: ad?.active ?? true,
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setMsg(null);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/admin/ad-image", { method: "POST", body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(String(data.error ?? "Upload failed."));
      setF((v) => ({ ...v, image: String(data.url) }));
    } catch (e) {
      setMsg({ kind: "error", text: e instanceof Error ? e.message : "Upload failed." });
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    const { ok, data } = await call({ action: "ad_save", id: ad?.id, title: f.title, imageUrl: f.image, linkUrl: f.link, active: f.active });
    setMsg(ok ? { kind: "ok", text: "Saved." } : { kind: "error", text: String(data.error ?? "Could not save.") });
    if (ok) {
      if (isNew) setF({ title: "", image: "", link: "", active: true });
      router.refresh();
    }
  }

  async function remove() {
    if (!ad || !confirm("Delete this ad?")) return;
    await call({ action: "ad_delete", id: ad.id });
    router.refresh();
  }

  return (
    <div className="panel grid gap-4 p-5 sm:grid-cols-[14rem_1fr]">
      <div>
        <div className="grid aspect-[16/6] w-full place-items-center overflow-hidden rounded-lg bg-ink text-xs text-mist">
          {f.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={f.image} alt="" className="h-full w-full object-cover" />
          ) : (
            "No picture yet"
          )}
        </div>
        <label className="mt-2 block text-sm">
          <span className="sr-only">Upload picture</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            disabled={busy}
            onChange={(e) => upload(e.target.files?.[0])}
            className="field file:mr-3 file:rounded-md file:border-0 file:bg-ink-line file:px-3 file:py-1 file:text-sm file:font-medium file:text-paper"
          />
        </label>
        <p className="mt-1 text-xs text-mist">Wide pictures work best, for example 970 x 250. Under 2 MB.</p>
      </div>
      <div className="space-y-3">
        <label className="block text-sm">
          <span className="mb-1 block text-mist">Advertiser or name</span>
          <input className="field py-1.5" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Brand name" />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-mist">Link when clicked</span>
          <input className="field py-1.5" value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} placeholder="https://..." />
        </label>
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} className="h-4 w-4 accent-[#FFC933]" />
            Showing
          </label>
          <button onClick={save} disabled={busy || !f.title || !f.image || !f.link} className="btn-tally">
            {isNew ? "Add ad" : "Save ad"}
          </button>
          {!isNew && (
            <>
              <button onClick={remove} className="text-sm font-semibold text-live hover:underline">
                Delete
              </button>
              <span className="text-sm tabular-nums text-mist">{ad?.clicks ?? 0} clicks</span>
            </>
          )}
          <Notice msg={msg} />
        </div>
      </div>
    </div>
  );
}

function AdsManager({ ads, settings }: { ads: AdminAd[]; settings: AdminAdSettings }) {
  return (
    <div className="space-y-4">
      <AdSenseForm settings={settings} />
      <p className="max-w-2xl text-sm text-mist">
        Picture ads only, no video. They show on every plan that has <span className="text-paper">Show ads on this plan</span> turned on (set that on the Plans tab). With more than one ad, they take turns.
      </p>
      {ads.map((a) => (
        <AdRow key={a.id} ad={a} />
      ))}
      <h3 className="pt-2 font-display text-lg font-bold tracking-tight">Add an ad</h3>
      <AdRow isNew />
    </div>
  );
}

function AdSenseForm({ settings }: { settings: AdminAdSettings }) {
  const router = useRouter();
  const [f, setF] = useState({
    mode: settings.mode,
    client: settings.adsense_client ?? "",
    top: settings.slot_top ?? "",
    bottom: settings.slot_bottom ?? "",
  });
  const [msg, setMsg] = useState<Msg>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const { ok, data } = await call({ action: "adsense", mode: f.mode, client: f.client, slotTop: f.top, slotBottom: f.bottom });
    setMsg(ok ? { kind: "ok", text: "Saved." } : { kind: "error", text: String(data.error ?? "Could not save.") });
    if (ok) router.refresh();
  }

  return (
    <form onSubmit={save} className="panel space-y-4 p-6">
      <div>
        <h3 className="font-display text-lg font-bold tracking-tight">Google AdSense (automatic ads that pay you)</h3>
        <p className="mt-1 max-w-2xl text-sm text-mist">
          Google picks and shows the ads, and pays your bank from your AdSense account. It only works after Google has approved your site and given you the IDs below. Until then, leave this on your own picture ads.
        </p>
      </div>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Which ads to show</legend>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["own", "My own pictures"],
              ["adsense", "Google AdSense"],
              ["both", "Both (top: mine, bottom: Google)"],
            ] as const
          ).map(([v, label]) => (
            <label key={v} className="cursor-pointer">
              <input type="radio" name="admode" className="peer sr-only" checked={f.mode === v} onChange={() => setF({ ...f, mode: v })} />
              <span className="block rounded-lg border border-ink-line px-3 py-2 text-sm transition peer-checked:border-tally peer-checked:bg-tally/10 peer-checked:text-tally peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-tally">
                {label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block text-sm">
          <span className="mb-1 block text-mist">Publisher ID</span>
          <input className="field py-1.5" value={f.client} onChange={(e) => setF({ ...f, client: e.target.value })} placeholder="ca-pub-1234567890123456" />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-mist">Top ad unit ID</span>
          <input className="field py-1.5" value={f.top} onChange={(e) => setF({ ...f, top: e.target.value })} placeholder="1234567890" />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-mist">Bottom ad unit ID</span>
          <input className="field py-1.5" value={f.bottom} onChange={(e) => setF({ ...f, bottom: e.target.value })} placeholder="1234567890" />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" className="btn-tally">
          Save AdSense settings
        </button>
        <Notice msg={msg} />
      </div>
    </form>
  );
}
