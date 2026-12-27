import { getActiveChannel, type Profile } from "@/lib/auth";

export type SaveScope = "channel" | "shared";

// Where a save or removal applies: the channel the person is working in, or the account-wide shared setup.
export async function channelIdFor(profile: Profile, scope: SaveScope | undefined): Promise<{ channelId: string | null } | { error: string }> {
  if (scope !== "channel") return { channelId: null };
  const channel = await getActiveChannel(profile);
  if (!channel) return { error: "You have no channel yet." };
  return { channelId: channel.id };
}
