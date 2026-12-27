import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { channelIdFor } from "@/lib/key-store";
import { createAdminClient } from "@/lib/supabase/admin";
import { encrypt } from "@/lib/crypto";

const schema = z.object({
  token: z.string().trim().regex(/^\S{20,400}$/, "bad token"),
  username: z.string().trim().regex(/^[A-Za-z0-9_-]{2,60}$/, "bad username").optional().or(z.literal("")),
  scope: z.enum(["channel", "shared"]).optional(),
});

// Saves the person's own Kaggle API token (free GPU for real picture-to-video). Checked with Kaggle first, then stored encrypted.
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Paste your Kaggle API token in full (it starts with KGAT_). The username, if you add it, is the name in your Kaggle profile address." }, { status: 400 });
  }
  const { token } = parsed.data;
  const username = parsed.data.username || undefined;

  const check = await fetch("https://www.kaggle.com/api/v1/kernels/list?mine=true&pageSize=1", {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15000),
  }).catch(() => null);
  if (!check) return NextResponse.json({ error: "Could not reach Kaggle to check this. Try again." }, { status: 502 });
  if (check.status === 401 || check.status === 403) {
    return NextResponse.json({ error: "Kaggle did not accept this token. Create a new API token in your Kaggle settings and paste it in full." }, { status: 400 });
  }

  const target = await channelIdFor(auth.profile, parsed.data.scope);
  if ("error" in target) return NextResponse.json({ error: target.error }, { status: 400 });
  const { error } = await createAdminClient()
    .from("api_keys")
    .upsert(
      { user_id: auth.profile.id, provider: "kaggle", channel_id: target.channelId, incomplete: false, ciphertext: encrypt(JSON.stringify({ token, username })), last4: token.slice(-4), label: username ?? "API token" },
      { onConflict: "user_id,provider,channel_id" }
    );
  if (error) return NextResponse.json({ error: "Could not save. Try again." }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const target = await channelIdFor(auth.profile, new URL(req.url).searchParams.get("scope") === "channel" ? "channel" : "shared");
  if ("error" in target) return NextResponse.json({ error: target.error }, { status: 400 });
  let del = createAdminClient().from("api_keys").delete().eq("user_id", auth.profile.id).eq("provider", "kaggle");
  del = target.channelId ? del.eq("channel_id", target.channelId) : del.is("channel_id", null);
  await del;
  return NextResponse.json({ ok: true });
}
