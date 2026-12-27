import { NextResponse, type NextRequest } from "next/server";
import { requireChannel } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { encrypt } from "@/lib/crypto";
import { originFromHeaders } from "@/lib/site";
import { googleAppFor } from "@/lib/youtube";

// Google sends the user back here. We store the refresh token (encrypted) and the channel name.
export async function GET(request: NextRequest) {
  const site = originFromHeaders((n) => request.headers.get(n));
  const back = (flag: string) => NextResponse.redirect(`${site}/studio/keys?youtube=${flag}`);

  const auth = await requireChannel();
  if ("error" in auth) return NextResponse.redirect(`${site}/`);

  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const state = params.get("state");
  const expected = request.cookies.get("yt_state")?.value;

  if (params.get("error") || !code || !state || state !== expected) return back("denied");

  const app = await googleAppFor(auth.profile.id, auth.channel.id);
  if (!app) return back("noapp");

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: app.clientId,
      client_secret: app.clientSecret,
      redirect_uri: `${site}/api/youtube/callback`,
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) return back("failed");
  const tokens = (await tokenRes.json()) as { access_token: string; refresh_token?: string };
  if (!tokens.refresh_token) return back("norefresh");

  // Look up the channel name so the user can see which channel is connected.
  const chRes = await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });
  if (!chRes.ok) {
    // 403 means the API is switched off for the Google project, or a permission box was left unticked.
    if (chRes.status === 403) {
      const body = await chRes.text().catch(() => "");
      return back(/accessNotConfigured|has not been used|is disabled/i.test(body) ? "apidisabled" : "noscope");
    }
    return back("failed");
  }
  const ch = (await chRes.json()) as { items?: { snippet: { title: string } }[] };
  const title = ch.items?.[0]?.snippet.title;
  if (!title) return back("nochannel");

  await createAdminClient()
    .from("api_keys")
    .upsert(
      { user_id: auth.profile.id, provider: "youtube", channel_id: auth.channel.id, ciphertext: encrypt(tokens.refresh_token), last4: null, label: title },
      { onConflict: "user_id,provider,channel_id" }
    );

  const res = back("connected");
  res.cookies.delete("yt_state");
  return res;
}
