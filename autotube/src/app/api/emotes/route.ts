import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

const MAX_EMOTES = 60;
const MAX_BYTES = 2 * 1024 * 1024;

// Saves one emote (a PNG with the white already removed in the browser) to the person's character.
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const form = await req.formData().catch(() => null);
  const name = String(form?.get("name") ?? "").trim().toLowerCase().replace(/[^a-z0-9 _-]/g, "").slice(0, 30);
  const description = String(form?.get("description") ?? "").replace(/[<>]/g, "").trim().slice(0, 160);
  const file = form?.get("image");
  if (!name || !(file instanceof File)) return NextResponse.json({ error: "Give the emote a name and an image." }, { status: 400 });
  if (file.type !== "image/png" || file.size > MAX_BYTES) return NextResponse.json({ error: "The emote must be a PNG under 2 MB." }, { status: 400 });

  const db = createAdminClient();
  const { count } = await db.from("emotes").select("id", { count: "exact", head: true }).eq("user_id", auth.profile.id);
  if ((count ?? 0) >= MAX_EMOTES) return NextResponse.json({ error: `You can keep up to ${MAX_EMOTES} emotes.` }, { status: 400 });

  const path = `${auth.profile.id}/${randomUUID()}.png`;
  const up = await db.storage.from("characters").upload(path, Buffer.from(await file.arrayBuffer()), { contentType: "image/png" });
  if (up.error) return NextResponse.json({ error: "Could not save the image. Try again." }, { status: 500 });
  let { data, error } = await db.from("emotes").insert({ user_id: auth.profile.id, name, path, description: description || null }).select("id").single();
  // Before update-8 is run there is no notes column: save without it.
  if (error) ({ data, error } = await db.from("emotes").insert({ user_id: auth.profile.id, name, path }).select("id").single());
  if (error) return NextResponse.json({ error: "Could not save the emote." }, { status: 500 });
  return NextResponse.json({ id: data?.id });
}
