// Turns a long technical error into one short sentence anyone can understand.
export function friendlyError(raw: string | null | undefined): string {
  const t = (raw ?? "").replace(/\s+/g, " ").trim();
  if (!t) return "";
  const has = (r: RegExp) => r.test(t);
  if (has(/quotaExceeded|exceeded your (daily )?quota|uploadLimitExceeded/i)) return "YouTube's daily upload limit was reached. Try again tomorrow.";
  if (has(/429|rate limit|too many requests|tokens per (day|minute)|\bTPD\b|\bTPM\b|RESOURCE_EXHAUSTED/i)) return "The free AI used up its limit for now. It continues by itself when the limit refreshes.";
  if (has(/413|request too large|too large|context length|maximum context/i)) return "The script was too big for the free AI. Try a shorter video.";
  if (has(/\b(401|403)\b|invalid api key|unauthorized|permission denied|forbidden/i)) return "A key was rejected. Check your keys on the API keys tab.";
  if (has(/NO_CREDITS|not enough credits/i)) return "You are out of credits.";
  if (has(/DAILY_LIMIT/i)) return "You reached today's video limit.";
  if (has(/blocked|safety|policy/i) && t.length < 160) return t;
  if (has(/\b(500|502|503|504)\b|timed? ?out|timeout|fetch failed|ECONN|ENOTFOUND|network/i)) return "A free service did not answer. Press Retry in a few minutes.";
  if (t.length <= 110 && !t.includes("{")) return t;
  return "Something went wrong. Press Retry.";
}
