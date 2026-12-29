import { z } from "zod";
import { costFor } from "./credits";
import { ANIMATIONS, STORY_ENTERTAINMENT_ITEMS, STORY_TOWN_ITEMS, TOWN_LABEL } from "./animation";
import { EATING_TYPES, FACT_TYPES, SLIME_TYPES, STORY_GENRES } from "./categories";

export const SHORT_LENGTHS = [20, 30, 40] as const;
export const LONG_LENGTHS = [300, 480, 600] as const; // seconds: 5, 8, 10 minutes

export type CategoryGroup = { name: string; ytCategory: string; items: string[] };

const CORE_SHORT_GROUPS: CategoryGroup[] = [
  { name: "Gaming", ytCategory: "20", items: ["Gaming facts", "How games work", "Gaming history", "Gaming myths", "Top 5 gaming lists", "Scary game stories", "Game news explained", "Cheats and glitches", "Speedrun stories", "Indie gems", "Console wars", "Game secrets", "Easter eggs", "Strange bugs", "Retro games", "Esports moments", "Boss fights explained", "Game lore in 60 seconds"] },
  { name: "Nature and animals", ytCategory: "15", items: ["Amazing animals", "Deep ocean secrets", "Weird plants", "Dangerous creatures", "Dinosaurs", "Insects and bugs", "Natural wonders", "Extreme weather", "Volcanoes and earthquakes", "Animal superpowers"] },
  { name: "Space and science", ytCategory: "28", items: ["Space facts", "Planets and moons", "Black holes", "Astronauts and missions", "Strange science", "Human body facts", "Physics made simple", "Inventions that changed the world", "Mysteries of the universe", "Chemistry reactions"] },
  { name: "Cars and machines", ytCategory: "2", items: ["Supercars", "Car history", "Engines explained", "Fastest vehicles", "Electric cars", "Planes and jets", "Trains and ships", "Mega machines", "Motorcycles", "Car myths"] },
  { name: "Computers and tech", ytCategory: "28", items: ["Computer history", "How the internet works", "AI explained", "Hardware and PC building", "Phones and gadgets", "Hacking myths", "Robots", "Programming basics", "Future technology", "Tech fails"] },
  { name: "World and culture", ytCategory: "27", items: ["History facts", "Mysteries and legends", "Mythology", "Geography wonders", "Famous inventors", "Psychology tricks", "Food facts", "Movies and TV facts", "Music facts", "Sports facts", "Money and business facts", "Would you rather"] },
];

// The categories of the Studio tab, so the Story tab can make them too.
const STUDIO_GROUPS: CategoryGroup[] = [
  { name: "Facts", ytCategory: "27", items: [...FACT_TYPES] },
  { name: "Stories", ytCategory: "24", items: [...STORY_GENRES] },
  { name: "Slime ASMR", ytCategory: "24", items: [...SLIME_TYPES] },
  { name: "Eating ASMR", ytCategory: "24", items: [...EATING_TYPES] },
  { name: "Entertainment", ytCategory: "24", items: STORY_ENTERTAINMENT_ITEMS },
  { name: "In this town", ytCategory: "24", items: STORY_TOWN_ITEMS },
];

export const SHORT_GROUPS: CategoryGroup[] = [...CORE_SHORT_GROUPS, ...STUDIO_GROUPS];

export const LONG_GROUPS: CategoryGroup[] = [
  { name: "Gaming", ytCategory: "20", items: ["Full game history", "Rise and fall of a studio", "Game lore deep dive", "Why a famous game failed", "Biggest gaming scandals", "How a game was made", "Top 10 gaming lists", "Mysteries and secrets of games", "The story of a console", "Game design explained", "Speedrunning history", "Esports history", "Creepy legends in games", "Evolution of a game series", "Cancelled games", "Indie success stories"] },
  { name: "Nature and animals", ytCategory: "15", items: ["Life in the deep ocean", "Planet Earth wonders", "Animal documentary", "Extinct animals", "The most dangerous animals", "Rainforests and jungles", "How animals survive", "Natural disasters explained"] },
  { name: "Space and science", ytCategory: "28", items: ["Journey through the solar system", "Black holes explained", "History of space exploration", "The Big Bang to today", "Scientists who changed the world", "How the human body works", "Great inventions", "Unsolved mysteries of science"] },
  { name: "Cars and machines", ytCategory: "2", items: ["History of a car brand", "How engines work", "Fastest cars ever", "The story of aviation", "Electric cars explained", "Mega construction", "Famous car failures", "Racing history"] },
  { name: "Computers and tech", ytCategory: "28", items: ["History of computers", "How the internet was built", "AI explained from zero", "Rise and fall of a tech company", "Building a PC explained", "History of smartphones", "Hacking stories", "The future of technology"] },
  { name: "World and culture", ytCategory: "27", items: ["Ancient civilizations", "Mysteries of history", "Mythology stories", "Strangest places on Earth", "Famous explorers", "Psychology explained", "Economics explained", "History of food", "Movies behind the scenes", "Sports legends"] },
];

