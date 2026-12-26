import { ProviderError } from "./providers";
import { friendlyError } from "../src/lib/errors";
import type { Db } from "./pipeline";

/** Milliseconds until the next midnight in California (+5 minutes), when Google's free daily quotas start again. */
export function msUntilPacificMidnight(now = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23" }).formatToParts(now);
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return (86400 - (g("hour") * 3600 + g("minute") * 60 + g("second"))) * 1000 + 5 * 60 * 1000;
}

// A free AI used up its limit: how long to wait (ms), or null when the error is something else.
export function limitWaitMs(e: unknown): number | null {
  const msg = e instanceof Error ? e.message : "";
  // Cloudflare's free drawing quota refreshes at midnight UTC
  if (/Cloudflare pictures for today are used up/i.test(msg)) {
    const now = new Date();
    // just after midnight UTC the quota may not be refreshed yet: look again in 20 minutes instead of waiting a whole day
    if (now.getUTCHours() < 3) return 20 * 60 * 1000;
    const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 10);
    return Math.max(10 * 60 * 1000, next - now.getTime());
  }
  if (!(e instanceof ProviderError) && !/429|quota/i.test(msg)) return null;
  // Gemini's free daily quota refreshes at midnight Pacific time
  if (/\[daily-quota\]/.test(msg)) return Math.min(24 * 3600 * 1000, msUntilPacificMidnight());
  // A "per day" token limit that is nearly spent only gives back a trickle (about 2 tokens a second), and a video needs tens of thousands.
  // Trying again every ten minutes just spends the trickle on small lookups and starts another ten minutes, so wait for a real refill:
  // at least 3 hours, or until Google's daily quota starts again, whichever comes first.
  if (/tokens per day|\(TPD\)|requests per day|\(RPD\)/i.test(msg)) {
    const told = /\[retry-after (\d+)s\]/.exec(msg);
    const own = told ? (Number(told[1]) + 20) * 1000 : 0;
    return Math.min(24 * 3600 * 1000, Math.max(own, Math.min(3 * 3600 * 1000, msUntilPacificMidnight())));
  }
  // the provider told us exactly how long to wait
  const told = /\[retry-after (\d+)s\]/.exec(msg);
  if (told && /\b429\b|rate limit|RESOURCE_EXHAUSTED|too many requests|quota/i.test(msg)) return Math.min(24 * 3600 * 1000, Math.max(60 * 1000, (Number(told[1]) + 20) * 1000));
  if (/quotaExceeded|exceeded your (daily )?quota|uploadLimitExceeded/i.test(msg)) return 3 * 3600 * 1000;
  if (!/\b429\b|rate limit|RESOURCE_EXHAUSTED|too many requests/i.test(msg)) return null;
  const m = /try again in\s*(?:(\d+)h)?\s*(?:(\d+)m(?!s))?\s*(?:([\d.]+)s)?/i.exec(msg);
  const secs = m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
  const ms = secs > 0 ? (secs + 30) * 1000 : 30 * 60 * 1000;
  return Math.min(Math.max(ms, 2 * 60 * 1000), 24 * 3600 * 1000);
}

const waitText = (ms: number) => (ms >= 3600000 ? `${Math.round(ms / 360000) / 10} hours` : `${Math.max(1, Math.round(ms / 60000))} minutes`);

// On a limit the video is put back in the queue and its owner is paused until the limit refreshes (autopilot waits too);
// anything else fails with a short, simple message.
export async function failOrPause(db: Db, video: { id: string; user_id: string }, e: unknown, rawMessage: string): Promise<void> {
  const wait = limitWaitMs(e);
  if (wait) {
    const { data } = await db.from("videos").select("created_at").eq("id", video.id).maybeSingle();
    const age = data?.created_at ? Date.now() - new Date(data.created_at as string).getTime() : 0;
    if (age < 3 * 86400000) {
      const until = new Date(Date.now() + wait).toISOString();
      await db.from("profiles").update({ paused_until: until }).eq("id", video.user_id);
      await db.from("videos").update({ status: "queued", error: `Waiting: the free AI limit is used up. It continues by itself when the timer ends (${waitText(wait)} from now).`, updated_at: new Date().toISOString() }).eq("id", video.id);
      console.log(`[video ${video.id}] limit reached, waiting until ${until}`);
      return;
    }
  }
  await db.rpc("fail_video", { p_video: video.id, p_status: "failed", p_error: friendlyError(rawMessage).slice(0, 200) });
}
