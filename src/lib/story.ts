import { z } from "zod";
import { costFor } from "./credits";

export const SHORT_LENGTHS = [30, 45, 60] as const;
export const LONG_LENGTHS = [300, 480, 600] as const; // seconds: 5, 8, 10 minutes

export const SHORT_CATEGORIES = [
  "Gaming facts", "How games work", "Gaming history", "Gaming myths", "Top 5 lists", "Scary game stories",
  "Game news explained", "Cheats and glitches", "Speedrun stories", "Indie gems", "Console wars", "Game secrets",
  "Easter eggs", "Strange bugs", "Game design lessons", "Retro games", "Esports moments", "Gamer psychology",
  "Free games worth playing", "Weird game worlds", "Boss fights explained", "Game music", "Game lore in 60 seconds",
  "Would you rather (gaming)", "Funny gaming moments",
];

export const LONG_CATEGORIES = [
  "Full game history", "Documentary: rise and fall of a studio", "Game lore deep dive", "Why a famous game failed",
  "Biggest gaming scandals", "How a game was made", "Top 10 lists", "Mysteries and secrets of games",
  "The story of a console", "Game design explained", "Speedrunning history", "Esports history",
  "Creepypasta and urban legends in games", "Evolution of a game series", "Hidden details and easter eggs",
  "Best free games guide", "Gaming myths debunked", "The economics of gaming", "Game music and sound history",
  "Retro gaming stories", "Indie success stories", "Cancelled games", "Gaming culture and communities",
  "Bugs and glitches that changed games", "Beginner guide to a genre",
];

export const SFX_KINDS = ["whoosh", "pop", "ding", "hit"] as const;

export const storyOptionsSchema = z.object({
  format: z.enum(["short", "long"]),
  durationSec: z.number().int().min(30).max(600),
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
});
export type StoryOptions = z.infer<typeof storyOptionsSchema>;

// Credits: shorts cost the same as other videos. Long videos cost 5 credits per started minute.
export function storyCost(o: { format: "short" | "long"; durationSec: number }): number {
  return o.format === "long" ? 5 * Math.ceil(o.durationSec / 60) : costFor(o.durationSec);
}

export const validDuration = (format: "short" | "long", s: number) =>
  (format === "short" ? SHORT_LENGTHS : LONG_LENGTHS).includes(s as never);
