import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeCategory } from "@/lib/categories";
import { CATEGORIES } from "@/lib/credits";
import { LANGUAGES, PRIVACY, TONES } from "@/lib/languages";

const schema = z.object({
  language: z.enum(LANGUAGES.map((l) => l.code) as [string, ...string[]]),
  tone: z.enum(TONES.map((t) => t.id) as [string, ...string[]]),
  privacy: z.enum(PRIVACY),
  footer: z.string().trim().max(500),
  duration: z.union([z.literal(15), z.literal(30), z.literal(60)]),
  category: z.union([z.preprocess(normalizeCategory, z.enum(CATEGORIES)), z.literal("")]),
  series: z.boolean(),
  captions: z.boolean(),
  autoThumbnail: z.boolean(),
});

// Saves the person's video and publishing settings next to their other preferences.
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the settings and try again." }, { status: 400 });
  const s = parsed.data;

  const prefs = {
    ...auth.profile.preferences,
    language: s.language,
    tone: s.tone,
    privacy: s.privacy,
    footer: s.footer.replace(/[<>]/g, ""),
    duration: s.duration,
    category: s.category || null,
    series: s.series,
    captions: s.captions,
    autoThumbnail: s.autoThumbnail,
  };
  const { error } = await createAdminClient().from("profiles").update({ preferences: prefs }).eq("id", auth.profile.id);
  if (error) return NextResponse.json({ error: "Could not save the settings." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
