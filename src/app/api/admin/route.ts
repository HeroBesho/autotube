import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

const actions = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("user"),
    userId: z.string().uuid(),
    planId: z.string().min(1).max(40).optional(),
    addCredits: z.number().int().min(-100000).max(100000).optional(),
  }),
  z.object({
    action: z.literal("code_create"),
    code: z.string().trim().min(4).max(40).optional(),
    credits: z.number().int().min(0).max(100000),
    planId: z.string().min(1).max(40).nullable().optional(),
    maxUses: z.number().int().min(1).max(100000),
    expiresAt: z.string().datetime().nullable().optional(),
  }),
  z.object({ action: z.literal("code_delete"), code: z.string().min(1).max(64) }),
  z.object({
    action: z.literal("payout"),
    accountHolder: z.string().trim().max(120),
    bankName: z.string().trim().max(120),
    accountDetails: z.string().trim().max(500),
    notes: z.string().trim().max(500),
    paymentLink: z
      .string()
      .trim()
      .max(300)
      .refine((v) => v === "" || /^https:\/\//i.test(v), "The payment link must start with https://"),
  }),
  z.object({
    action: z.literal("plan"),
    id: z.string().trim().regex(/^[a-z0-9-]{2,30}$/),
    name: z.string().trim().min(1).max(60),
    priceUsd: z.number().min(0).max(100000),
    monthlyCredits: z.number().int().min(0).max(1000000),
    dailyVideoLimit: z.number().int().min(1).max(1000).nullable(),
    active: z.boolean(),
    showAds: z.boolean().optional(),
    unlimitedCredits: z.boolean().optional(),
    creditRefresh: z.enum(["daily", "monthly", "never"]).optional(),
    hiddenTabs: z.array(z.enum(["story", "character", "library", "upload", "keys", "plan", "settings"])).optional(),
  }),
  z.object({
    action: z.literal("ad_save"),
    id: z.string().uuid().optional(),
    title: z.string().trim().min(1).max(80),
    imageUrl: z.string().trim().max(500).refine((v) => /^https?:\/\//i.test(v), "Upload an image first."),
    linkUrl: z.string().trim().max(500).refine((v) => /^https?:\/\//i.test(v), "The link must start with http:// or https://"),
    active: z.boolean(),
  }),
  z.object({ action: z.literal("ad_delete"), id: z.string().uuid() }),
  z.object({
    action: z.literal("adsense"),
    mode: z.enum(["own", "adsense", "both"]),
    client: z
      .string()
      .trim()
      .refine((v) => v === "" || /^ca-pub-\d{10,20}$/.test(v), "The publisher ID looks like ca-pub-1234567890123456"),
    slotTop: z.string().trim().refine((v) => v === "" || /^\d{6,20}$/.test(v), "An ad unit ID is only numbers"),
    slotBottom: z.string().trim().refine((v) => v === "" || /^\d{6,20}$/.test(v), "An ad unit ID is only numbers"),
  }),
]);

// All admin changes go through here. The role is checked on the server every time.
export async function POST(req: Request) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  const parsed = actions.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message;
    const friendly = first && !/^(Invalid|Required|Expected|String|Number)/i.test(first) ? first : "Check the fields and try again.";
    return NextResponse.json({ error: friendly }, { status: 400 });
  }

  const db = createAdminClient();
  const a = parsed.data;

  switch (a.action) {
    case "user": {
      if (a.planId) {
        const { data: plan } = await db.from("plans").select("id,monthly_credits").eq("id", a.planId).single();
        if (!plan) return NextResponse.json({ error: "That plan does not exist." }, { status: 400 });
        await db.from("profiles").update({ plan_id: a.planId }).eq("id", a.userId);
      }
      if (a.addCredits) {
        const { data: p } = await db.from("profiles").select("credits").eq("id", a.userId).single();
        if (!p) return NextResponse.json({ error: "User not found." }, { status: 404 });
        const next = Math.max(0, p.credits + a.addCredits);
        await db.from("profiles").update({ credits: next }).eq("id", a.userId);
        await db.from("credit_ledger").insert({
          user_id: a.userId,
          delta: next - p.credits,
          reason: "admin",
          ref: auth.profile.id,
        });
      }
      return NextResponse.json({ ok: true });
    }

    case "code_create": {
      const code = (a.code ?? randomBytes(4).toString("hex")).toUpperCase();
      const { error } = await db.from("redeem_codes").insert({
        code,
        credits: a.credits,
        plan_id: a.planId ?? null,
        max_uses: a.maxUses,
        expires_at: a.expiresAt ?? null,
        created_by: auth.profile.id,
      });
      if (error) return NextResponse.json({ error: "That code already exists or the plan is invalid." }, { status: 400 });
      return NextResponse.json({ ok: true, code });
    }

    case "code_delete": {
      await db.from("redeem_codes").delete().eq("code", a.code);
      return NextResponse.json({ ok: true });
    }

    case "payout": {
      await db
        .from("payout_settings")
        .update({
          account_holder: a.accountHolder,
          bank_name: a.bankName,
          account_details: a.accountDetails,
          notes: a.notes,
          payment_link: a.paymentLink || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", 1);
      return NextResponse.json({ ok: true });
    }

    case "plan": {
      const { error } = await db.from("plans").upsert({
        id: a.id,
        name: a.name,
        price_usd: a.priceUsd,
        monthly_credits: a.monthlyCredits,
        daily_video_limit: a.dailyVideoLimit,
        active: a.active,
        ...(a.showAds === undefined ? {} : { show_ads: a.showAds }),
        ...(a.unlimitedCredits === undefined ? {} : { unlimited_credits: a.unlimitedCredits }),
        ...(a.creditRefresh === undefined ? {} : { credit_refresh: a.creditRefresh }),
        ...(a.hiddenTabs === undefined ? {} : { hidden_tabs: a.hiddenTabs }),
      });
      if (error) return NextResponse.json({ error: "Could not save the plan. Run supabase/update-10-plans-credits.sql in Supabase first." }, { status: 400 });
      return NextResponse.json({ ok: true });
    }

    case "ad_save": {
      const row = { title: a.title, image_url: a.imageUrl, link_url: a.linkUrl, active: a.active };
      const { error } = a.id
        ? await db.from("ads").update(row).eq("id", a.id)
        : await db.from("ads").insert(row);
      if (error) return NextResponse.json({ error: "Could not save the ad. Did you run the ads update in Supabase?" }, { status: 400 });
      return NextResponse.json({ ok: true });
    }

    case "ad_delete": {
      await db.from("ads").delete().eq("id", a.id);
      return NextResponse.json({ ok: true });
    }

    case "adsense": {
      const { error } = await db
        .from("ad_settings")
        .update({
          mode: a.mode,
          adsense_client: a.client || null,
          slot_top: a.slotTop || null,
          slot_bottom: a.slotBottom || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", 1);
      if (error) return NextResponse.json({ error: "Could not save. Did you run update-3-adsense.sql in Supabase?" }, { status: 400 });
      return NextResponse.json({ ok: true });
    }
  }
}
