// The two ways a Story tab video can be animated by code (no pictures are downloaded or painted), and the Entertainment video types.
// Shared by the site and the worker.

export const ANIMATIONS = ["character", "ai", "roblox"] as const;
export type AnimationKind = (typeof ANIMATIONS)[number];
export const ANIMATION_LABEL: Record<AnimationKind, string> = { character: "My character", ai: "AI animation", roblox: "Roblox animation" };
export const ANIMATION_ABOUT: Record<AnimationKind, string> = {
  character: "Your own uploaded character and the drawing options above.",
  ai: "A smooth flat 2D cartoon, drawn and moved by code: people, props, camera, sound effects and music. No pictures to download.",
  roblox: "A blocky 3D Roblox-style world, built from boxes and moved by code: people, crowds, props, camera, sound effects and music.",
};

export type EntertainmentType = {
  label: string;
  kind: "funny" | "town"; // a funny story told as a short film, or the trending "In this town..." video
  style: "ai" | "roblox" | "either";
  crowd?: string; // what everybody in town does (town videos)
  scene?: string; // the look: party, ladder or plain
};

export const TOWN_LABEL = "In this town... (a fresh idea every time)";
export const FUNNY_TYPES: EntertainmentType[] = [
  { label: "Funny story (AI animation)", kind: "funny", style: "ai" },
  { label: "Funny story (Roblox animation)", kind: "funny", style: "roblox" },
];
// The trending "In this town everyone ... except me" video: always Roblox animation, and the AI picks a fresh idea every time.
export const TOWN_TYPE: EntertainmentType = { label: TOWN_LABEL, kind: "town", style: "roblox", crowd: "" };
export const ENTERTAINMENT: EntertainmentType[] = [...FUNNY_TYPES, TOWN_TYPE];
export const ENTERTAINMENT_LABELS = FUNNY_TYPES.map((e) => e.label); // the tick list of the Entertainment category
export const entertainmentFor = (label: string) => ENTERTAINMENT.find((e) => e.label === label) ?? null;

// Story tab: the chips under "Entertainment" and "In this town". "Funny story" works with both looks; "In this town" is Roblox animation only.
export const STORY_FUNNY = "Funny story";
export const STORY_ENTERTAINMENT_ITEMS = [STORY_FUNNY];
export const STORY_TOWN_ITEMS = [TOWN_LABEL];
export const ROBLOX_ONLY_ITEMS: string[] = [TOWN_LABEL];
export const isRobloxOnly = (item: string) => ROBLOX_ONLY_ITEMS.includes(item);

/** The Entertainment type a Story tab chip stands for. */
export function entertainmentFromChip(chip: string): EntertainmentType | null {
  if (chip === STORY_FUNNY) return { label: STORY_FUNNY, kind: "funny", style: "either" };
  return chip === TOWN_LABEL ? TOWN_TYPE : null;
}
