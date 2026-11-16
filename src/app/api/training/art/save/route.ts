import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { cleanName } from "@/lib/drawing";
import { imagePath } from "@/lib/art-ai";

const MAX_BYTES = 1.5 * 1024 * 1024;
const MAX_DRAWINGS = 150;

const kind = (b: Buffer): "png" | "webp" | null => {
  if (b.length > 12 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b.length > 12 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return "webp";
  return null;
};
const dim = (v: unknown) => Math.max(8, Math.min(2048, Math.round(Number(v)) || 512));

// "Right" for a painted picture: the cut-out (already transparent) is stored, and a drawing row points at it.
// The video worker draws it like any other drawing, by its name.
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const form = await req.formData().catch(() => null);
  const name = cleanName(form?.get("name"));
  const prompt = String(form?.get("prompt") ?? "").trim().slice(0, 300);
  const file = form?.get("image");
  if (!name || !(file instanceof File)) return NextResponse.json({ error: "Give it a name using letters and numbers." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "That picture is too big." }, { status: 400 });
  const bytes = Buffer.from(await file.arrayBuffer());
  const ext = kind(bytes);
  if (!ext) return NextResponse.json({ error: "The picture must be a PNG or WebP." }, { status: 400 });

  const db = createAdminClient();
  const uid = auth.profile.id;
  const { data: rows } = await db.from("drawings").select("id,name,shapes").eq("user_id", uid);
  const mine = (rows ?? []) as { id: string; name: string; shapes: unknown }[];
  const old = mine.find((r) => r.name === name);
  if (!old && mine.length >= MAX_DRAWINGS) return NextResponse.json({ error: `You have ${MAX_DRAWINGS} saved drawings. Delete some first.` }, { status: 400 });

  const path = `${uid}/art/${randomUUID()}.${ext}`;
  const up = await db.storage.from("characters").upload(path, bytes, { contentType: ext === "png" ? "image/png" : "image/webp" });
  if (up.error) return NextResponse.json({ error: "Could not save the picture. Try again." }, { status: 500 });

  const shapes = [{ type: "image", path, w: dim(form?.get("w")), h: dim(form?.get("h")) }];
  const { error } = await db.from("drawings").upsert({ user_id: uid, name, prompt: prompt || null, shapes }, { onConflict: "user_id,name" });
  if (error) {
    await db.storage.from("characters").remove([path]).catch(() => undefined);
    return NextResponse.json({ error: "Could not save. Try again." }, { status: 500 });
  }
  // A picture that was replaced by the same name is no longer needed.
  const oldPath = imagePath(old?.shapes, uid);
  if (oldPath) await db.storage.from("characters").remove([oldPath]).catch(() => undefined);
  return NextResponse.json({ ok: true, name });
}
