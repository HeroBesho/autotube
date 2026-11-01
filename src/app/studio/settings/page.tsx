import { getCurrentProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import SettingsForm from "@/components/SettingsForm";

export default async function SettingsPage() {
  const profile = (await getCurrentProfile())!;
  const { data: plan } = await createAdminClient().from("plans").select("name").eq("id", profile.plan_id).single();
  const p = profile.preferences as Record<string, unknown>;

  return (
    <SettingsForm
      email={profile.email}
      planName={plan?.name ?? "Free"}
      isAdmin={profile.isAdmin}
      initial={{
        language: typeof p.language === "string" ? p.language : "en",
        tone: typeof p.tone === "string" ? p.tone : "friendly",
        privacy: typeof p.privacy === "string" ? p.privacy : "private",
        footer: typeof p.footer === "string" ? p.footer : "",
        duration: [15, 30, 60].includes(Number(p.duration)) ? Number(p.duration) : 30,
        category: typeof p.category === "string" ? p.category : "",
        series: p.series === true,
        captions: p.captions !== false,
        autoThumbnail: p.autoThumbnail !== false,
      }}
    />
  );
}
