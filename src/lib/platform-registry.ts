// Everything the owner can show, hide, lock or price. Shared by the server and the browser (no secrets here).
// New categories, tabs and cards only need to be added to these lists to appear in the Admin tab.
import { CATEGORIES } from "./credits";

export const CATEGORY_REGISTRY: { id: string; label: string }[] = [
  ...CATEGORIES.map((c) => ({ id: c, label: c })),
  { id: "Character story", label: "Character story (Story tab)" },
];

export const TAB_REGISTRY: { id: string; label: string }[] = [
  { id: "channels", label: "Channels" },
  { id: "story", label: "Story" },
  { id: "character", label: "Character" },
  { id: "training", label: "Training" },
  { id: "library", label: "Library" },
  { id: "upload", label: "Upload" },
  { id: "keys", label: "API keys" },
  { id: "settings", label: "Settings" },
];

// Cards on the API keys tab. The ids are stable; hiding a card never deletes what is saved behind it.
export const API_CARD_REGISTRY: { id: string; label: string }[] = [
  { id: "script", label: "Script writer" },
  { id: "voice", label: "Voice" },
  { id: "video", label: "Video clips" },
  { id: "art", label: "Drawing AI" },
  { id: "ytapp", label: "YouTube app (Google)" },
  { id: "youtube", label: "YouTube channel connection" },
  { id: "kaggle", label: "Kaggle free GPU" },
];

export type PlatformSettings = {
  max_channels: number;
  hidden_categories: string[];
  hidden_tabs: string[];
  hidden_api_cards: string[];
  /** Credits per started 15 seconds, by category id. A missing category costs the default. */
  credit_prices: Record<string, number>;
};

export const DEFAULT_PRICE_PER_15S = 5;

export const DEFAULT_PLATFORM: PlatformSettings = {
  max_channels: 3,
  hidden_categories: [],
  hidden_tabs: [],
  hidden_api_cards: [],
  credit_prices: {},
};

/** The price key of a video: character stories have their own price, everything else uses its category. */
export const priceKeyFor = (category: string | null | undefined, isStory: boolean): string | null => (isStory ? "Character story" : category ?? null);

/** Credits per started 15 seconds for a category. */
export function priceOf(prices: Record<string, number> | undefined, category: string | null | undefined): number {
  const v = category ? prices?.[category] : undefined;
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.round(v) : DEFAULT_PRICE_PER_15S;
}
