// Which saved setup a channel uses for each API card.
// "shared" rows (no channel) are the account's default. A channel's own row replaces the shared one for that channel only.

export type KeyRowLite = { provider: string; channel_id: string | null; incomplete?: boolean | null };

// Cards that can be copied between channels. The YouTube connection is a login, so it is never copied.
export const COPYABLE_CARDS = ["script", "voice", "video", "art", "ytapp", "kaggle"] as const;
export type CopyableCard = (typeof COPYABLE_CARDS)[number];
export const isCopyable = (s: string): s is CopyableCard => (COPYABLE_CARDS as readonly string[]).includes(s);

export const CARD_NAMES: Record<CopyableCard, string> = {
  script: "Script writer",
  voice: "Voice",
  video: "Video / visuals",
  art: "Drawing AI",
  ytapp: "YouTube app (Google)",
  kaggle: "Kaggle GPU",
};

export type Scope = "own" | "shared";

// For every provider: the channel's own row if it has one, otherwise the shared row.
export function pickEffective<T extends KeyRowLite>(rows: T[], channelId?: string | null): Map<string, { row: T; scope: Scope }> {
  const out = new Map<string, { row: T; scope: Scope }>();
  for (const r of rows) if (!r.channel_id) out.set(r.provider, { row: r, scope: "shared" });
  if (channelId) for (const r of rows) if (r.channel_id === channelId) out.set(r.provider, { row: r, scope: "own" });
  return out;
}

// The provider names that count as "set up" for a channel (a setup that still needs its key does not count).
export function readyProviders<T extends KeyRowLite>(rows: T[], channelId?: string | null): string[] {
  const out: string[] = [];
  for (const [provider, { row }] of pickEffective(rows, channelId)) if (!row.incomplete) out.push(provider);
  return out;
}
