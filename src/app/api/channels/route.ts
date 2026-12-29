import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser, getMyChannels, CHANNEL_COOKIE } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { channelLimit } from "@/lib/platform";
import { FAMILY_IDS } from "@/lib/families";

const createSchema = z.object({
  name: z.string().trim().min(1).max(40),
  families: z.array(z.enum(FAMILY_IDS)).max(5).optional(),
  language: z.string().trim().max(20).optional(),
});

// Makes a new channel, if the person's plan still has room.
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const parsed = createSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Give the channel a name." }, { status: 400 });
  const db = createAdminClient();
  const max = await channelLimit(auth.profile.plan_id, auth.profile.isAdmin);
  const mine = await getMyChannels(auth.profile.id);
  if (mine.length >= max) return NextResponse.json({ error: `Your plan allows ${max} channel${max === 1 ? "" : "s"}.` }, { status: 403 });
  // the niche is the one already set on the account (chosen at sign-up), so it is not asked again
  const accountNiche = (auth.profile.preferences ?? {})["niche"];
  const { data, error } = await db
    .from("channels")
    .insert({ owner_id: auth.profile.id, name: parsed.data.name, niche: typeof accountNiche === "string" && accountNiche ? accountNiche : null, language: parsed.data.language || null, preferences: { families: Array.from(new Set(parsed.data.families ?? [])) } })
    .select("id")
    .single();
  if (error || !data) return NextResponse.json({ error: "Could not create the channel." }, { status: 500 });
  const res = NextResponse.json({ ok: true, id: data.id });
  res.cookies.set(CHANNEL_COOKIE, data.id as string, { path: "/", httpOnly: true, sameSite: "lax", secure: true, maxAge: 60 * 60 * 24 * 365 });
  return res;
}