export const SHORT_CATEGORIES = CORE_SHORT_GROUPS.flatMap((g) => g.items); // what a video can be about when no category is ticked
export const LONG_CATEGORIES = LONG_GROUPS.flatMap((g) => g.items);

// The YouTube category number for a chosen category (Gaming 20, Science and Tech 28, Autos 2, Pets and Animals 15, Education 27).
export function ytCategoryFor(category: string): string {
  const all = [...SHORT_GROUPS, ...LONG_GROUPS];
  return all.find((g) => g.items.includes(category))?.ytCategory ?? "27";
}

export const SFX_KINDS = ["whoosh", "pop", "ding", "hit"] as const;

// Soft background music made by the site itself (same names as worker/audio.ts).
export const BUILTIN_MUSIC = ["Calm Morning", "Soft Lo-Fi", "Dreamy Clouds", "Gentle Piano", "Warm Sunset", "Quiet Mystery", "Hopeful Dawn", "Playful Breeze"];

export const storyOptionsSchema = z.object({
  format: z.enum(["short", "long"]),
  durationSec: z.number().int().min(20).max(600),
  categories: z.array(z.string().trim().max(60)).max(30).default([]),
  topic: z.string().trim().max(600).default(""),
  bg: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#ffffff"),
  music: z.string().max(60).default("ai"), // "ai", "none", "builtin" or a saved track id
  musicVolume: z.enum(["low", "medium", "high"]).default("low"),
  sfx: z.boolean().default(true),
  captions: z.enum(["highlight", "plain", "none"]).default("highlight"),
  transition: z.enum(["cut", "fade"]).default("cut"),
  zoom: z.boolean().default(true),
  moveCharacter: z.boolean().default(true),
  pictures: z.preprocess((v) => (v === "wan" ? "drawn" : v), z.enum(["ai", "stock", "mix", "code", "animated", "drawn"])).default("ai"), // "wan" (removed) opens as the AI movement and animation style
  bgStyle: z.enum(["plain", "gradient", "dots", "shapes", "rays", "grid"]).default("shapes"),
  bgImage: z.string().uuid().nullable().default(null),
  viral: z.boolean().default(true),
  reviewFirst: z.boolean().default(false), // stop after the script is written so the person can read and edit it
  // How the whole video is animated: "character" is the person's own character; "ai" and "roblox" are drawn entirely by code.
  animation: z.enum(ANIMATIONS).default("character"),
  // The five looks of the Story tab (see LOOKS). When it is missing, it is worked out from `pictures` and `animation`.
  look: z.enum(["real", "ai", "mix", "roblox", "aianim"]).optional(),
  // Put the person's own character in the video. Optional in every look.
  useCharacter: z.boolean().default(true),
});
export type StoryOptions = z.infer<typeof storyOptionsSchema>;

// Pixel art + shapes and the animated pixel cartoon were removed from the Story tab. Settings saved with them (and autopilot
// repeating an old video) now use AI pictures instead, so nothing breaks. Real photos ("stock") are one of the five looks again.
export const modernPictures = (p: StoryOptions["pictures"]): StoryOptions["pictures"] => (p === "code" || p === "animated" || p === "drawn" ? "ai" : p);

// ---- the five looks -------------------------------------------------------------------------------------------------------------------
export type Look = "real" | "ai" | "mix" | "roblox" | "aianim";
export const LOOKS: { id: Look; label: string; about: string }[] = [
  { id: "real", label: "Real photos or videos", about: "Real, free-to-reuse photos, or real video clips for the categories made of video (ASMR, Stories)." },
  { id: "ai", label: "AI photos", about: "Pictures made by the AI for every scene." },
  { id: "mix", label: "Mix of AI and real", about: "Some scenes use AI pictures, some use real photos." },
  { id: "roblox", label: "Roblox animation", about: "A blocky 3D cartoon world drawn by code." },
  { id: "aianim", label: "AI animation", about: "A flat, colourful cartoon world drawn by code." },
];

