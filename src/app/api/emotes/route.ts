import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { requireChannel } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

const MAX_EMOTES = 60;
const MAX_BYTES = 2 * 1024 * 1024;
const MODEL_BYTES = 5 * 1024 * 1024; // the full-body model is bigger than an emote

// Saves one emote (a PNG with the white already removed in the browser) to the person's character.
export async function POST(req: Request) {
  const auth = await requireChannel();
  if ("error" in auth) return auth.error;
  const form = await req.formData().catch(() => null);
  const name = String(form?.get("name") ?? "").trim().toLowerCase().replace(/[^a-z0-9 _-]/g, "").slice(0, 30);
  const description = String(form?.get("description") ?? "").replace(/[<>]/g, "").trim().slice(0, 160);
  const file = form?.get("image");
  if (!name || !(file instanceof File)) return NextResponse.json({ error: "Give the emote a name and an image." }, { status: 400 });
  const isModel = name === "__model";
  const isPart = /^__part_(head|body|arm_l|arm_r|hand_l|hand_r|legs)$/.test(name);
  const isFace = /^__face_(((neutral|happy|excited|laughing|sad|angry|shocked|scared|confused|thinking|love|proud|sleepy|cool|nervous)(_open)?)|blink)$/.test(name);
  if (name.startsWith("__") && !isModel && !isPart && !isFace) return NextResponse.json({ error: "That name is reserved." }, { status: 400 });
  if (file.type !== "image/png" || file.size > (isModel ? MODEL_BYTES : MAX_BYTES)) return NextResponse.json({ error: `The ${isModel ? "model" : "emote"} must be a PNG under ${isModel ? 5 : 2} MB.` }, { status: 400 });

  const db = createAdminClient();
  if (isModel || isPart || isFace) {
    // only one model and one of each part: the new one replaces the old
    const { data: old } = await db.from("emotes").select("id,path").eq("user_id", auth.profile.id).eq("channel_id", auth.channel.id).eq("name", name);
    for (const o of (old ?? []) as { id: string; path: string }[]) {
      await db.storage.from("characters").remove([o.path]).catch(() => undefined);
      await db.from("emotes").delete().eq("id", o.id);
    }
  }
  const { count } = await db.from("emotes").select("id", { count: "exact", head: true }).eq("user_id", auth.profile.id).eq("channel_id", auth.channel.id).not("name", "like", "\\_\\_%");
  if (!isModel && !isPart && !isFace && (count ?? 0) >= MAX_EMOTES) return NextResponse.json({ error: `You can keep up to ${MAX_EMOTES} emotes.` }, { status: 400 });

  const path = `${auth.profile.id}/${randomUUID()}.png`;
  const up = await db.storage.from("characters").upload(path, Buffer.from(await file.arrayBuffer()), { contentType: "image/png" });
  if (up.error) return NextResponse.json({ error: "Could not save the image. Try again." }, { status: 500 });
  let { data, error } = await db.from("emotes").insert({ user_id: auth.profile.id, channel_id: auth.channel.id, name, path, description: description || null }).select("id").single();
  // Before update-8 is run there is no notes column: save without it.
  if (error) ({ data, error } = await db.from("emotes").insert({ user_id: auth.profile.id, channel_id: auth.channel.id, name, path }).select("id").single());
  if (error) return NextResponse.json({ error: "Could not save the emote." }, { status: 500 });
  return NextResponse.json({ id: data?.id });
}
