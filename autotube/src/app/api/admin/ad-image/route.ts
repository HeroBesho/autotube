import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

const TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };

// Admin only: uploads an ad picture and returns its public address.
export async function POST(req: Request) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose an image." }, { status: 400 });

  const ext = TYPES[file.type];
  if (!ext) return NextResponse.json({ error: "Use a PNG, JPG, WebP or GIF picture." }, { status: 400 });
  if (file.size > 2 * 1024 * 1024) return NextResponse.json({ error: "The picture must be under 2 MB." }, { status: 400 });

  const db = createAdminClient();
  const path = `${randomUUID()}.${ext}`;
  const { error } = await db.storage.from("ads").upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type });
  if (error) return NextResponse.json({ error: "Upload failed. Did you run the ads update in Supabase?" }, { status: 500 });

  return NextResponse.json({ ok: true, url: db.storage.from("ads").getPublicUrl(path).data.publicUrl });
}
