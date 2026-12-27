import { createAdminClient } from "@/lib/supabase/admin";
import { LEGACY_PROVIDERS, type SlotStatus } from "@/lib/providers";
import { missingSetup } from "@/lib/slots";
import { pickEffective, type Scope } from "@/lib/key-scope";

export type KeyStatus = SlotStatus;

type Row = { provider: string; last4: string | null; label: string | null; channel_id: string | null; incomplete: boolean | null };

function entryFor(row: Row, scope: Scope) {
  return { last4: row.last4, scope, incomplete: Boolean(row.incomplete) };
}

// Which cards a user has filled, for one channel: the channel's own setup if it has one, otherwise the shared one.
// Never returns the secrets themselves.
export async function getKeyStatus(userId: string, channelId?: string): Promise<KeyStatus> {
  const { data } = await createAdminClient().from("api_keys").select("provider,last4,label,channel_id,incomplete").eq("user_id", userId);
  return statusFromRows((data ?? []) as Row[], channelId);
}

export function statusFromRows(rows: Row[], channelId?: string | null): KeyStatus {
  const out: KeyStatus = {};
  const eff = pickEffective(rows, channelId);
  // Old keys first, so a newer slot setting wins.
  for (const [provider, { row, scope }] of Array.from(eff.entries())) {
    const slot = LEGACY_PROVIDERS[provider];
    if (slot) out[slot] = { kind: provider, label: null, ...entryFor(row, scope) };
  }
  for (const [provider, { row, scope }] of Array.from(eff.entries())) {
    if (provider === "script" || provider === "voice" || provider === "video" || provider === "art") {
      const [kind, backup] = String(row.label ?? "").split("+");
      out[provider] = { kind: kind || null, label: null, backup: backup || null, ...entryFor(row, scope) };
    } else if (provider === "ytapp" || provider === "kaggle") {
      out[provider] = { kind: null, label: row.label, ...entryFor(row, scope) };
    }
  }
  // The YouTube connection belongs to one channel only.
  for (const row of rows) {
    if (row.provider === "youtube" && (!channelId || row.channel_id === channelId)) out.youtube = { kind: null, label: row.label, ...entryFor(row, "own") };
  }
  return out;
}

export function missingKeys(status: KeyStatus): string[] {
  return missingSetup(Object.entries(status).filter(([, v]) => v && !v.incomplete).map(([k]) => k));
}

// A non-secret summary of each channel's setup, so the page can show where a card comes from.
export type ChannelSetup = Partial<Record<string, { kind: string | null; scope: Scope; incomplete: boolean }>>;
export async function getChannelSetups(userId: string, channelIds: string[]): Promise<Record<string, ChannelSetup>> {
  const { data } = await createAdminClient().from("api_keys").select("provider,last4,label,channel_id,incomplete").eq("user_id", userId);
  const rows = (data ?? []) as Row[];
  const out: Record<string, ChannelSetup> = {};
  for (const id of [...channelIds, "shared"]) {
    const st = statusFromRows(rows, id === "shared" ? null : id);
    const o: ChannelSetup = {};
    for (const card of ["script", "voice", "video", "art", "ytapp", "kaggle"] as const) {
      const e = st[card];
      if (e) o[card] = { kind: e.kind ?? e.label ?? null, scope: e.scope ?? "shared", incomplete: Boolean(e.incomplete) };
    }
    out[id] = o;
  }
  return out;
}
