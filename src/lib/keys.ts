import { createAdminClient } from "@/lib/supabase/admin";
import { LEGACY_PROVIDERS, type SlotStatus } from "@/lib/providers";
import { missingSetup } from "@/lib/slots";

export type KeyStatus = SlotStatus;

// Which slots a user has filled. Never returns the secrets themselves.
export async function getKeyStatus(userId: string, channelId?: string): Promise<KeyStatus> {
  const { data } = await createAdminClient()
    .from("api_keys")
    .select("provider,last4,label,channel_id")
    .eq("user_id", userId);

  const out: KeyStatus = {};
  // Old keys first, so a newer slot setting wins.
  for (const row of data ?? []) {
    const slot = LEGACY_PROVIDERS[row.provider as string];
    if (slot) out[slot] = { kind: row.provider as string, last4: row.last4 as string | null, label: null };
  }
  for (const row of data ?? []) {
    const provider = row.provider as string;
    if (provider === "script" || provider === "voice" || provider === "video" || provider === "art") {
      const [kind, backup] = String(row.label ?? "").split("+");
      out[provider] = { kind: kind || null, last4: row.last4 as string | null, label: null, backup: backup || null };
    } else if (provider === "ytapp") {
      out.ytapp = { kind: null, last4: row.last4 as string | null, label: row.label as string | null };
    } else if (provider === "kaggle") {
      out.kaggle = { kind: null, last4: row.last4 as string | null, label: row.label as string | null };
    } else if (provider === "youtube" && (!channelId || row.channel_id === channelId)) {
      out.youtube = { kind: null, last4: row.last4 as string | null, label: row.label as string | null };
    }
  }
  return out;
}

export function missingKeys(status: KeyStatus): string[] {
  return missingSetup(Object.keys(status));
}
