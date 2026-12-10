import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { wakeWorker } from "@/lib/wake-worker";

const EMOTES = ["neutral", "happy", "excited", "laughing", "sad", "angry", "shocked", "scared", "confused", "thinking", "love", "proud", "sleepy", "cool", "nervous"];
const ACTIONS = ["none", "enter", "wave", "point", "present", "kick", "throw", "hold", "pet", "jump", "no"];
const MARKS = ["x", "circle", "arrow"];

const schema = z.object({
  title: z.string().trim().min(1).max(100),
  description: z.string().trim().max(4000),
  approve: z.boolean().default(false),
  scenes: z
    .array(
      z.object({
        from: z.number().int().min(0).max(80), // which scene of the saved script this one started as (moved scenes keep their pictures and settings)
        narration: z.string().trim().min(1).max(400),
        emote: z.string(),
        action: z.string(),
        mark: z.string().nullable(),
        subject: z.string().trim().max(160).nullable(),
        prompt: z.string().trim().max(400),
        text: z.string().trim().max(60),
      })
    )
    .min(3)
    .max(60),
});

// Saves the person's edits to a script that is waiting for review, and (when approved) sends it on to be made.
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the script and try again. Every scene needs some narration." }, { status: 400 });

  const db = createAdminClient();
  const { data: v } = await db.from("videos").select("id,status,plan,story").eq("id", params.id).eq("user_id", auth.profile.id).maybeSingle();
  if (!v) return NextResponse.json({ error: "Video not found." }, { status: 404 });
  if (v.status !== "review") return NextResponse.json({ error: "This script is not waiting for review any more." }, { status: 409 });
  const plan = v.plan as { kind?: string; scenes?: Record<string, unknown>[] } | null;
  if (!plan || plan.kind !== "story" || !Array.isArray(plan.scenes)) return NextResponse.json({ error: "There is no script to edit." }, { status: 400 });

  const scenes: Record<string, unknown>[] = [];
  for (const s of parsed.data.scenes) {
    const old = plan.scenes[s.from];
    if (!old) return NextResponse.json({ error: "The script changed. Reload the page." }, { status: 409 });
    const mark = s.mark && MARKS.includes(s.mark) ? s.mark : undefined;
    const action = ACTIONS.includes(s.action) ? s.action : "none";
    scenes.push({
      ...old,
      narration: s.narration,
      emote: EMOTES.includes(s.emote) ? s.emote : old.emote,
      action: mark === "x" && action === "none" ? "no" : action,
      mark,
      subject: s.subject || undefined,
      prompt: s.prompt,
      text: s.text,
    });
  }
  const newPlan = { ...plan, title: parsed.data.title, description: parsed.data.description, scenes };
  const update: Record<string, unknown> = { plan: newPlan, title: parsed.data.title };
  if (parsed.data.approve) {
    update.status = "queued";
    update.story = { ...((v.story as Record<string, unknown>) ?? {}), reviewFirst: false };
  }
  const { error } = await db.from("videos").update(update).eq("id", params.id).eq("user_id", auth.profile.id).eq("status", "review");
  if (error) return NextResponse.json({ error: "Could not save. Try again." }, { status: 500 });
  if (parsed.data.approve) await wakeWorker();
  return NextResponse.json({ ok: true });
}
