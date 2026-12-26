import { notFound } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import AdminPanel, {
  type AdminAd,
  type AdminAdSettings,
  type AdminCode,
  type AdminPayout,
  type AdminPlan,
  type AdminUser,
  type DailyPoint,
} from "@/components/AdminPanel";
import { getPlatform } from "@/lib/platform";
import type { AdminQuest } from "@/components/PlatformAdmin";
import FixList, { type FixItem } from "@/components/FixList";

export default async function AdminPage() {
  const me = await getCurrentProfile();
  // Anyone except the owner account gets a normal "not found" page, so the panel's existence stays private.
  if (!me || !me.isAdmin) notFound();

  const owner = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const db = createAdminClient();
  const since30 = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);

  const [usersRes, plansRes, codesRes, payoutRes, videosRes, todayRes, adsRes, adSetRes] = await Promise.all([
    db.from("profiles").select("id,email,role,plan_id,credits,created_at").order("created_at", { ascending: false }).limit(500),
    db.from("plans").select("*").order("sort"),
    db.from("redeem_codes").select("code,credits,plan_id,max_uses,used_count,expires_at").order("created_at", { ascending: false }).limit(200),
    db.from("payout_settings").select("*").eq("id", 1).single(),
    db.from("videos").select("user_id,created_at").gte("created_at", since30).limit(20000),
    db.from("videos").select("id", { count: "exact", head: true }).gte("created_at", startOfDay.toISOString()),
    db.from("ads").select("id,title,image_url,link_url,active,clicks").order("created_at", { ascending: false }).limit(100),
    db.from("ad_settings").select("mode,adsense_client,slot_top,slot_bottom").eq("id", 1).single(),
  ]);

  const [platform, questsRes] = await Promise.all([
    getPlatform(),
    db.from("quests").select("id,title,description,reward,kind,target,repeatable,max_claims,enabled").order("sort").order("created_at"),
  ]);
  const fixRes = await db.from("feedback").select("id,area,verdict,item_ref,prompt,note,status,user_email,created_at,payload").eq("verdict", "wrong").order("created_at", { ascending: false }).limit(300);
  const videos = videosRes.data ?? [];
  const counts = new Map<string, number>();
  for (const v of videos) counts.set(v.user_id, (counts.get(v.user_id) ?? 0) + 1);

  // Videos per day for the last 7 days (UTC), oldest first.
  const buckets = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setUTCHours(0, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() - (6 - i));
    return { key: d.toISOString().slice(0, 10), label: d.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" }), count: 0 };
  });
  for (const v of videos) {
    const hit = buckets.find((b) => b.key === String(v.created_at).slice(0, 10));
    if (hit) hit.count++;
  }
  const daily: DailyPoint[] = buckets.map(({ label, count }) => ({ label, count }));

  const plans = (plansRes.data ?? []) as AdminPlan[];
  const priceOf = new Map(plans.map((p) => [p.id, Number(p.price_usd)]));

  const users: AdminUser[] = (usersRes.data ?? []).map((u) => ({
    ...u,
    role: owner && u.email.toLowerCase() === owner ? "admin" : "user",
    videos30: counts.get(u.id) ?? 0,
  }));
  const paidUsers = users.filter((u) => (priceOf.get(u.plan_id) ?? 0) > 0);

  return (
    <div>
      <h1 className="mb-6 font-display text-2xl font-bold tracking-tight">Admin</h1>
      <AdminPanel
        users={users}
        plans={plans}
        codes={(codesRes.data ?? []) as AdminCode[]}
        payout={(payoutRes.data ?? {
          account_holder: null,
          bank_name: null,
          account_details: null,
          notes: null,
        }) as AdminPayout}
        ads={(adsRes.data ?? []) as AdminAd[]}
        adSettings={(adSetRes.data ?? { mode: "own", adsense_client: null, slot_top: null, slot_bottom: null }) as AdminAdSettings}
        daily={daily}
        platform={platform}
        quests={(questsRes.data ?? []) as AdminQuest[]}
        stats={{
          users: users.length,
          paid: paidUsers.length,
          monthly: paidUsers.reduce((sum, u) => sum + (priceOf.get(u.plan_id) ?? 0), 0),
          videosToday: todayRes.count ?? 0,
        }}
      />
      <FixList items={(fixRes.data ?? []) as FixItem[]} />
    </div>
  );
}
