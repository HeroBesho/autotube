import { redirect } from "next/navigation";
import { getCurrentProfile, gateTab } from "@/lib/auth";
import InlineAd from "@/components/InlineAd";
import { createAdminClient } from "@/lib/supabase/admin";
import RedeemBox from "@/components/RedeemBox";

type Plan = {
  id: string;
  name: string;
  price_usd: number;
  monthly_credits: number;
  daily_video_limit: number | null;
  unlimited_credits?: boolean;
  credit_refresh?: "daily" | "monthly" | "never";
};

const LOCK_NAMES: Record<string, string> = {
  channels: "Channels", story: "Story", character: "Character", training: "Training", library: "Library", upload: "Upload", keys: "API keys", settings: "Settings",
};

export default async function PlanPage({ searchParams }: { searchParams: { locked?: string; label?: string } }) {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/");
  gateTab(profile, "plan");
  const db = createAdminClient();

  const [plansRes, payoutRes] = await Promise.all([
    db.from("plans").select("*").eq("active", true).order("sort"),
    db.from("payout_settings").select("*").eq("id", 1).single(),
  ]);

  const plans = (plansRes.data ?? []) as Plan[];
  const payout = payoutRes.data;
  const payLink = typeof payout?.payment_link === "string" && payout.payment_link.startsWith("https://") ? payout.payment_link : null;
  const hasPayout = Boolean(payout?.account_holder || payout?.bank_name || payout?.account_details || payLink);

  // Where the "Subscribe to unlock" message sent them from. Plain text only, never trusted as markup.
  const wanted = typeof searchParams.locked === "string" ? (LOCK_NAMES[searchParams.locked] ?? (typeof searchParams.label === "string" ? searchParams.label.slice(0, 60) : searchParams.locked.slice(0, 60))) : null;
  const included = new Map<string, boolean>();
  if (wanted && searchParams.locked) {
    const { data: all } = await db.from("plans").select("id,hidden_tabs,locked_categories,locked_api_cards").eq("active", true);
    for (const r of (all ?? []) as { id: string; hidden_tabs: string[] | null; locked_categories: string[] | null; locked_api_cards: string[] | null }[]) {
      const k = searchParams.locked;
      included.set(r.id, !((r.hidden_tabs ?? []).includes(k) || (r.locked_categories ?? []).includes(k) || (r.locked_api_cards ?? []).includes(k)));
    }
  }

  return (
    <div className="max-w-4xl space-y-8">
      {wanted && (
        <div className="rounded-xl border border-tally/40 bg-tally/10 px-5 py-4 text-sm">
          <p className="font-semibold text-tally">Subscribe to unlock {wanted}.</p>
          <p className="mt-1 text-paper/85">Plans marked below include it.</p>
        </div>
      )}
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Plan and credits</h1>
        <p className="mt-2 text-sm text-mist">
          You have <span className="font-semibold tabular-nums text-tally">{profile.unlimited ? "unlimited" : profile.credits}</span> credits. A 15 second
          video costs 5 credits, 30 seconds costs 10, and 60 seconds costs 20.
        </p>
      </div>

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {plans.map((p) => {
          const current = p.id === profile.plan_id;
          return (
            <li
              key={p.id}
              className={`panel p-6 ${current ? "ring-2 ring-tally" : ""}`}
              aria-current={current ? "true" : undefined}
            >
              <h2 className="font-display text-lg font-bold tracking-tight">
                {p.name}
                {current && <span className="ml-2 text-sm font-semibold text-tally">Your plan</span>}
              </h2>
              {wanted && included.get(p.id) && <p className="mt-1 text-xs font-semibold text-emerald-300">Includes {wanted}</p>}
              <p className="mt-3 font-display text-3xl font-extrabold tabular-nums">
                {Number(p.price_usd) === 0 ? "Free" : `$${Number(p.price_usd)}`}
                {Number(p.price_usd) > 0 && <span className="text-base font-medium text-mist"> / month</span>}
              </p>
              <ul className="mt-4 space-y-1.5 text-sm text-paper/85">
                <li>
                  {p.unlimited_credits
                    ? "Unlimited credits"
                    : `${p.monthly_credits} credits${p.credit_refresh === "daily" ? " every day" : p.credit_refresh === "never" ? " to start" : " every month"}`}
                </li>
                <li>{p.daily_video_limit == null ? "No daily video limit" : `Up to ${p.daily_video_limit} videos a day`}</li>
              </ul>
            </li>
          );
        })}
      </ul>

      <section className="panel p-6">
        <h2 className="font-display text-lg font-bold tracking-tight">Have a code?</h2>
        <p className="mb-4 mt-1 text-sm text-mist">Codes add credits or move you to a paid plan.</p>
        <RedeemBox />
      </section>

      {hasPayout && (
        <section className="panel p-6">
          <h2 className="font-display text-lg font-bold tracking-tight">How to pay for a plan</h2>
          {payLink && (
            <a href={payLink} target="_blank" rel="noopener noreferrer" className="btn-tally btn-sheen mt-4">
              Pay now
            </a>
          )}
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-[10rem_1fr]">
            {payout?.account_holder && (
              <>
                <dt className="text-mist">Account holder</dt>
                <dd>{payout.account_holder}</dd>
              </>
            )}
            {payout?.bank_name && (
              <>
                <dt className="text-mist">Bank</dt>
                <dd>{payout.bank_name}</dd>
              </>
            )}
            {payout?.account_details && (
              <>
                <dt className="text-mist">Account details</dt>
                <dd className="whitespace-pre-line">{payout.account_details}</dd>
              </>
            )}
            {payout?.notes && (
              <>
                <dt className="text-mist">Notes</dt>
                <dd className="whitespace-pre-line">{payout.notes}</dd>
              </>
            )}
          </dl>
        </section>
      )}
      <div className="mt-8">
        <InlineAd planId={profile.plan_id} offset={8} />
      </div>
    </div>
  );
}
