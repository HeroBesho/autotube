import { createAdminClient } from "@/lib/supabase/admin";
import { LEGACY_PROVIDERS, type SlotStatus } from "@/lib/providers";
import { missingSetup } from "@/lib/slots";

export type KeyStatus = SlotStatus;

// Which slots a user has filled. Never returns the secrets themselves.
export async function getKeyStatus(userId: string): Promise<KeyStatus> {
  const { data } = await createAdminClient()
    .from("api_keys")
    .select("provider,last4,label")
    .eq("user_id", userId);

  const out: KeyStatus = {};
  // Old keys first, so a newer slot setting wins.
  for (const row of data ?? []) {
    const slot = LEGACY_PROVIDERS[row.provider as string];
    if (slot) out[slot] = { kind: row.provider, last4: row.last4, label: null };
  }
  for (const row of data ?? []) {
    if (row.provider === "script" || row.provider === "voice" || row.provider === "video") {
      out[row.provider] = { kind: row.label, last4: row.last4, label: null };
    } else if (row.provider === "ytapp") {
      out.ytapp = { kind: null, last4: row.last4, label: row.label };
    } else if (row.provider === "youtube") {
      out.youtube = { kind: null, last4: row.last4, label: row.label };
    }
  }
  return out;
}

export function missingKeys(status: KeyStatus): string[] {
  return missingSetup(Object.keys(status));
}
