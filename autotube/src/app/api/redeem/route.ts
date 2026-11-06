import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

const MESSAGES: Record<string, string> = {
  INVALID_CODE: "That code does not exist. Check the spelling.",
  EXPIRED_CODE: "That code has expired.",
  CODE_USED_UP: "That code has already been used the maximum number of times.",
  ALREADY_REDEEMED: "You already redeemed this code.",
};

export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;

  const parsed = z.object({ code: z.string().trim().min(3).max(64) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a code." }, { status: 400 });

  const { data, error } = await createAdminClient().rpc("redeem_code", {
    p_user: auth.profile.id,
    p_code: parsed.data.code,
  });

  if (error) {
    const key = Object.keys(MESSAGES).find((k) => error.message.includes(k));
    return NextResponse.json({ error: key ? MESSAGES[key] : "Could not redeem the code." }, { status: 400 });
  }
  return NextResponse.json({ ok: true, ...(data as object) });
}
