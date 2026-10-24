import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { encrypt } from "@/lib/crypto";
import { LEGACY_PROVIDERS, getKind, isKeySlot, safeBaseUrl, type SlotConfig } from "@/lib/providers";
import { validateKey } from "@/lib/validate-key";

const saveSchema = z.object({
  slot: z.string().refine(isKeySlot, "Unknown slot"),
  kind: z.string().max(40),
  key: z.string().trim().max(400).optional(),
  baseUrl: z.string().trim().max(300).optional(),
  model: z.string().trim().max(120).optional(),
  voice: z.string().trim().max(80).optional(),
});

// Save (or replace) the provider for one slot. The key is checked, encrypted, and never sent back to the browser.
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;

  const parsed = saveSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the details and try again." }, { status: 400 });

  const { slot, kind, key, baseUrl, model, voice } = parsed.data;
  const info = getKind(kind);
  if (!info || info.slot !== slot) return NextResponse.json({ error: "Unknown provider." }, { status: 400 });

  if (info.needsKey && (!key || key.length < 8)) return NextResponse.json({ error: "Paste your key first." }, { status: 400 });

  const cfg: SlotConfig = { kind };
  if (info.needsKey) cfg.key = key;

  const base = info.fields.includes("baseUrl") ? baseUrl || info.defaults.baseUrl || "" : info.defaults.baseUrl;
  if (base !== undefined) {
    const safe = safeBaseUrl(base);
    if (!safe) return NextResponse.json({ error: "The provider address must be a public https link." }, { status: 400 });
    cfg.baseUrl = safe;
  }
  if (info.defaults.model !== undefined || info.fields.includes("model")) {
    const m = (info.fields.includes("model") ? model || info.defaults.model : info.defaults.model) ?? "";
    if (!/^[\w.\-:\/]{1,120}$/.test(m)) return NextResponse.json({ error: "Enter a valid model name." }, { status: 400 });
    cfg.model = m;
  }
  if (info.defaults.voice !== undefined || info.fields.includes("voice")) {
    const v = (info.fields.includes("voice") ? voice || info.defaults.voice : info.defaults.voice) ?? "";
    if (!/^[\w.\-]{1,80}$/.test(v)) return NextResponse.json({ error: "Enter a valid voice name." }, { status: 400 });
    cfg.voice = v;
  }

  const problem = await validateKey(cfg);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  const db = createAdminClient();
  const { error } = await db
    .from("api_keys")
    .upsert(
      {
        user_id: auth.profile.id,
        provider: slot,
        ciphertext: encrypt(JSON.stringify(cfg)),
        last4: cfg.key ? cfg.key.slice(-4) : null,
        label: kind,
      },
      { onConflict: "user_id,provider" }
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
  await createAdminClient().from("api_keys").delete().eq("user_id", auth.profile.id).in("provider", names);
  return NextResponse.json({ ok: true });
}
