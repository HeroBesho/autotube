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

export const ENTERTAINMENT: EntertainmentType[] = [
  { label: "Funny story (AI animation)", kind: "funny", style: "ai" },
  { label: "Funny story (Roblox animation)", kind: "funny", style: "roblox" },
  { label: "In this town everyone goes partying except me", kind: "town", style: "roblox", crowd: "dance", scene: "party" },
  { label: "In this town everyone climbs a ladder except me", kind: "town", style: "roblox", crowd: "climb", scene: "ladder" },
  { label: "In this town everyone jumps except me", kind: "town", style: "roblox", crowd: "jump" },
  { label: "In this town everyone runs except me", kind: "town", style: "roblox", crowd: "run" },
  { label: "In this town everyone is laughing except me", kind: "town", style: "roblox", crowd: "laugh" },
  { label: "In this town everyone claps except me", kind: "town", style: "roblox", crowd: "clap" },
  { label: "In this town... (a fresh idea every time)", kind: "town", style: "roblox", crowd: "" },
];
export const ENTERTAINMENT_LABELS = ENTERTAINMENT.map((e) => e.label);
export const entertainmentFor = (label: string) => ENTERTAINMENT.find((e) => e.label === label) ?? null;

// Story tab: the chips under "Entertainment". "Funny story" works with both looks; the trending "In this town" videos are Roblox only.
export const STORY_FUNNY = "Funny story";
export const TOWN_ITEMS = ENTERTAINMENT.filter((e) => e.kind === "town").map((e) => e.label);
export const STORY_ENTERTAINMENT_ITEMS = [STORY_FUNNY, ...TOWN_ITEMS];
export const ROBLOX_ONLY_ITEMS: string[] = [...TOWN_ITEMS];
export const isRobloxOnly = (item: string) => ROBLOX_ONLY_ITEMS.includes(item);

/** The Entertainment type a Story tab chip stands for. */
export function entertainmentFromChip(chip: string): EntertainmentType | null {
  if (chip === STORY_FUNNY) return { label: STORY_FUNNY, kind: "funny", style: "either" };
  return ENTERTAINMENT.find((e) => e.label === chip && e.kind === "town") ?? null;
}
