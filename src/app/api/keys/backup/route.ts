import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { channelIdFor } from "@/lib/key-store";
import { createAdminClient } from "@/lib/supabase/admin";
import { decrypt, encrypt } from "@/lib/crypto";
import { SLOT_INFO, isBackupSlot, type BackupSlot, type SlotConfig } from "@/lib/providers";
import { buildConfig } from "@/lib/slot-config";
import { validateKey } from "@/lib/validate-key";

const schema = z.object({
  account: z.string().trim().max(60).optional(),
  slot: z.string().default("script"),
  kind: z.string().max(40),
  key: z.string().trim().max(400).optional(),
  baseUrl: z.string().trim().max(300).optional(),
  model: z.string().trim().max(120).optional(),
  voice: z.string().trim().max(80).optional(),
  scope: z.enum(["channel", "shared"]).optional(),
});

async function loadPrimary(userId: string, which: BackupSlot, channelId: string | null): Promise<SlotConfig | null> {
  const db = createAdminClient();
  let q = db.from("api_keys").select("provider,ciphertext").eq("user_id", userId).in("provider", channelId ? [which] : [which, "openai"]);
  q = channelId ? q.eq("channel_id", channelId) : q.is("channel_id", null);
  const { data } = await q;
  const rows = data ?? [];
  try {
    const slot = rows.find((r) => r.provider === which);
    if (slot) return JSON.parse(decrypt(slot.ciphertext as string)) as SlotConfig;
    // Voice and visuals have a free default, so a backup can be added even before a main one is saved.
    if (which !== "script") {
      const d = buildConfig(which, { kind: SLOT_INFO[which].defaultKind ?? "" });
      return "cfg" in d ? d.cfg : null;
    }
    const legacy = rows.find((r) => r.provider === "openai");
    if (legacy) {
      return { kind: "openai", key: decrypt(legacy.ciphertext as string), baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini" };
    }
  } catch {
    /* unreadable */
  }
  return null;
}

async function store(userId: string, which: BackupSlot, cfg: SlotConfig, channelId: string | null) {
  return createAdminClient()
    .from("api_keys")
    .upsert(
      {
        user_id: userId,
        provider: which,
        channel_id: channelId,
        incomplete: false,
        ciphertext: encrypt(JSON.stringify(cfg)),
        last4: cfg.key ? cfg.key.slice(-4) : null,
        label: cfg.backup ? `${cfg.kind}+${cfg.backup.kind}` : cfg.kind,
      },
      { onConflict: "user_id,provider,channel_id" }
    );
}

// Saves a second script writer that is used automatically when the main one fails or is overloaded.
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the details and try again." }, { status: 400 });

  const which = parsed.data.slot;
  if (!isBackupSlot(which)) return NextResponse.json({ error: "Unknown slot." }, { status: 400 });
  const target = await channelIdFor(auth.profile, parsed.data.scope);
  if ("error" in target) return NextResponse.json({ error: target.error }, { status: 400 });
  const primary = await loadPrimary(auth.profile.id, which, target.channelId);
  if (!primary) return NextResponse.json({ error: which === "script" ? "Save your main script writer first." : "Save your main one first." }, { status: 400 });

  const built = buildConfig(which, parsed.data);
  if ("error" in built) return NextResponse.json({ error: built.error }, { status: 400 });
  const problem = await validateKey(built.cfg);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  const { error } = await store(auth.profile.id, which, { ...primary, backup: built.cfg }, target.channelId);
  if (error) return NextResponse.json({ error: "Could not save. Try again." }, { status: 500 });

  // An older OpenAI-only key was folded into the main writer above.
  if (which === "script" && !target.channelId) await createAdminClient().from("api_keys").delete().eq("user_id", auth.profile.id).eq("provider", "openai");
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const which = new URL(req.url).searchParams.get("slot") ?? "script";
  if (!isBackupSlot(which)) return NextResponse.json({ error: "Unknown slot." }, { status: 400 });
  const target = await channelIdFor(auth.profile, new URL(req.url).searchParams.get("scope") === "channel" ? "channel" : "shared");
  if ("error" in target) return NextResponse.json({ error: target.error }, { status: 400 });
  const primary = await loadPrimary(auth.profile.id, which, target.channelId);
  if (primary?.backup) {
    delete primary.backup;
    await store(auth.profile.id, which, primary, target.channelId);
  }
  return NextResponse.json({ ok: true });
}
