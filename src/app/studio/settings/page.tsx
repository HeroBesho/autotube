import { normCat } from "@/lib/categories";
import { redirect } from "next/navigation";
import { getCurrentProfile, gateTab } from "@/lib/auth";
import InlineAd from "@/components/InlineAd";
import { createAdminClient } from "@/lib/supabase/admin";
import { cleanCustomCategories } from "@/lib/story";
import SettingsForm from "@/components/SettingsForm";

export default async function SettingsPage() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/");
  gateTab(profile, "settings");
  const { data: plan } = await createAdminClient().from("plans").select("name").eq("id", profile.plan_id).single();
  const p = profile.preferences as Record<string, unknown>;

  return (
    <>
    <SettingsForm
      email={profile.email}
      planName={plan?.name ?? "Free"}
      isAdmin={profile.isAdmin}
      customCategories={cleanCustomCategories(p.customCategories)}
      initial={{
        language: typeof p.language === "string" ? p.language : "en",
        tone: typeof p.tone === "string" ? p.tone : "friendly",
        privacy: typeof p.privacy === "string" ? p.privacy : "private",
        footer: typeof p.footer === "string" ? p.footer : "",
        duration: [15, 30, 60].includes(Number(p.duration)) ? Number(p.duration) : 30,
        category: typeof p.category === "string" ? normCat(p.category) : "",
        series: p.series === true,
        captions: p.captions !== false,
        autoThumbnail: p.autoThumbnail !== false,
      }}
    />
    <div className="mt-8 max-w-4xl">
      <InlineAd planId={profile.plan_id} offset={9} />
    </div>
    </>
  );
}
