import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { headers } from "next/headers";
import { originFromHeaders } from "@/lib/site";
import { getActiveChannel, requireUser } from "@/lib/auth";
import { googleAppFor } from "@/lib/youtube";

// Starts the Google sign-in that lets this site upload to the user's YouTube channel.
export async function GET() {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;

  const h = headers();
  const site = originFromHeaders((n) => h.get(n));
  const app = await googleAppFor(auth.profile.id, (await getActiveChannel(auth.profile))?.id);
  if (!app) return NextResponse.redirect(`${site}/studio/keys?youtube=noapp`);
  const state = randomBytes(16).toString("hex");

  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", app.clientId);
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
