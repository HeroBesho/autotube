import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { askJsonDetailed, writersFor } from "@/lib/script-llm";
import { DRAW_SYSTEM, cleanName, cleanShapes } from "@/lib/drawing";
import { masterFor } from "../../../../../worker/masters";

export const maxDuration = 60;
const schema = z.object({ prompt: z.string().trim().min(2).max(300), fix: z.string().trim().max(300).optional(), previous: z.array(z.record(z.unknown())).max(140).optional() });

// Asks the person's own script writer to draw something so they can see it before saving it.
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Describe what to draw." }, { status: 400 });
  // very common simple things (sun, moon, star, heart, cloud, fire, tree, rainbow) have a hand-finished version: instant and always good
  const ready = !parsed.data.fix ? masterFor(parsed.data.prompt) : null;
  if (ready) return NextResponse.json({ name: ready.name, shapes: cleanShapes(ready.shapes), ready: true });
  const writers = await writersFor(auth.profile.id);
  if (writers.length === 0) return NextResponse.json({ error: "Add a script writer key on the API keys tab first." }, { status: 400 });
  const { prompt, fix, previous } = parsed.data;
  const user = fix && previous?.length ? `Draw: ${prompt}\nHere is the drawing you made before: ${JSON.stringify(previous)}\nChange it like this: ${fix}` : `Draw: ${prompt}`;
  const { data: out, error: why } = await askJsonDetailed<{ name?: string; shapes?: unknown }>(writers, DRAW_SYSTEM, user);
  const o = (out ?? {}) as Record<string, unknown>;
  const shapes = cleanShapes(o.shapes ?? o.drawing ?? o.elements ?? o.items ?? o.objects ?? out);
  if (shapes.length < 3) return NextResponse.json({ error: why ? `The AI could not draw that. ${why}` : `The AI did not return a usable drawing (it sent: ${JSON.stringify(out ?? null).slice(0, 140)}). Try again or describe it differently.` }, { status: 502 });
  return NextResponse.json({ name: cleanName(o.name) || cleanName(prompt) || "drawing", shapes });
}
