import { FAMILIES, familiesOf } from "@/lib/families";
import { redirect } from "next/navigation";
import { getActiveChannel, getCurrentProfile, gateTab } from "@/lib/auth";
import InlineAd from "@/components/InlineAd";
import { createAdminClient } from "@/lib/supabase/admin";
import { getKeyStatus, missingKeys } from "@/lib/keys";
import { SHORT_GROUPS, cleanCustomCategories } from "@/lib/story";
import StoryForm from "@/components/StoryForm";
import { Lockable } from "@/components/LockPrompt";
import { getPlatform } from "@/lib/platform";
import { priceOf } from "@/lib/platform-registry";

export default async function StoryPage() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/");
  gateTab(profile, "story");
  const channel = (await getActiveChannel(profile))!;
  const db = createAdminClient();
  const platform = await getPlatform();
  const [em, mu, status, bgRows] = await Promise.all([
    db.from("emotes").select("id,name,path").eq("user_id", profile.id).eq("channel_id", channel.id).order("created_at"),
    db.from("music_tracks").select("id,name").eq("user_id", profile.id).eq("channel_id", channel.id).order("created_at"),
    getKeyStatus(profile.id, channel.id),
    db.from("backgrounds").select("id,name,path").eq("user_id", profile.id).eq("channel_id", channel.id).order("created_at"),
  ]);
  const hasModel = (em.data ?? []).some((e) => e.name === "__model" || e.name === "__part_head" || e.name === "__part_body");
  const emotes = (em.data ?? []).filter((e) => !e.name.startsWith("__")).map((e) => ({
    id: e.id as string,
    name: e.name as string,
    description: "",
    url: db.storage.from("characters").getPublicUrl(e.path as string).data.publicUrl,
  }));
  const backgrounds = ((bgRows.data ?? []) as { id: string; name: string; path: string }[]).map((b) => ({ id: b.id, name: b.name, url: db.storage.from("characters").getPublicUrl(b.path).data.publicUrl }));
  const prefs = profile.preferences as Record<string, unknown>;
  const savedRaw = (prefs.storyDefaults ?? (channel.preferences as Record<string, unknown>).lastStory ?? undefined) as Record<string, unknown> | undefined;
  // a channel with nothing saved yet starts with the kinds of video it was made for ticked
  const fam = familiesOf(channel.preferences);
  const famItems = FAMILIES.filter((f) => fam.includes(f.id)).flatMap((f) => SHORT_GROUPS.filter((g) => (f.categories as readonly string[]).includes(g.name)).flatMap((g) => g.items));
  const saved = savedRaw ?? (famItems.length ? { categories: famItems } : undefined);
  const tracks = (mu.data ?? []).map((t) => ({ id: t.id as string, name: t.name as string }));

  return (
    <div className="max-w-5xl">
      <h1 className="font-display text-2xl font-bold tracking-tight">Character Story</h1>
      <p className="mt-2 max-w-[62ch] text-sm text-mist">
        Your character tells the story on a plain background, with photos or AI pictures, voice, music and sound effects. Vertical shorts.
      </p>
      <div className="mt-6">
        {!profile.isAdmin && platform.hidden_categories.includes("Character story") ? (
          <p className="panel p-6 text-sm text-mist">Character stories are not available right now.</p>
        ) : (
        <Lockable locked={profile.lockedCategories.includes("Character story")} id="Character story" label="Character story">
        <StoryForm hasModel={hasModel} emotes={emotes} tracks={tracks} backgrounds={backgrounds} ready={missingKeys(status).length === 0} saved={saved as never} custom={cleanCustomCategories(prefs.customCategories)} price={priceOf(platform.credit_prices, "Character story")} />
        </Lockable>
        )}
      </div>
      <div className="mt-8">
        <InlineAd planId={profile.plan_id} offset={5} />
      </div>
    </div>
  );
}
