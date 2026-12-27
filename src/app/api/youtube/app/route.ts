import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { channelIdFor } from "@/lib/key-store";
import { createAdminClient } from "@/lib/supabase/admin";
import { encrypt } from "@/lib/crypto";
import { originFromHeaders } from "@/lib/site";

const schema = z.object({
  clientId: z.string().trim().regex(/^[\w.-]+\.apps\.googleusercontent\.com$/, "bad id").max(200),
  clientSecret: z.string().trim().min(10).max(200),
  scope: z.enum(["channel", "shared"]).optional(),
});

// Channels connected through a different Google app must connect again: removes their YouTube connection.
// For the shared app, only channels that have no Google app of their own are affected.
async function disconnectAffected(userId: string, channelId: string | null) {
  const db = createAdminClient();
  if (channelId) {
    await db.from("api_keys").delete().eq("user_id", userId).eq("provider", "youtube").eq("channel_id", channelId);
    return;
  }
  const { data: own } = await db.from("api_keys").select("channel_id").eq("user_id", userId).eq("provider", "ytapp").not("channel_id", "is", null);
  const keep = new Set((own ?? []).map((r) => r.channel_id as string));
  const { data: yt } = await db.from("api_keys").select("id,channel_id").eq("user_id", userId).eq("provider", "youtube");
  const ids = (yt ?? []).filter((r) => !r.channel_id || !keep.has(r.channel_id as string)).map((r) => r.id as string);
  if (ids.length) await db.from("api_keys").delete().in("id", ids);
}

// Saves the person's own Google app. Checked with Google first, then stored encrypted.
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "The Client ID should end in .apps.googleusercontent.com and the secret should be pasted in full." },
      { status: 400 }
    );
  }
  const { clientId, clientSecret } = parsed.data;

  // A made-up code makes Google answer "invalid_grant" when the ID and secret match, and "invalid_client" when they do not.
  const site = originFromHeaders((n) => req.headers.get(n));
  const check = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: "check",
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: `${site}/api/youtube/callback`,
      grant_type: "authorization_code",
    }),
  }).catch(() => null);
  if (!check) return NextResponse.json({ error: "Could not reach Google to check this. Try again." }, { status: 502 });
  const body = (await check.json().catch(() => ({}))) as { error?: string };
  if (body.error === "invalid_client") {
    return NextResponse.json({ error: "Google did not accept this ID and secret. Check that you copied both in full." }, { status: 400 });
  }

  const db = createAdminClient();
  const target = await channelIdFor(auth.profile, parsed.data.scope);
  if ("error" in target) return NextResponse.json({ error: target.error }, { status: 400 });
  const { error } = await db
    .from("api_keys")
    .upsert(
      { user_id: auth.profile.id, provider: "ytapp", channel_id: target.channelId, incomplete: false, ciphertext: encrypt(JSON.stringify({ clientId, clientSecret })), last4: null, label: clientId.slice(0, 14) },
      { onConflict: "user_id,provider,channel_id" }
    );
  if (error) return NextResponse.json({ error: "Could not save. Try again." }, { status: 500 });

  // A channel connected through a different Google app must be connected again.
  await disconnectAffected(auth.profile.id, target.channelId);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const target = await channelIdFor(auth.profile, new URL(req.url).searchParams.get("scope") === "channel" ? "channel" : "shared");
  if ("error" in target) return NextResponse.json({ error: target.error }, { status: 400 });
  let del = createAdminClient().from("api_keys").delete().eq("user_id", auth.profile.id).eq("provider", "ytapp");
  del = target.channelId ? del.eq("channel_id", target.channelId) : del.is("channel_id", null);
  await del;
  await disconnectAffected(auth.profile.id, target.channelId);
  return NextResponse.json({ ok: true });
}
