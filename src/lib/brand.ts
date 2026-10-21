// Change the product name here. It is used across the whole site.
export const BRAND = {
  name: "AutoTube",
  tagline: "Your channel posts while you're away.",
  description:
    "AutoTube writes the idea, renders the AI video, checks it for safety and uploads it to your YouTube channel on a schedule. Or press one button and get a video right now.",
};

// Shown on the Privacy Policy and Terms pages. Change it to the address you want people to write to.
export const CONTACT_EMAIL = "hero000besho@gmail.com";

// Change this date whenever you edit the Terms or the Privacy Policy.
// Everyone who accepted an older version is asked to accept the new one.
export const TERMS_VERSION = "2026-10-20";

export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
}
