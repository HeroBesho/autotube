import { NextResponse } from "next/server";
import { z } from "zod";
import { requireChannel } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

const schema = z.object({ path: z.string().max(200), name: z.string().trim().min(1).max(40) });

// Registers a track after the browser finished uploading it.
export async function POST(req: Request) {
  const auth = await requireChannel();
  if ("error" in auth) return auth.error;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !parsed.data.path.startsWith(`${auth.profile.id}/`)) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const db = createAdminClient();
  const dir = auth.profile.id;
  const file = parsed.data.path.slice(dir.length + 1);
  const { data: found } = await db.storage.from("music").list(dir, { search: file, limit: 1 });
  if (!found?.length) return NextResponse.json({ error: "The file did not arrive. Try again." }, { status: 400 });
  const name = parsed.data.name.replace(/[<>]/g, "");
  const { error } = await db.from("music_tracks").insert({ user_id: auth.profile.id, channel_id: auth.channel.id, name, path: parsed.data.path });
  if (error) return NextResponse.json({ error: "Could not save the track." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
