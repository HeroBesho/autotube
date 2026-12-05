import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { requireChannel } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// Saves one background photo (shrunk to a JPEG in the browser first).
export async function POST(req: Request) {
  const auth = await requireChannel();
  if ("error" in auth) return auth.error;
  const form = await req.formData().catch(() => null);
  const name = String(form?.get("name") ?? "").replace(/[<>]/g, "").trim().slice(0, 40) || "Background";
  const file = form?.get("image");
  if (!(file instanceof File) || file.type !== "image/jpeg" || file.size > 3.5 * 1024 * 1024) return NextResponse.json({ error: "The background must be a JPEG under 3.5 MB." }, { status: 400 });

  const db = createAdminClient();
  const { count } = await db.from("backgrounds").select("id", { count: "exact", head: true }).eq("user_id", auth.profile.id).eq("channel_id", auth.channel.id);
  if ((count ?? 0) >= 20) return NextResponse.json({ error: "You can keep up to 20 backgrounds." }, { status: 400 });

  const path = `${auth.profile.id}/bg-${randomUUID()}.jpg`;
  const up = await db.storage.from("characters").upload(path, Buffer.from(await file.arrayBuffer()), { contentType: "image/jpeg" });
  if (up.error) return NextResponse.json({ error: "Could not save the image. Try again." }, { status: 500 });
  const { error } = await db.from("backgrounds").insert({ user_id: auth.profile.id, channel_id: auth.channel.id, name, path });
  if (error) return NextResponse.json({ error: "Run supabase/update-9-backgrounds.sql in Supabase first." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
