import { redirect } from "next/navigation";
import { getActiveChannel, getCurrentProfile, getMyChannels, gateTab } from "@/lib/auth";
import InlineAd from "@/components/InlineAd";
import { getChannelSetups, getKeyStatus } from "@/lib/keys";
import { headers } from "next/headers";
import { originFromHeaders } from "@/lib/site";
import KeysManager from "@/components/KeysManager";
import { getPlatform } from "@/lib/platform";

export default async function KeysPage({ searchParams }: { searchParams: { youtube?: string } }) {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/");
  gateTab(profile, "keys");
  const platform = await getPlatform();
  const active = await getActiveChannel(profile);
  const status = await getKeyStatus(profile.id, active?.id);
  const channels = (await getMyChannels(profile.id)).map((c) => ({ id: c.id, name: c.name }));
  const setups = channels.length > 1 ? await getChannelSetups(profile.id, channels.map((c) => c.id)) : {};
  const h = headers();
  const redirectUri = `${originFromHeaders((n) => h.get(n))}/api/youtube/callback`;

  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-2xl font-bold tracking-tight">API keys</h1>
      <p className="mt-2 max-w-[60ch] text-sm text-mist">
        Pick any provider for each job. Free options are marked. Keys are checked when
        you save them, stored encrypted, and are never shown again after saving.
      </p>
      <div className="mt-6">
        <KeysManager status={status} youtubeFlag={searchParams.youtube} redirectUri={redirectUri} hiddenCards={profile.isAdmin ? [] : platform.hidden_api_cards} lockedCards={profile.lockedApiCards} channels={channels} activeId={active?.id ?? ""} setups={setups} />
      </div>
      <div className="mt-8">
        <InlineAd planId={profile.plan_id} offset={7} />
      </div>
    </div>
  );
}
