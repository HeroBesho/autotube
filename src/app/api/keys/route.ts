import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveChannel, requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { encrypt } from "@/lib/crypto";
import { LEGACY_PROVIDERS, isKeySlot, type SlotConfig } from "@/lib/providers";
import { validateKey } from "@/lib/validate-key";
import { buildConfig } from "@/lib/slot-config";
import { decrypt } from "@/lib/crypto";

const saveSchema = z.object({
  slot: z.string().refine(isKeySlot, "Unknown slot"),
  kind: z.string().max(40),
  key: z.string().trim().max(400).optional(),
  baseUrl: z.string().trim().max(300).optional(),
  model: z.string().trim().max(120).optional(),
  voice: z.string().trim().max(80).optional(),
  account: z.string().trim().max(60).optional(),
});

// Save (or replace) the provider for one slot. The key is checked, encrypted, and never sent back to the browser.
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;

  const parsed = saveSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the details and try again." }, { status: 400 });

  const { slot, kind } = parsed.data;
  const built = buildConfig(slot, parsed.data);
  if ("error" in built) return NextResponse.json({ error: built.error }, { status: 400 });
  const cfg: SlotConfig = built.cfg;

  const problem = await validateKey(cfg);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  const db = createAdminClient();

  // Changing the main script writer must not lose the backup writer.
  let label = kind;
  if (slot === "script") {
    const { data: existing } = await db.from("api_keys").select("ciphertext").eq("user_id", auth.profile.id).eq("provider", "script").maybeSingle();
    if (existing) {
      try {
        const old = JSON.parse(decrypt(existing.ciphertext as string)) as SlotConfig;
        if (old.backup) {
          cfg.backup = old.backup;
          label = `${kind}+${old.backup.kind}`;
        }
      } catch {
        /* unreadable old row: nothing to keep */
      }
    }
  }

  const { error } = await db
    .from("api_keys")
    .upsert(
      {
        user_id: auth.profile.id,
        provider: slot,
        channel_id: null,
        ciphertext: encrypt(JSON.stringify(cfg)),
        last4: cfg.key ? cfg.key.slice(-4) : null,
        label,
      },
      { onConflict: "user_id,provider,channel_id" }
    );
  if (error) return NextResponse.json({ error: "Could not save. Try again." }, { status: 500 });

  // An older key for the same slot would only cause confusion.
  const old = Object.keys(LEGACY_PROVIDERS).filter((p) => LEGACY_PROVIDERS[p] === slot);
  if (old.length) await db.from("api_keys").delete().eq("user_id", auth.profile.id).in("provider", old);

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;

  const slot = new URL(req.url).searchParams.get("slot") ?? "";
  if (slot !== "youtube" && !isKeySlot(slot)) return NextResponse.json({ error: "Unknown slot." }, { status: 400 });

  const names = [slot, ...Object.keys(LEGACY_PROVIDERS).filter((p) => LEGACY_PROVIDERS[p] === slot)];
  let del = createAdminClient().from("api_keys").delete().eq("user_id", auth.profile.id).in("provider", names);
  if (slot === "youtube") {
    // only the channel the person is working in is disconnected
    const channel = await getActiveChannel(auth.profile);
    if (channel) del = del.eq("channel_id", channel.id);
  }
  await del;
  return NextResponse.json({ ok: true });
}
