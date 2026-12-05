import { NextResponse } from "next/server";
import { z } from "zod";
import { requireChannel } from "@/lib/auth";
import { originFromHeaders } from "@/lib/site";
import { youtubeTokenFor } from "@/lib/youtube";

const MAX_BYTES = 8 * 1024 * 1024 * 1024; // 8 GB is plenty for a normal video.

const schema = z.object({
  title: z.string().trim().min(1).max(100),
  description: z.string().trim().max(5000).default(""),
  privacy: z.enum(["private", "unlisted", "public"]).default("private"),
  tags: z.array(z.string().trim().max(30)).max(10).default([]),
  size: z.number().int().positive().max(MAX_BYTES),
  mimeType: z.string().regex(/^video\/[\w.+-]+$/).default("video/mp4"),
});

const clean = (s: string) => s.replace(/[<>]/g, "");

// Starts a YouTube resumable upload and hands the address to the browser, so the video goes straight
// from the person's computer to YouTube and never passes through this server.
export async function POST(req: Request) {
  const auth = await requireChannel();
  if ("error" in auth) return auth.error;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Add a title and choose a video file." }, { status: 400 });
  const { title, description, privacy, size, mimeType, tags } = parsed.data;

  const t = await youtubeTokenFor(auth.profile.id, auth.channel.id);
  if ("error" in t) return NextResponse.json({ error: t.error }, { status: 400 });

  const origin = originFromHeaders((n) => req.headers.get(n));
  const init = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${t.token}`,
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Type": mimeType,
      "X-Upload-Content-Length": String(size),
      // Allows the browser itself to send the file to the address YouTube returns.
      Origin: origin,
    },
    body: JSON.stringify({
      snippet: { title: clean(title), description: clean(description), tags: tags.map(clean).filter(Boolean), categoryId: "20" },
      status: { privacyStatus: privacy, selfDeclaredMadeForKids: false },
    }),
  });

  if (!init.ok) {
    const body = (await init.text().catch(() => "")).slice(0, 300);
    const quota = body.includes("quotaExceeded") || body.includes("uploadLimitExceeded");
    return NextResponse.json(
      {
        error: quota
          ? "YouTube's daily upload limit was reached. Try again tomorrow."
          : "YouTube refused to start the upload. Reconnect your channel on the API keys tab and try again.",
      },
      { status: 400 }
    );
  }
  const uploadUrl = init.headers.get("location");
  if (!uploadUrl) return NextResponse.json({ error: "YouTube did not return an upload address." }, { status: 502 });
  return NextResponse.json({ uploadUrl });
}
