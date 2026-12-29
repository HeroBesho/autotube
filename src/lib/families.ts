// The five kinds of channel a person can choose when making a channel. Each one stands for real categories of the site.
export const FAMILIES = [
  { id: "asmr", label: "ASMR", categories: ["Slime ASMR", "Eating ASMR"] },
  { id: "town", label: "In this town", categories: ["In this town"] },
  { id: "entertainment", label: "Entertainment", categories: ["Entertainment"] },
  { id: "facts", label: "Facts", categories: ["Facts"] },
  { id: "stories", label: "Stories", categories: ["Stories"] },
] as const;

export type FamilyId = (typeof FAMILIES)[number]["id"];
export const FAMILY_IDS = FAMILIES.map((f) => f.id) as unknown as [FamilyId, ...FamilyId[]];

export function familiesOf(prefs: unknown): FamilyId[] {
  const v = (prefs as { families?: unknown } | null | undefined)?.families;
  return Array.isArray(v) ? (v.filter((x) => FAMILIES.some((f) => f.id === x)) as FamilyId[]) : [];
}
