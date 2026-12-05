import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser, getMyChannels, CHANNEL_COOKIE } from "@/lib/auth";

// Remembers which channel the person is working in (checked against their own channels).
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const parsed = z.object({ id: z.string().uuid() }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const mine = await getMyChannels(auth.profile.id);
  if (!mine.some((c) => c.id === parsed.data.id)) return NextResponse.json({ error: "Channel not found." }, { status: 404 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(CHANNEL_COOKIE, parsed.data.id, { path: "/", httpOnly: true, sameSite: "lax", secure: true, maxAge: 60 * 60 * 24 * 365 });
  return res;
}
