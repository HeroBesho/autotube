import { createAdminClient } from "@/lib/supabase/admin";
import AdBanner from "@/components/AdBanner";

// A picture ad placed inside a page. It shows only for plans that have ads turned on in the admin panel,
// and only when at least one active ad exists. Anything missing just means nothing is shown.
export default async function InlineAd({ planId, offset = 0 }: { planId: string; offset?: number }) {
  const db = createAdminClient();
  const [planRes, adsRes] = await Promise.all([
    db.from("plans").select("show_ads").eq("id", planId).single(),
    db.from("ads").select("id,title,image_url").eq("active", true).order("created_at", { ascending: false }).limit(10),
  ]);
  if (!planRes.data?.show_ads) return null;
  const ads = (adsRes.data ?? []) as { id: string; title: string; image_url: string }[];
  if (ads.length === 0) return null;
  return (
    <div className="my-2">
      <AdBanner ads={ads} offset={offset} />
    </div>
  );
}
