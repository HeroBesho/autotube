import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveChannel, requireUser } from "@/lib/auth";
import { ArtError, buildArtPrompt, loadArtConfig, paint, toDataUrl } from "@/lib/art-ai";

export const maxDuration = 60;

const schema = z.object({
  prompt: z.string().trim().min(2).max(300),
  style: z.string().trim().max(20).optional(),
  tweak: z.string().trim().max(300).optional(),
});

// Paints one picture of the subject with the person's own Drawing AI key. The browser cuts out the background afterwards.
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Describe what to paint." }, { status: 400 });

  const cfg = await loadArtConfig(auth.profile.id, (await getActiveChannel(auth.profile))?.id);
  if (!cfg) return NextResponse.json({ error: "Add your Drawing AI on the API keys tab first (it is free).", setup: true }, { status: 400 });

  try {
    const img = await paint(cfg, buildArtPrompt(parsed.data.prompt, parsed.data.style, parsed.data.tweak));
    return NextResponse.json({ image: toDataUrl(img) });
  } catch (e) {
    if (e instanceof ArtError) return NextResponse.json({ error: e.message }, { status: e.status });
    return NextResponse.json({ error: "The Drawing AI could not paint that. Try again." }, { status: 502 });
  }
}
