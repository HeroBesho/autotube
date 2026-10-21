import { createAdminClient } from "@/lib/supabase/admin";
import type { ProviderId } from "@/lib/providers";

export type KeyStatus = Partial<Record<ProviderId, { last4: string | null; label: string | null }>>;

// Which providers a user has connected. Never returns the secrets themselves.
export async function getKeyStatus(userId: string): Promise<KeyStatus> {
  const { data } = await createAdminClient()
    .from("api_keys")
    .select("provider,last4,label")
    .eq("user_id", userId);

  const out: KeyStatus = {};
  for (const row of data ?? []) {
    out[row.provider as ProviderId] = { last4: row.last4, label: row.label };
  }
  return out;
}

export function missingKeys(status: KeyStatus): string[] {
  const missing: string[] = [];
  if (!status.openai) missing.push("OpenAI");
  if (!status.fal && !status.replicate) missing.push("fal.ai or Replicate");
  if (!status.elevenlabs) missing.push("ElevenLabs");
  if (!status.youtube) missing.push("YouTube");
  return missing;
}
