import { redirect } from "next/navigation";
import { getCurrentProfile, gateTab } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import SoundLibrary, { type Facets, type BuildInfo } from "@/components/SoundLibrary";

export const dynamic = "force-dynamic";

export default async function SoundsPage() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/");
  gateTab(profile, "sounds");
  const db = createAdminClient();

  // what is in the library, for the filter lists (only three small columns)
  const { data, error } = await db.from("sound_library").select("kind,category,licence_code").eq("active", true).limit(5000);
  const facets: Facets = { total: 0, kinds: {}, categories: {}, licences: {} };
  for (const r of (data ?? []) as { kind: string; category: string; licence_code: string }[]) {
    facets.total++;
    facets.kinds[r.kind] = (facets.kinds[r.kind] ?? 0) + 1;
    (facets.categories[r.kind] ??= {})[r.category] = ((facets.categories[r.kind] ??= {})[r.category] ?? 0) + 1;
    facets.licences[r.licence_code] = (facets.licences[r.licence_code] ?? 0) + 1;
  }

  let build: BuildInfo | null = null;
  if (profile.isAdmin) {
    const { data: s } = await db.from("site_settings").select("sound_build_requested_at,sound_build_status").eq("id", 1).maybeSingle();
    build = { requestedAt: (s as { sound_build_requested_at?: string | null } | null)?.sound_build_requested_at ?? null, status: ((s as { sound_build_status?: BuildInfo["status"] } | null)?.sound_build_status ?? null) };
  }

  return <SoundLibrary facets={facets} notReady={Boolean(error)} isAdmin={profile.isAdmin} build={build} />;
}
