import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { headers } from "next/headers";
import { originFromHeaders } from "@/lib/site";
import { requireUser } from "@/lib/auth";

// Starts the Google sign-in that lets this site upload to the user's YouTube channel.
export async function GET() {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;

  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  if (!clientId || !process.env.GOOGLE_CLIENT_SECRET?.trim()) {
    return new NextResponse(
      `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>YouTube is not set up yet</title>
<body style="font-family:system-ui,sans-serif;background:#0a0e2a;color:#f4f5ff;display:grid;place-items:center;min-height:100vh;margin:0;padding:20px">
<div style="max-width:30rem"><h1 style="font-size:1.5rem">YouTube is not set up on this site yet</h1>
<p style="color:#9aa3d6;line-height:1.5">The site owner needs to add <b>GOOGLE_CLIENT_ID</b> and <b>GOOGLE_CLIENT_SECRET</b> to the site settings, then redeploy.</p>
<p><a href="/studio/keys" style="color:#ffc933">Back to API keys</a></p></div></body>`,
      { status: 500, headers: { "Content-Type": "text/html; charset=utf-8" } }
    );
  }

  const h = headers();
  const site = originFromHeaders((n) => h.get(n));
  const state = randomBytes(16).toString("hex");

  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", `${site}/api/youtube/callback`);
  url.searchParams.set("response_type", "code");
  url.searchParams.set(
    "scope",
    "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly"
  );
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("state", state);

  const res = NextResponse.redirect(url.toString());
  res.cookies.set("yt_state", state, { httpOnly: true, secure: site.startsWith("https"), sameSite: "lax", maxAge: 600, path: "/" });
  return res;
}
