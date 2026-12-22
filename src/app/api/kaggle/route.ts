import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { encrypt } from "@/lib/crypto";

const schema = z.object({ token: z.string().trim().regex(/^\S{20,400}$/, "bad token") });

// Saves the person's own Kaggle API token (free GPU for real picture-to-video). Checked with Kaggle first, then stored encrypted.
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Paste your Kaggle API token in full. It starts with KGAT_." }, { status: 400 });
  }
  const { token } = parsed.data;

  const check = await fetch("https://www.kaggle.com/api/v1/kernels/list?mine=true&pageSize=1", {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15000),
  }).catch(() => null);
  if (!check) return NextResponse.json({ error: "Could not reach Kaggle to check this. Try again." }, { status: 502 });
  if (check.status === 401 || check.status === 403) {
    return NextResponse.json({ error: "Kaggle did not accept this token. Create a new API token in your Kaggle settings and paste it in full." }, { status: 400 });
  }

  const { error } = await createAdminClient()
    .from("api_keys")
    .upsert(
      { user_id: auth.profile.id, provider: "kaggle", channel_id: null, ciphertext: encrypt(JSON.stringify({ token })), last4: token.slice(-4), label: "API token" },
      { onConflict: "user_id,provider,channel_id" }
    );
  if (error) return NextResponse.json({ error: "Could not save. Try again." }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  await createAdminClient().from("api_keys").delete().eq("user_id", auth.profile.id).eq("provider", "kaggle");
  return NextResponse.json({ ok: true });
}
