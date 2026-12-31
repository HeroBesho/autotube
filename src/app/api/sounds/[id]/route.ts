import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { fileNameFor } from "@/lib/sounds";

// A short-lived link to one file: ?download=1 makes the browser save it, otherwise it can be played.
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const db = createAdminClient();
  const { data } = await db.from("sound_library").select("title,format,storage_path").eq("id", params.id).eq("active", true).maybeSingle();
  if (!data) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const download = new URL(req.url).searchParams.get("download") === "1";
  const { data: signed, error } = await db.storage
    .from("sound-library")
    .createSignedUrl(data.storage_path as string, 3600, download ? { download: fileNameFor({ title: data.title as string, format: data.format as string }) } : undefined);
  if (error || !signed) return NextResponse.json({ error: "This file is not available right now." }, { status: 502 });
  return NextResponse.json({ url: signed.signedUrl });
}
