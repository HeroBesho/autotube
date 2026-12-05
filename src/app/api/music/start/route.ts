import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { requireChannel } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// Gives the browser a one-time address to send a music file straight to storage (files can be bigger than a page request allows).
export async function POST(req: Request) {
  const auth = await requireChannel();
  if ("error" in auth) return auth.error;
  const body = (await req.json().catch(() => ({}))) as { ext?: string };
  const ext = /^(mp3|m4a|wav|ogg|aac)$/.test(body.ext ?? "") ? body.ext : null;
  if (!ext) return NextResponse.json({ error: "Use an MP3, M4A, WAV, OGG or AAC file." }, { status: 400 });

  const db = createAdminClient();
  const { count } = await db.from("music_tracks").select("id", { count: "exact", head: true }).eq("user_id", auth.profile.id).eq("channel_id", auth.channel.id);
  if ((count ?? 0) >= 20) return NextResponse.json({ error: "You can keep up to 20 tracks." }, { status: 400 });

  const path = `${auth.profile.id}/${randomUUID()}.${ext}`;
  const { data, error } = await db.storage.from("music").createSignedUploadUrl(path);
  if (error || !data) return NextResponse.json({ error: "Could not start the upload." }, { status: 500 });
  return NextResponse.json({ path, token: data.token });
}