// Categories that always use one look, whatever the person picked.
export const ASMR_GROUPS = ["Slime ASMR", "Eating ASMR"];
export const forcedLookOf = (group: string): Look | null => (ASMR_GROUPS.includes(group) ? "real" : group === "In this town" ? "roblox" : null);
/** Groups that are made of real video clips when the look is "real". */
export const FOOTAGE_GROUPS = ["Slime ASMR", "Eating ASMR", "Stories"];
/** Entertainment (funny stories) only exists as an animation. */
const ANIMATED_LOOKS: Look[] = ["roblox", "aianim"];

export function lookOf(o: Pick<StoryOptions, "look" | "pictures" | "animation">): Look {
  if (o.look) return o.look;
  if (o.animation === "roblox") return "roblox";
  if (o.animation === "ai") return "aianim";
  return o.pictures === "stock" ? "real" : o.pictures === "mix" ? "mix" : "ai";
}

/**
 * Works out how one queued video is made. When ticked categories need a fixed look (ASMR is always real video, "In this town" is always Roblox
 * animation) or the look is "real" and Stories is ticked, one ticked category is picked for this video and its rule applies to it.
 * Used when a video is queued, and again for every autopilot video.
 */
export function resolveStory(input: StoryOptions, rand: () => number = Math.random): { o: StoryOptions; category: string | null; footage: boolean } {
  const ticked = input.categories;
  const base = lookOf(input);
  const touched = SHORT_GROUPS.filter((g) => g.items.some((i) => ticked.includes(i)));
  const needsPick = touched.some((g) => forcedLookOf(g.name) || (base === "real" && FOOTAGE_GROUPS.includes(g.name)) || (g.name === "Entertainment" && !ANIMATED_LOOKS.includes(base)));
  let categories = ticked;
  let look: Look = base;
  let category: string | null = ticked.length === 1 ? ticked[0] : null;
  let footage = false;
  if (needsPick && touched.length) {
    const g = touched[Math.floor(rand() * touched.length)];
    categories = g.items.filter((i) => ticked.includes(i));
    const forced = forcedLookOf(g.name);
    if (forced) look = forced;
    else if (g.name === "Entertainment" && !ANIMATED_LOOKS.includes(look)) look = "aianim";
    if (look === "real" && FOOTAGE_GROUPS.includes(g.name)) {
      footage = true;
      category = g.name;
    } else category = categories.length === 1 ? categories[0] : g.name === "In this town" ? TOWN_LABEL : null;
  }
  const pictures: StoryOptions["pictures"] = look === "real" ? "stock" : look === "mix" ? "mix" : "ai";
  const animation: StoryOptions["animation"] = look === "roblox" ? "roblox" : look === "aianim" ? "ai" : "character";
  return { o: { ...input, categories, look, pictures, animation }, category, footage };
}

// Credits: shorts cost the same as other videos. Long videos cost 5 credits per started minute.
export function storyCost(o: { format: "short" | "long"; durationSec: number }, per15s = 5): number {
  return o.format === "long" ? 5 * Math.ceil(o.durationSec / 60) : costFor(o.durationSec, per15s);
}

export const validDuration = (format: "short" | "long", s: number) =>
  (format === "short" ? SHORT_LENGTHS : LONG_LENGTHS).includes(s as never);

// Categories the person adds themselves in Settings (kept in their preferences).
export type CustomCategory = { name: string; items: string[] };

export function cleanCustomCategories(raw: unknown): CustomCategory[] {
  if (!Array.isArray(raw)) return [];
  const out: CustomCategory[] = [];
  for (const c of raw.slice(0, 20)) {
    const name = typeof c?.name === "string" ? c.name.replace(/[<>]/g, "").trim().slice(0, 40) : "";
    if (!name) continue;
    const items = Array.isArray(c?.items)
      ? Array.from(new Set((c.items as unknown[]).filter((i): i is string => typeof i === "string").map((i) => i.replace(/[<>]/g, "").trim().slice(0, 60)).filter(Boolean))).slice(0, 40)
      : [];
    out.push({ name, items });
  }
  return out;
}
