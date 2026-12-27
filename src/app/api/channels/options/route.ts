import { NextResponse } from "next/server";
import { z } from "zod";
import { requireChannel } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { OPTION_GROUPS } from "@/lib/categories";

const schema = z.object({
  key: z.enum(["facts", "storyGenres", "slime", "eating", "entertainment"]),
  values: z.array(z.string().max(80)).max(40),
});

// Saves which fact types, story genres and ASMR types ONE channel uses. Other channels are never touched.
export async function POST(req: Request) {
  const auth = await requireChannel();
  if ("error" in auth) return auth.error;
  const { profile, channel } = auth;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the choices and try again." }, { status: 400 });
  const group = OPTION_GROUPS.find((g) => g.key === parsed.data.key)!;
  const values = group.items.filter((i) => parsed.data.values.includes(i)); // only real items, in their normal order

  const prefs = (channel.preferences ?? {}) as Record<string, unknown>;
  const catOptions = { ...((prefs.catOptions as Record<string, string[]> | undefined) ?? {}), [group.key]: values };
  const { error } = await createAdminClient()
    .from("channels")
    .update({ preferences: { ...prefs, catOptions } })
    .eq("id", channel.id)
    .eq("owner_id", profile.id);
  if (error) return NextResponse.json({ error: "Could not save your choices." }, { status: 500 });
  return NextResponse.json({ ok: true, values });
}
