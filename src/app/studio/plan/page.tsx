import { getCurrentProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import RedeemBox from "@/components/RedeemBox";

type Plan = {
  id: string;
  name: string;
  price_usd: number;
  monthly_credits: number;
  daily_video_limit: number | null;
};

export default async function PlanPage() {
  const profile = (await getCurrentProfile())!;
  const db = createAdminClient();

  const [plansRes, payoutRes] = await Promise.all([
    db.from("plans").select("id,name,price_usd,monthly_credits,daily_video_limit").eq("active", true).order("sort"),
    db.from("payout_settings").select("*").eq("id", 1).single(),
  ]);

  const plans = (plansRes.data ?? []) as Plan[];
  const payout = payoutRes.data;
  const payLink = typeof payout?.payment_link === "string" && payout.payment_link.startsWith("https://") ? payout.payment_link : null;
  const hasPayout = Boolean(payout?.account_holder || payout?.bank_name || payout?.account_details || payLink);

  return (
    <div className="max-w-4xl space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Plan and credits</h1>
        <p className="mt-2 text-sm text-mist">
          You have <span className="font-semibold tabular-nums text-tally">{profile.credits}</span> credits. A 15 second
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
              <p className="mt-3 font-display text-3xl font-extrabold tabular-nums">
                {Number(p.price_usd) === 0 ? "Free" : `$${Number(p.price_usd)}`}
                {Number(p.price_usd) > 0 && <span className="text-base font-medium text-mist"> / month</span>}
              </p>
              <ul className="mt-4 space-y-1.5 text-sm text-paper/85">
                <li>{p.monthly_credits} credits</li>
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
    </div>
  );
}
