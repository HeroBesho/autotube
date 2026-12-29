// Credit cost of one video: the category's price (5 by default, set in the Admin tab) per started 15 seconds.
export function costFor(durationSec: number, per15s = 5): number {
  return per15s * Math.ceil(durationSec / 15);
}

export const DURATIONS = [15, 30, 60] as const;

export const CATEGORIES = [
  "Gaming",
  "Facts",
  "Stories",
  "Slime ASMR",
  "Eating ASMR",
  "News & trends",
  "Education",
  "Entertainment",
  "In this town",
  "Other",
] as const;
