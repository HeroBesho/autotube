import { NextResponse } from "next/server";
import { z } from "zod";
import { requireChannel } from "@/lib/auth";
import { askJson, writersFor } from "@/lib/script-llm";
import { fetchTrends } from "@/lib/trends";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 40;

const schema = z.object({ categories: z.array(z.string().trim().max(60)).max(40).default([]), format: z.enum(["short", "long"]).default("short") });

// Finds what is popular right now and turns it into video ideas that fit the ticked categories.
export async function POST(req: Request) {
  const auth = await requireChannel();
  if ("error" in auth) return auth.error;
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Bad request." }, { status: 400 });

  const trends = await fetchTrends();
  if (trends.length === 0) return NextResponse.json({ error: "Could not reach the trend sources right now. Try again in a minute." }, { status: 502 });

  const writers = await writersFor(auth.profile.id, auth.channel.id);
  if (writers.length === 0) return NextResponse.json({ error: "Add a script writer key on the API keys tab first." }, { status: 400 });

  const { data: past } = await createAdminClient().from("videos").select("title").eq("user_id", auth.profile.id).eq("channel_id", auth.channel.id).not("title", "is", null).order("created_at", { ascending: false }).limit(60);
  const made = ((past ?? []) as { title: string | null }[]).map((r) => r.title ?? "").filter(Boolean);
  const cats = parsed.data.categories;
  const out = await askJson<{ ideas?: { topic?: string; angle?: string; category?: string }[] }>(
    writers,
    `You find viral video topics for a YouTube channel. From the trending list, choose up to 8 that would make a great ${parsed.data.format === "long" ? "long documentary-style" : "short"} video. ` +
      `${cats.length ? `Prefer topics that fit these categories: ${cats.join("; ")}.` : "Any family-friendly category is fine."} ` +
      (made.length ? `Videos already made, so do not suggest these again: ${made.join(" | ")}. ` : "") +
      "You may connect a trend to a broader evergreen angle (for example a trending car to the history of that car). Skip politics, wars, tragedies, deaths, celebrity gossip and adult topics. " +
      'Return JSON: {"ideas":[{"topic": string (a clear video idea, max 120 chars), "angle": string (one sentence hook), "category": string}]}.',
    `Trending now: ${trends.join(" | ")}`
  );
  const ideas = (out?.ideas ?? [])
    .filter((i) => i.topic)
    .slice(0, 8)
    .map((i) => ({ topic: String(i.topic).slice(0, 160), angle: String(i.angle ?? "").slice(0, 200), category: String(i.category ?? "").slice(0, 60) }));
  if (ideas.length === 0) return NextResponse.json({ ideas: trends.slice(0, 8).map((t) => ({ topic: t, angle: "", category: "" })) });
  return NextResponse.json({ ideas });
}
