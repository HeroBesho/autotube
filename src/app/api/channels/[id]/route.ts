import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser, getMyChannels, CHANNEL_COOKIE } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

const patchSchema = z.object({
  name: z.string().trim().min(1).max(40).optional(),
  niche: z.string().trim().max(60).optional(),
  language: z.string().trim().max(20).optional(),
  description: z.string().trim().max(300).optional(),
  audience: z.string().trim().max(150).optional(),
});

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const mine = await getMyChannels(auth.profile.id);
  if (!mine.some((c) => c.id === params.id)) return NextResponse.json({ error: "Channel not found." }, { status: 404 });
  const patch: Record<string, unknown> = {};
  if (parsed.data.name !== undefined) patch.name = parsed.data.name;
  if (parsed.data.niche !== undefined) patch.niche = parsed.data.niche || null;
  if (parsed.data.description !== undefined) patch.description = parsed.data.description || null;
  if (parsed.data.audience !== undefined) patch.audience = parsed.data.audience || null;
  if (parsed.data.language !== undefined) patch.language = parsed.data.language || null;
  await createAdminClient().from("channels").update(patch).eq("id", params.id).eq("owner_id", auth.profile.id);
  return NextResponse.json({ ok: true });
}

// Deleting a channel removes its videos, character, music and backgrounds (database cascade). The first channel cannot be deleted.
export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const mine = await getMyChannels(auth.profile.id);
  if (!mine.some((c) => c.id === params.id)) return NextResponse.json({ error: "Channel not found." }, { status: 404 });
  if (mine.length <= 1) return NextResponse.json({ error: "You need at least one channel." }, { status: 400 });
  const db = createAdminClient();
  await db.from("api_keys").delete().eq("user_id", auth.profile.id).eq("channel_id", params.id);
  const { error } = await db.from("channels").delete().eq("id", params.id).eq("owner_id", auth.profile.id);
  if (error) return NextResponse.json({ error: "Could not delete it. Remove its videos first." }, { status: 409 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(CHANNEL_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
