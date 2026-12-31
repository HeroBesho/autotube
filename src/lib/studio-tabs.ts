// The Studio tabs, in one place for the top bar (computers) and the bottom bar (phones).
export type StudioTab = { href: string; label: string };

export const ALL_TABS: StudioTab[] = [
  { href: "/studio", label: "Studio" },
  { href: "/studio/channels", label: "Channels" },
  { href: "/studio/story", label: "Story" },
  { href: "/studio/character", label: "Character" },
  { href: "/studio/training", label: "Training" },
  { href: "/studio/library", label: "Library" },
  { href: "/studio/sounds", label: "Sounds" },
  { href: "/studio/upload", label: "Upload" },
  { href: "/studio/keys", label: "API keys" },
  { href: "/studio/plan", label: "Plan" },
  { href: "/studio/settings", label: "Settings" },
];

export const tabId = (t: StudioTab) => t.href.split("/")[2] ?? "";

export function visibleTabs(isAdmin: boolean, siteHidden: string[]): StudioTab[] {
  return [...ALL_TABS, ...(isAdmin ? [{ href: "/studio/admin", label: "Admin" }] : [])].filter((t) => !siteHidden.includes(tabId(t)));
}
