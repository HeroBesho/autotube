import { redirect } from "next/navigation";
import { getActiveChannel, getCurrentProfile, tabAllowed } from "@/lib/auth";
import InlineAd from "@/components/InlineAd";
import { createAdminClient } from "@/lib/supabase/admin";
import CharacterManager from "@/components/CharacterManager";

export default async function CharacterPage() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/");
  if (!tabAllowed(profile, "character")) redirect("/studio");
  const channel = (await getActiveChannel(profile))!;
  const db = createAdminClient();
  const [em0, mu, bgRows] = await Promise.all([
    db.from("emotes").select("id,name,path,description").eq("user_id", profile.id).eq("channel_id", channel.id).order("created_at"),
    db.from("music_tracks").select("id,name").eq("user_id", profile.id).eq("channel_id", channel.id).order("created_at"),
    db.from("backgrounds").select("id,name,path").eq("user_id", profile.id).eq("channel_id", channel.id).order("created_at"),
  ]);
  // Works before update-8 has been run too (no notes yet).
  const em = em0.error ? await db.from("emotes").select("id,name,path").eq("user_id", profile.id).eq("channel_id", channel.id).order("created_at") : em0;
  const all = (em.data as { id: string; name: string; path: string; description?: string | null }[] | null) ?? [];
  const modelRow = all.find((e) => e.name === "__model");
  const model = modelRow ? { id: modelRow.id, url: db.storage.from("characters").getPublicUrl(modelRow.path).data.publicUrl } : null;
  const parts = all.filter((e) => e.name.startsWith("__part_")).map((e) => ({ id: e.id, key: e.name.slice(7), url: db.storage.from("characters").getPublicUrl(e.path).data.publicUrl }));
  const faces = all.filter((e) => e.name.startsWith("__face_")).map((e) => ({ id: e.id, emotion: e.name.slice(7), url: db.storage.from("characters").getPublicUrl(e.path).data.publicUrl }));
  const emotes = all.filter((e) => !e.name.startsWith("__")).map((e) => ({
    id: e.id,
    name: e.name,
    description: e.description ?? "",
    url: db.storage.from("characters").getPublicUrl(e.path).data.publicUrl,
  }));
  const backgrounds = ((bgRows.data ?? []) as { id: string; name: string; path: string }[]).map((b) => ({ id: b.id, name: b.name, url: db.storage.from("characters").getPublicUrl(b.path).data.publicUrl }));
  const tracks = (mu.data ?? []).map((t) => ({ id: t.id as string, name: t.name as string }));

  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-2xl font-bold tracking-tight">Character for {channel.name}</h1>
      <p className="mt-2 max-w-[62ch] text-sm text-mist">Upload your emotes and music once. Character Story videos use them every time.</p>
      <div className="mt-6">
        <CharacterManager emotes={emotes} tracks={tracks} backgrounds={backgrounds} model={model} parts={parts} faces={faces} rig={(channel.preferences as { rig?: { shoulder?: [number, number]; hand?: [number, number]; neck?: [number, number]; armW?: number } } | null)?.rig ?? null} />
      </div>
      <div className="mt-8">
        <InlineAd planId={profile.plan_id} offset={6} />
      </div>
    </div>
  );
}
