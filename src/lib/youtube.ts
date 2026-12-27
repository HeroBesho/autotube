import { createAdminClient } from "@/lib/supabase/admin";
import { decrypt } from "@/lib/crypto";

export type GoogleApp = { clientId: string; clientSecret: string; own: boolean };

// The Google app (client ID and secret) this person connected with. Each person makes their own, so
// YouTube's daily limits count per person. Older connections made with the site's shared app still work.
export async function googleAppFor(userId: string, channelId?: string | null): Promise<GoogleApp | null> {
  const { data: rows } = await createAdminClient().from("api_keys").select("ciphertext,channel_id").eq("user_id", userId).eq("provider", "ytapp");
  // This channel's own Google app wins over the shared one.
  const data = (rows ?? []).find((r) => channelId && r.channel_id === channelId) ?? (rows ?? []).find((r) => !r.channel_id);
  if (data) {
    try {
      const o = JSON.parse(decrypt(data.ciphertext as string)) as { clientId?: string; clientSecret?: string };
      if (o.clientId && o.clientSecret) return { clientId: o.clientId, clientSecret: o.clientSecret, own: true };
    } catch {
      /* unreadable: treated as missing */
    }
  }
  const id = process.env.GOOGLE_CLIENT_ID?.trim();
  const secret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  return id && secret ? { clientId: id, clientSecret: secret, own: false } : null;
}

// Fresh YouTube access token for a user's connected channel, or an error message for the user.
export async function youtubeTokenFor(userId: string, channelId?: string): Promise<{ token: string } | { error: string }> {
  let q = createAdminClient().from("api_keys").select("ciphertext").eq("user_id", userId).eq("provider", "youtube");
  if (channelId) q = q.eq("channel_id", channelId);
  const { data } = await q.limit(1).maybeSingle();
  if (!data) return { error: "Connect your YouTube channel on the API keys tab first." };

  let refresh: string;
  try {
    refresh = decrypt(data.ciphertext as string);
  } catch {
    return { error: "Your saved YouTube connection is unreadable. Reconnect it on the API keys tab." };
  }

  const app = await googleAppFor(userId, channelId);
  if (!app) return { error: "Add your Google app ID and secret on the API keys tab first." };

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: app.clientId,
      client_secret: app.clientSecret,
      refresh_token: refresh,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) return { error: "YouTube access expired. Reconnect your channel on the API keys tab." };
  return { token: ((await res.json()) as { access_token: string }).access_token };
}
