import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { encrypt } from "@/lib/crypto";
import { isProvider } from "@/lib/providers";
import { validateKey } from "@/lib/validate-key";

const saveSchema = z.object({
  provider: z.string().refine(isProvider, "Unknown provider"),
  key: z.string().trim().min(8).max(400),
});

// Save (or replace) one API key. The key is checked, encrypted, and never sent back to the browser.
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;

  const parsed = saveSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid key." }, { status: 400 });

  const { provider, key } = parsed.data;
  if (provider === "youtube") {
    return NextResponse.json({ error: "Connect YouTube with the Connect channel button." }, { status: 400 });
  }

  const problem = await validateKey(provider as never, key);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  const { error } = await createAdminClient()
    .from("api_keys")
    .upsert(
      { user_id: auth.profile.id, provider, ciphertext: encrypt(key), last4: key.slice(-4), label: null },
      { onConflict: "user_id,provider" }
    );
  if (error) return NextResponse.json({ error: "Could not save the key. Try again." }, { status: 500 });

  return NextResponse.json({ ok: true, last4: key.slice(-4) });
}

export async function DELETE(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;

  const provider = new URL(req.url).searchParams.get("provider") ?? "";
  if (!isProvider(provider)) return NextResponse.json({ error: "Unknown provider." }, { status: 400 });

  await createAdminClient().from("api_keys").delete().eq("user_id", auth.profile.id).eq("provider", provider);
  return NextResponse.json({ ok: true });
}
