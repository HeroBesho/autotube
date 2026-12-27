// What each category can be narrowed down to, per channel. Shared by the site and the worker.
import { ENTERTAINMENT_LABELS } from "./animation";

export const FACT_TYPES = [
  "Science Facts", "Psychology Facts", "Space Facts", "History Facts", "Geography Facts", "Technology Facts", "Animal Facts", "Human Body Facts",
  "Mystery Facts", "Weird Facts", "Dark Facts", "Myth vs. Fact", "Shocking Facts", "General Knowledge", "Ancient Civilizations", "Unexplained Phenomena",
] as const;

export const STORY_GENRES = [
  "Mystery", "Horror-inspired suspense (non-graphic)", "Emotional Stories", "Plot Twists", "Fictional Stories", "Interesting Life Stories", "Fantasy Stories", "Unexpected Endings",
] as const;

export const SLIME_TYPES = [
  "Slime Making", "Slime Mixing", "Slime Stretching", "Slime Playing", "Colorful Slime", "Satisfying Slime Textures", "Slime Crushing", "Slime Manipulation",
] as const;

// Search words that find footage of each kind. Only used to look for legally reusable clips.
export const SLIME_QUERIES: Record<string, string[]> = {
  "Slime Making": ["making slime", "slime recipe"],
  "Slime Mixing": ["mixing slime", "slime mix colors"],
  "Slime Stretching": ["stretching slime", "slime stretch"],
  "Slime Playing": ["playing with slime", "slime hands"],
  "Colorful Slime": ["colorful slime", "rainbow slime"],
  "Satisfying Slime Textures": ["slime texture", "glitter slime"],
  "Slime Crushing": ["crushing slime", "squishing slime"],
  "Slime Manipulation": ["slime pull", "slime squeeze"],
};

export const EATING_TYPES = [
  "Noodles", "Burgers and fast food", "Fruit", "Desserts and sweets", "Pizza", "Sushi and seafood", "Crunchy snacks", "Street food",
] as const;

export const EATING_QUERIES: Record<string, string[]> = {
  "Noodles": ["eating noodles", "slurping noodles"],
  "Burgers and fast food": ["eating burger", "eating fries"],
  "Fruit": ["eating fruit", "biting apple"],
  "Desserts and sweets": ["eating dessert", "eating cake", "eating ice cream"],
  "Pizza": ["eating pizza"],
  "Sushi and seafood": ["eating sushi"],
  "Crunchy snacks": ["eating chips", "crunchy snack"],
  "Street food": ["eating street food"],
};

export type OptionKey = "facts" | "storyGenres" | "slime" | "eating" | "entertainment";

export const OPTION_GROUPS: { key: OptionKey; category: string; title: string; hint: string; items: readonly string[] }[] = [
  { key: "facts", category: "Facts", title: "Fact types", hint: "Facts videos are only made about the types you leave ticked.", items: FACT_TYPES },
  { key: "storyGenres", category: "Stories", title: "Story genres", hint: "Stories videos are only told in the genres you leave ticked.", items: STORY_GENRES },
  { key: "slime", category: "Slime ASMR", title: "Slime ASMR types", hint: "Slime ASMR videos only use footage of the types you leave ticked.", items: SLIME_TYPES },
  { key: "eating", category: "Eating ASMR", title: "Eating ASMR types", hint: "Eating ASMR videos only use footage of the foods you leave ticked.", items: EATING_TYPES },
  { key: "entertainment", category: "Entertainment", title: "Entertainment types", hint: "Entertainment videos (funny stories and the trending \"In this town...\" videos, animated by code) only use the types you leave ticked. The \"In this town\" types are always Roblox animation.", items: ENTERTAINMENT_LABELS },
];

export type CatOptions = Partial<Record<OptionKey, string[]>>;

/** The ticked items of one group for a channel. Nothing saved yet means everything is on. */
export function chosenOptions(prefs: unknown, key: OptionKey): string[] {
  const group = OPTION_GROUPS.find((g) => g.key === key)!;
  const saved = (prefs as { catOptions?: CatOptions } | null | undefined)?.catOptions?.[key];
  if (!Array.isArray(saved)) return [...group.items];
  return saved.filter((x): x is string => typeof x === "string" && group.items.includes(x));
}

// Old name of the Facts category. Videos and settings made before the merge keep working.
export function normalizeCategory(c: unknown): unknown {
  return c === "Facts & trivia" ? "Facts" : c;
}

export const FOOTAGE_CATEGORIES = ["Stories", "Slime ASMR", "Eating ASMR"] as const;
export const isFootageCategory = (c: string | null | undefined): boolean => FOOTAGE_CATEGORIES.includes(normalizeCategory(c) as never);

/** Same as normalizeCategory, for places that hold a plain string. */
export const normCat = (c: string | null | undefined): string => (normalizeCategory(c ?? "") as string) || "";
