import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { askJsonDetailed, canSee, writersFor } from "@/lib/script-llm";
import { createAdminClient } from "@/lib/supabase/admin";
import { DRAW_SYSTEM, cleanName, cleanShapes } from "@/lib/drawing";
import { masterFor } from "../../../../../worker/masters";

export const maxDuration = 60;
const schema = z.object({ prompt: z.string().trim().min(2).max(300), fix: z.string().trim().max(300).optional(), previous: z.array(z.record(z.unknown())).max(140).optional(), improve: z.boolean().optional(), image: z.string().max(1_200_000).regex(/^data:image\/(jpeg|png);base64,/).optional() });

// Asks the person's own script writer to draw something so they can see it before saving it.
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Describe what to draw." }, { status: 400 });
  const { prompt, fix, previous, improve, image } = parsed.data;
  // very common simple things (sun, moon, star, heart, cloud, fire, tree, rainbow) have a hand-finished version: instant and always good
  const ready = !fix && !improve ? masterFor(prompt) : null;
  if (ready) return NextResponse.json({ name: ready.name, shapes: cleanShapes(ready.shapes), ready: true });
  let writers = await writersFor(auth.profile.id);
  if (writers.length === 0) return NextResponse.json({ error: "Add a script writer key on the API keys tab first." }, { status: 400 });

  // the person's own approved drawings that look like the request are shown to the AI as examples of the style they like
  let system = DRAW_SYSTEM;
  try {
    const { data: mine } = await createAdminClient().from("drawings").select("name,prompt,shapes").eq("user_id", auth.profile.id).limit(60);
    const want = new Set(prompt.toLowerCase().split(/[^a-z]+/).filter((x) => x.length > 2));
    const best = (mine ?? [])
      .map((d) => ({ d, score: `${d.name} ${d.prompt ?? ""}`.toLowerCase().split(/[^a-z]+/).filter((x) => want.has(x)).length }))
      .filter((x) => x.score > 0 && JSON.stringify(x.d.shapes).length < 5000)
      .sort((a, b) => b.score - a.score)[0];
    if (best) system += ` Example 3, a drawing this person approved (${best.d.name}); match its style and quality: ${JSON.stringify({ name: best.d.name, shapes: best.d.shapes })}`;
  } catch { /* examples are optional */ }

  let user: string;
  if (improve && image && previous?.length) {
    writers = writers.filter(canSee);
    if (writers.length === 0) return NextResponse.json({ error: "Your AI writer cannot look at pictures. Use a Gemini key as the main script writer to let it check and improve its own drawings." }, { status: 400 });
    user = `The subject is: ${prompt}.\nThe attached picture shows what your drawing currently looks like. Its shapes are this JSON: ${JSON.stringify(previous)}\nLook at the picture like a strict art director. Does it clearly look like ${prompt}? Are the proportions, the parts, the colours and the pose right? Is anything missing, floating, cut off, overlapping wrongly or ugly? In "critique" write the 3 biggest problems in one short sentence each. Then output the COMPLETE improved drawing (all the shapes, not only the changes) with those problems fixed, keeping what already works. Reply as JSON: {"name": same name, "critique": "...", "plan": "...", "shapes": [...]}.`;
  } else {
    user = fix && previous?.length ? `Draw: ${prompt}\nHere is the drawing you made before: ${JSON.stringify(previous)}\nChange it like this: ${fix}` : `Draw: ${prompt}`;
  }
  const { data: out, error: why } = await askJsonDetailed<{ name?: string; shapes?: unknown }>(writers, system, user, 50000, improve ? image : undefined);
  const o = (out ?? {}) as Record<string, unknown>;
  const shapes = cleanShapes(o.shapes ?? o.drawing ?? o.elements ?? o.items ?? o.objects ?? out);
  if (shapes.length < 3) return NextResponse.json({ error: why ? `The AI could not draw that. ${why}` : `The AI did not return a usable drawing (it sent: ${JSON.stringify(out ?? null).slice(0, 140)}). Try again or describe it differently.` }, { status: 502 });
  return NextResponse.json({ name: cleanName(o.name) || cleanName(prompt) || "drawing", shapes, critique: typeof o.critique === "string" ? o.critique.slice(0, 400) : undefined });
}
