// The free AI limit pause of an account: the exact moment the worker will try again (null when nothing is paused).
export function activePause(profile: unknown): string | null {
  const v = (profile as { paused_until?: string | null } | null)?.paused_until;
  return v && new Date(v).getTime() > Date.now() ? v : null;
}
