import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { decrypt, encrypt } from "@/lib/crypto";
import { type SlotConfig } from "@/lib/providers";
import { buildConfig } from "@/lib/slot-config";
import { validateKey } from "@/lib/validate-key";

const schema = z.object({
  kind: z.string().max(40),
  key: z.string().trim().max(400).optional(),
  baseUrl: z.string().trim().max(300).optional(),
  model: z.string().trim().max(120).optional(),
});

async function loadPrimary(userId: string): Promise<SlotConfig | null> {
  const db = createAdminClient();
  const { data } = await db.from("api_keys").select("provider,ciphertext").eq("user_id", userId).in("provider", ["script", "openai"]);
  const rows = data ?? [];
  try {
    const slot = rows.find((r) => r.provider === "script");
    if (slot) return JSON.parse(decrypt(slot.ciphertext as string)) as SlotConfig;
    const legacy = rows.find((r) => r.provider === "openai");
    if (legacy) {
      return { kind: "openai", key: decrypt(legacy.ciphertext as string), baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini" };
    }
  } catch {
    /* unreadable */
  }
  return null;
}

async function store(userId: string, cfg: SlotConfig) {
  return createAdminClient()
    .from("api_keys")
    .upsert(
      {
        user_id: userId,
        provider: "script",
        ciphertext: encrypt(JSON.stringify(cfg)),
        last4: cfg.key ? cfg.key.slice(-4) : null,
        label: cfg.backup ? `${cfg.kind}+${cfg.backup.kind}` : cfg.kind,
      },
      { onConflict: "user_id,provider" }
    );
}

// Saves a second script writer that is used automatically when the main one fails or is overloaded.
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the details and try again." }, { status: 400 });

  const primary = await loadPrimary(auth.profile.id);
  if (!primary) return NextResponse.json({ error: "Save your main script writer first." }, { status: 400 });

  const built = buildConfig("script", parsed.data);
  if ("error" in built) return NextResponse.json({ error: built.error }, { status: 400 });
  const problem = await validateKey(built.cfg);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  const { error } = await store(auth.profile.id, { ...primary, backup: built.cfg });
  if (error) return NextResponse.json({ error: "Could not save. Try again." }, { status: 500 });

  // An older OpenAI-only key was folded into the main writer above.
  await createAdminClient().from("api_keys").delete().eq("user_id", auth.profile.id).eq("provider", "openai");
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const primary = await loadPrimary(auth.profile.id);
  if (primary?.backup) {
    delete primary.backup;
    await store(auth.profile.id, primary);
  }
  return NextResponse.json({ ok: true });
}
