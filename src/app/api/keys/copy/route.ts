import { NextResponse } from "next/server";
import { z } from "zod";
import { getMyChannels, requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { decrypt, encrypt } from "@/lib/crypto";
import { getKind, type SlotConfig } from "@/lib/providers";
import { CARD_NAMES, COPYABLE_CARDS, isCopyable, pickEffective, type CopyableCard } from "@/lib/key-scope";

const schema = z.object({
  action: z.enum(["copy", "reset"]),
  cards: z.array(z.string().refine(isCopyable, "Unknown card")).min(1).max(COPYABLE_CARDS.length),
  from: z.string().max(60).optional(), // "shared" or a channel id (copy only)
  to: z.array(z.string().max(60)).min(1).max(30), // "shared" and/or channel ids
  includeSecrets: z.boolean().optional(),
  confirm: z.boolean().optional(),
});

type Row = { id: string; provider: string; channel_id: string | null; ciphertext: string; label: string | null; last4: string | null; incomplete: boolean | null };
type Plain = Record<string, unknown>;

const parse = (row: Row): Plain | null => {
  try {
    const o = JSON.parse(decrypt(row.ciphertext));
    return o && typeof o === "object" ? (o as Plain) : null;
  } catch {
    return null;
  }
};

const needsKey = (c: SlotConfig | undefined | null) => Boolean(c && getKind(c.kind)?.needsKey && !c.key);

// Removes the secret parts of a config. When the target already has the same provider with a key, that key stays.
function stripSecrets(card: CopyableCard, src: Plain, existing: Plain | null): { cfg: Plain; incomplete: boolean } {
  if (card === "ytapp") {
    const same = existing?.clientId === src.clientId && typeof existing?.clientSecret === "string";
    const cfg: Plain = { clientId: src.clientId, ...(same ? { clientSecret: existing!.clientSecret } : {}) };
    return { cfg, incomplete: !cfg.clientSecret };
  }
  if (card === "kaggle") {
    const keep = typeof existing?.token === "string" ? existing.token : undefined;
    const cfg: Plain = { username: src.username, ...(keep ? { token: keep } : {}) };
    return { cfg, incomplete: !keep };
  }
  const s = src as unknown as SlotConfig;
  const ex = existing as unknown as SlotConfig | null;
  const keyFor = (kind: string, own: SlotConfig | null | undefined) => (own && own.kind === kind && own.key ? own.key : undefined);
  const main: SlotConfig = { ...s, key: undefined, backup: undefined };
  const mk = keyFor(s.kind, ex);
  if (mk) main.key = mk;
  else delete main.key;
  if (s.backup) {
    const b: SlotConfig = { ...s.backup, key: undefined };
    const bk = keyFor(s.backup.kind, ex?.backup);
    if (bk) b.key = bk;
    else delete b.key;
    main.backup = b;
  } else delete main.backup;
  return { cfg: main as unknown as Plain, incomplete: needsKey(main) || needsKey(main.backup) };
}

function describe(card: CopyableCard, cfg: Plain): { last4: string | null; label: string } {
  if (card === "ytapp") return { last4: null, label: String(cfg.clientId ?? "").slice(0, 14) };
  if (card === "kaggle") return { last4: typeof cfg.token === "string" ? cfg.token.slice(-4) : null, label: typeof cfg.username === "string" && cfg.username ? cfg.username : "API token" };
  const c = cfg as unknown as SlotConfig;
  return { last4: c.key ? c.key.slice(-4) : null, label: c.backup ? `${c.kind}+${c.backup.kind}` : c.kind };
}

// Copies setups between channels (or to/from the shared setup), or resets a channel's own setups.
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the choices and try again." }, { status: 400 });
  const { action, includeSecrets = false, confirm = false } = parsed.data;
  const cards = Array.from(new Set(parsed.data.cards)) as CopyableCard[];

  const mine = await getMyChannels(auth.profile.id);
  const names = new Map(mine.map((c) => [c.id, c.name]));
  const nameOf = (id: string) => (id === "shared" ? "Shared setup" : names.get(id) ?? "channel");
  const targets = Array.from(new Set(parsed.data.to));
  for (const t of targets) if (t !== "shared" && !names.has(t)) return NextResponse.json({ error: "Channel not found." }, { status: 404 });

  const db = createAdminClient();
  const { data } = await db.from("api_keys").select("id,provider,channel_id,ciphertext,label,last4,incomplete").eq("user_id", auth.profile.id).in("provider", cards);
  const rows = (data ?? []) as Row[];
  const ownRow = (target: string, card: string) => rows.find((r) => r.provider === card && (target === "shared" ? !r.channel_id : r.channel_id === target));

  // ---- reset: a channel's own setups are removed, so it uses the shared setup again
  if (action === "reset") {
    if (targets.includes("shared")) return NextResponse.json({ error: "Only a channel can be reset." }, { status: 400 });
    const hits = targets.flatMap((t) => cards.filter((c) => ownRow(t, c)).map((c) => ({ to: t, toName: nameOf(t), card: c, cardName: CARD_NAMES[c] })));
    if (!hits.length) return NextResponse.json({ ok: true, changed: [] });
    if (!confirm) return NextResponse.json({ needsConfirm: true, replaces: hits }, { status: 409 });
    const ids = hits.map((h) => ownRow(h.to, h.card)!.id);
    await db.from("api_keys").delete().in("id", ids).eq("user_id", auth.profile.id);
    return NextResponse.json({ ok: true, changed: hits });
  }

  // ---- copy
  const from = parsed.data.from ?? "";
  if (from !== "shared" && !names.has(from)) return NextResponse.json({ error: "Pick where to copy from." }, { status: 400 });
  const eff = (channelId: string | null) => pickEffective(rows, channelId);
  const source = from === "shared" ? eff(null) : eff(from);

  type Plan = { to: string; card: CopyableCard; src: Row; replaces: boolean };
  const plans: Plan[] = [];
  const skipped: string[] = [];
  for (const card of cards) {
    const src = source.get(card)?.row;
    if (!src) {
      skipped.push(CARD_NAMES[card]);
      continue;
    }
    for (const t of targets) {
      if (t === from) continue;
      const hasEffective = t === "shared" ? Boolean(ownRow("shared", card)) : eff(t).has(card);
      plans.push({ to: t, card, src, replaces: hasEffective });
    }
  }
  if (!plans.length) return NextResponse.json({ error: skipped.length ? `Nothing to copy: ${from === "shared" ? "the shared setup" : nameOf(from)} has no saved ${skipped.join(", ")}.` : "Nothing to copy." }, { status: 400 });

  const replaces = plans.filter((p) => p.replaces).map((p) => ({ to: p.to, toName: nameOf(p.to), card: p.card, cardName: CARD_NAMES[p.card] }));
  if (replaces.length && !confirm) return NextResponse.json({ needsConfirm: true, replaces }, { status: 409 });

  const done: { to: string; toName: string; card: string; cardName: string; needsKey: boolean }[] = [];
  const googleChanged = new Set<string>();
  for (const p of plans) {
    const srcPlain = parse(p.src);
    if (!srcPlain) {
      skipped.push(CARD_NAMES[p.card]);
      continue;
    }
    const targetRow = p.to === "shared" ? ownRow("shared", p.card) : eff(p.to).get(p.card)?.row;
    const existing = targetRow ? parse(targetRow) : null;
    let cfg: Plain = srcPlain;
    let incomplete = Boolean(p.src.incomplete);
    if (!includeSecrets) ({ cfg, incomplete } = stripSecrets(p.card, srcPlain, existing));
    const { last4, label } = describe(p.card, cfg);
    const { error } = await db.from("api_keys").upsert(
      { user_id: auth.profile.id, provider: p.card, channel_id: p.to === "shared" ? null : p.to, ciphertext: encrypt(JSON.stringify(cfg)), last4, label, incomplete },
      { onConflict: "user_id,provider,channel_id" }
    );
    if (error) return NextResponse.json({ error: "Could not copy everything. Try again." }, { status: 500 });
    if (p.card === "ytapp" && existing?.clientId !== cfg.clientId) googleChanged.add(p.to);
    done.push({ to: p.to, toName: nameOf(p.to), card: p.card, cardName: CARD_NAMES[p.card], needsKey: incomplete });
  }

  // A channel connected through a different Google app must be connected again.
  for (const t of Array.from(googleChanged)) {
    if (t !== "shared") await db.from("api_keys").delete().eq("user_id", auth.profile.id).eq("provider", "youtube").eq("channel_id", t);
  }
  return NextResponse.json({ ok: true, changed: done, skipped });
}
