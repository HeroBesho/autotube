// Credit cost of one video. 5 credits per started 15 seconds.
export function costFor(durationSec: number): number {
  return 5 * Math.ceil(durationSec / 15);
}

export const DURATIONS = [15, 30, 60] as const;

export const CATEGORIES = [
  "Gaming",
  "Facts & trivia",
  "Stories",
  "News & trends",
  "Education",
  "Entertainment",
  "Other",
] as const;
