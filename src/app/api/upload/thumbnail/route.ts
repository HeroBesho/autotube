import { NextResponse } from "next/server";
import { requireChannel } from "@/lib/auth";
import { youtubeTokenFor } from "@/lib/youtube";

export const maxDuration = 30;

// Sets a custom thumbnail on a video the person just uploaded. YouTube only allows this on verified channels.
export async function POST(req: Request) {
  const auth = await requireChannel();
  if ("error" in auth) return auth.error;
  const form = await req.formData().catch(() => null);
  const videoId = String(form?.get("videoId") ?? "");
  const file = form?.get("image");
  if (!/^[\w-]{6,20}$/.test(videoId) || !(file instanceof File)) return NextResponse.json({ error: "Missing video or image." }, { status: 400 });
  if (file.size > 2 * 1024 * 1024) return NextResponse.json({ error: "The thumbnail is over 2 MB." }, { status: 400 });

  const t = await youtubeTokenFor(auth.profile.id, auth.channel.id);
  if ("error" in t) return NextResponse.json({ error: t.error }, { status: 400 });

  const res = await fetch(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(videoId)}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${t.token}`, "Content-Type": "image/jpeg" },
    body: Buffer.from(await file.arrayBuffer()),
  });
  if (!res.ok) {
    return NextResponse.json(
      { error: "YouTube did not accept the thumbnail. Custom thumbnails need a verified channel (youtube.com/verify). Your video is uploaded." },
      { status: 400 }
    );
  }
  return NextResponse.json({ ok: true });
}
