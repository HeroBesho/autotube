import { getCurrentProfile } from "@/lib/auth";
import { getKeyStatus } from "@/lib/keys";
import KeysManager from "@/components/KeysManager";

export default async function KeysPage({ searchParams }: { searchParams: { youtube?: string } }) {
  const profile = (await getCurrentProfile())!;
  const status = await getKeyStatus(profile.id);

  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-2xl font-bold tracking-tight">API keys</h1>
      <p className="mt-2 max-w-[60ch] text-sm text-mist">
        The site uses your own accounts, so you only pay each provider for the videos you make. Keys are checked when
        you save them, stored encrypted, and are never shown again after saving.
      </p>
      <div className="mt-6">
        <KeysManager status={status} youtubeFlag={searchParams.youtube} />
      </div>
    </div>
  );
}
