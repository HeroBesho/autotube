import { getCurrentProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import CharacterManager from "@/components/CharacterManager";

export default async function CharacterPage() {
  const profile = (await getCurrentProfile())!;
  const db = createAdminClient();
  const [em, mu] = await Promise.all([
    db.from("emotes").select("id,name,path").eq("user_id", profile.id).order("created_at"),
    db.from("music_tracks").select("id,name").eq("user_id", profile.id).order("created_at"),
  ]);
  const emotes = (em.data ?? []).map((e) => ({
    id: e.id as string,
    name: e.name as string,
    url: db.storage.from("characters").getPublicUrl(e.path as string).data.publicUrl,
  }));
  const tracks = (mu.data ?? []).map((t) => ({ id: t.id as string, name: t.name as string }));

  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-2xl font-bold tracking-tight">Your character</h1>
      <p className="mt-2 max-w-[62ch] text-sm text-mist">Upload your emotes and music once. Character Story videos use them every time.</p>
      <div className="mt-6">
        <CharacterManager emotes={emotes} tracks={tracks} />
      </div>
    </div>
  );
}
