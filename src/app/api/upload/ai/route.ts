import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveChannel, requireUser } from "@/lib/auth";
import { askJson, writersFor } from "@/lib/script-llm";
import { languageFor, TONES } from "@/lib/languages";

export const maxDuration = 30;

const schema = z.object({
  topic: z.string().trim().min(3).max(500),
  title: z.string().trim().max(100).optional(),
});

type Out = { title?: string; description?: string; tags?: string[]; thumbText?: string };
const clean = (s: unknown, n: number) => String(s ?? "").replace(/[<>]/g, "").trim().slice(0, n);

// Writes a title, description, tags and short thumbnail text for a video, using the person's own script writer.
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Say a few words about the video first." }, { status: 400 });

  const writers = await writersFor(auth.profile.id, (await getActiveChannel(auth.profile))?.id);
  if (writers.length === 0) return NextResponse.json({ error: "Add a script writer key on the API keys tab first (a free Gemini key works)." }, { status: 400 });

  const prefs = auth.profile.preferences as Record<string, unknown>;
  const lang = languageFor(prefs.language);
  const tone = TONES.find((t) => t.id === prefs.tone)?.name ?? "Friendly and clear";

  const out = await askJson<Out>(
    writers,
    `You write YouTube metadata. Language: ${lang.name}. Tone: ${tone}. Return JSON with: "title" (max 70 characters, clear and honest, no clickbait lies), "description" (2 to 4 short paragraphs, no links, no made-up claims), "tags" (up to 10 short strings), "thumbText" (2 to 4 words in capitals for the thumbnail).`,
    `What the video is about: ${parsed.data.topic}${parsed.data.title ? `\nCurrent title: ${parsed.data.title}` : ""}`
  );
  if (!out?.title) return NextResponse.json({ error: "The script writer is busy right now. Try again in a minute." }, { status: 502 });

  const footer = typeof prefs.footer === "string" ? prefs.footer.trim() : "";
  const description = clean(out.description, 4800) + (footer ? `\n\n${footer}` : "");
  return NextResponse.json({
    title: clean(out.title, 100),
    description: description.slice(0, 5000),
    tags: (Array.isArray(out.tags) ? out.tags : []).map((t) => clean(t, 30)).filter(Boolean).slice(0, 10),
    thumbText: clean(out.thumbText, 40).toUpperCase(),
  });
}
