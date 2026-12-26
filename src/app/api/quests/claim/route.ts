import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

const body = z.object({ id: z.string().uuid() });

const MESSAGES: Record<string, [string, number]> = {
  NOT_DONE: ["You have not finished this quest yet.", 409],
  ALREADY_CLAIMED: ["You already claimed this reward.", 409],
  LIMIT_REACHED: ["This quest cannot be claimed any more.", 409],
  NOT_AVAILABLE: ["This quest is not available.", 404],
};

// The server counts the progress and pays the reward inside one locked database transaction. The browser only asks.
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Unknown quest." }, { status: 400 });

  const { data, error } = await createAdminClient().rpc("claim_quest", { p_user: auth.profile.id, p_quest: parsed.data.id });
  if (error) {
    const code = Object.keys(MESSAGES).find((k) => error.message?.includes(k));
    if (code) return NextResponse.json({ error: MESSAGES[code][0] }, { status: MESSAGES[code][1] });
    return NextResponse.json({ error: "Could not claim the reward. Try again." }, { status: 500 });
  }
  return NextResponse.json({ ok: true, reward: Number(data) || 0 });
}
