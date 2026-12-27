import { decrypt } from "@/lib/crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { safeBaseUrl, type SlotConfig } from "@/lib/providers";
export { ART_STYLES, buildArtPrompt, imagePath, type ArtStyleId } from "@/lib/art-prompt";

// The Drawing AI: a real image model (not a text model writing coordinates). The Training tab asks it for a picture of a
// single subject on a plain white background, the browser cuts the background out, and the result becomes a prop for videos.

export type ArtConfig =
  | { kind: "cloudflare"; account: string; key: string }
  | { kind: "api"; baseUrl: string; model: string; key: string };

// A message that is safe to show to the person as it is.
export class ArtError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
  }
}

export function toArtConfig(c: SlotConfig | null | undefined): ArtConfig | null {
  if (!c || !c.key) return null;
  if (c.kind === "cloudflare" && c.account && /^[a-f0-9]{32}$/i.test(c.account)) return { kind: "cloudflare", account: c.account.toLowerCase(), key: c.key };
  if (c.kind === "art-api" && c.baseUrl && c.model) {
    const b = safeBaseUrl(c.baseUrl);
    if (b) return { kind: "api", baseUrl: b, model: c.model, key: c.key };
  }
  return null;
}

// The person's saved Drawing AI (decrypted, only ever used on the server).
export async function loadArtConfig(userId: string, channelId?: string | null): Promise<ArtConfig | null> {
  const { data: rows } = await createAdminClient().from("api_keys").select("ciphertext,channel_id").eq("user_id", userId).eq("provider", "art");
  // The channel's own Drawing AI wins over the shared one.
  const data = (rows ?? []).find((r) => channelId && r.channel_id === channelId) ?? (rows ?? []).find((r) => !r.channel_id);
  if (!data) return null;
  try {
    return toArtConfig(JSON.parse(decrypt(data.ciphertext as string)) as SlotConfig);
  } catch {
    return null;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function cloudflareProblem(status: number, body: unknown): ArtError {
  const errs = ((body as { errors?: { code?: number; message?: string }[] } | null)?.errors ?? []).filter(Boolean);
  const text = errs.map((e) => `${e.code ?? ""} ${e.message ?? ""}`).join(" | ");
  if (/nsfw|3030/i.test(text)) return new ArtError("Cloudflare's safety filter blocked that description. Describe it in a different way.", 400);
  if (/daily free allocation|neurons|4006/i.test(text)) {
    return new ArtError("Your free Cloudflare pictures for today are used up. They come back every day at midnight UTC (2 AM in Egypt in winter, 3 AM in summer).", 429);
  }
  if (status === 401 || status === 403 || /authenticat|10000|9109|9106/i.test(text)) {
    return new ArtError("Cloudflare did not accept your token. On the API keys tab, open Drawing AI and save the Account ID and the token again.", 400);
  }
  if (status === 404 || /7003|7000|no route/i.test(text)) return new ArtError("Cloudflare could not find that account. Check the Account ID on the API keys tab (Drawing AI).", 400);
  if (status === 429 || /3040|capacity|too many|rate/i.test(text)) return new ArtError("Cloudflare's painter is busy for a moment. Press Paint again in a few seconds.", 429);
  const msg = errs[0]?.message ? ` It said: ${String(errs[0].message).slice(0, 160)}` : "";
  return new ArtError(`Cloudflare could not paint that (error ${status}).${msg}`, 502);
}

export type Painted = { bytes: Buffer; mime: string };

function sniff(bytes: Buffer): string {
  if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8) return "image/jpeg";
  if (bytes.length > 12 && bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  return "";
}

async function paintCloudflare(cfg: Extract<ArtConfig, { kind: "cloudflare" }>, prompt: string): Promise<Painted> {
  const url = `https://api.cloudflare.com/client/v4/accounts/${cfg.account}/ai/run/@cf/black-forest-labs/flux-1-schnell`;
  let last: ArtError | null = null;
  const t0 = Date.now();
  for (let attempt = 0; attempt < 2; attempt++) {
    const left = 54000 - (Date.now() - t0); // the route may run for 60 s in total
    if (attempt > 0 && left < 9000) break;
    let res: Response;
    try {
      res = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${cfg.key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, steps: 4 }),
        signal: AbortSignal.timeout(Math.min(40000, left)),
      });
    } catch {
      last = new ArtError("Cloudflare took too long to answer. Press Paint again.", 504);
      continue;
    }
    const type = res.headers.get("content-type") ?? "";
    if (res.ok && type.startsWith("image/")) {
      const bytes = Buffer.from(await res.arrayBuffer());
      return { bytes, mime: sniff(bytes) || type.split(";")[0] };
    }
    const body = (await res.json().catch(() => null)) as { success?: boolean; result?: { image?: string } | null; errors?: unknown[] } | null;
    const b64 = body?.result?.image;
    if (res.ok && body?.success !== false && typeof b64 === "string" && b64.length > 100) {
      const bytes = Buffer.from(b64.replace(/^data:[^,]+,/, ""), "base64");
      return { bytes, mime: sniff(bytes) || "image/jpeg" };
    }
    last = cloudflareProblem(res.status, body);
    // A busy painter or a server hiccup is worth one more try; everything else is not.
    if (last.status === 429 && /busy/.test(last.message)) await sleep(1500);
    else if (res.status >= 500) await sleep(1200);
    else break;
  }
  throw last ?? new ArtError("Cloudflare could not paint that.");
}

async function paintApi(cfg: Extract<ArtConfig, { kind: "api" }>, prompt: string): Promise<Painted> {
  let res: Response;
  try {
    res = await fetch(`${cfg.baseUrl}/images/generations`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: cfg.model, prompt: prompt.slice(0, 1500), n: 1 }),
      signal: AbortSignal.timeout(50000),
    });
  } catch {
    throw new ArtError("The image provider took too long to answer. Press Paint again.", 504);
  }
  if (!res.ok) {
    const text = (await res.text().catch(() => "")).slice(0, 220);
    if (res.status === 401 || res.status === 403) throw new ArtError("The image provider did not accept your key. Save it again on the API keys tab (Drawing AI).", 400);
    if (res.status === 429) throw new ArtError("The image provider says you used up its limit for now. Try again later.", 429);
    throw new ArtError(`The image provider could not paint that (error ${res.status}). ${text}`.trim(), 502);
  }
  const data = (await res.json().catch(() => null)) as { data?: { b64_json?: string; url?: string }[] } | null;
  const item = data?.data?.[0];
  if (item?.b64_json) {
    const bytes = Buffer.from(item.b64_json, "base64");
    return { bytes, mime: sniff(bytes) || "image/png" };
  }
  if (item?.url && safeBaseUrl(item.url)) {
    const r = await fetch(item.url, { signal: AbortSignal.timeout(20000) }).catch(() => null);
    if (r?.ok) {
      const bytes = Buffer.from(await r.arrayBuffer());
      return { bytes, mime: sniff(bytes) || r.headers.get("content-type")?.split(";")[0] || "image/png" };
    }
  }
  throw new ArtError("The image provider sent back no picture.");
}

export async function paint(cfg: ArtConfig, prompt: string): Promise<Painted> {
  const out = cfg.kind === "cloudflare" ? await paintCloudflare(cfg, prompt) : await paintApi(cfg, prompt);
  if (!out.mime.startsWith("image/") || out.bytes.length < 500) throw new ArtError("The Drawing AI sent back something that is not a picture. Try again.");
  return out;
}

export const toDataUrl = (p: Painted): string => `data:${p.mime};base64,${p.bytes.toString("base64")}`;

// Edits a picture of the character (FLUX.2 on Cloudflare takes a reference picture): same character, new face.
export async function editImage(cfg: ArtConfig, prompt: string, ref: Buffer, width: number, height: number): Promise<Painted> {
  if (cfg.kind !== "cloudflare") throw new ArtError("Making faces needs the Cloudflare Drawing AI (free). Add it on the API keys tab.", 400);
  const url = `https://api.cloudflare.com/client/v4/accounts/${cfg.account}/ai/run/@cf/black-forest-labs/flux-2-klein-9b`;
  let last: ArtError | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const form = new FormData();
    form.append("prompt", prompt.slice(0, 1800));
    form.append("input_image_0", new Blob([new Uint8Array(ref)], { type: "image/png" }), "ref.png");
    form.append("width", String(width));
    form.append("height", String(height));
    let res: Response;
    try {
      res = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${cfg.key}` }, body: form, signal: AbortSignal.timeout(50000) });
    } catch {
      last = new ArtError("Cloudflare took too long to answer. Press the button again.", 504);
      continue;
    }
    const type = res.headers.get("content-type") ?? "";
    if (res.ok && type.startsWith("image/")) {
      const bytes = Buffer.from(await res.arrayBuffer());
      return { bytes, mime: sniff(bytes) || type.split(";")[0] };
    }
    const body = (await res.json().catch(() => null)) as { success?: boolean; result?: { image?: string } | null; errors?: unknown[] } | null;
    const b64 = body?.result?.image;
    if (res.ok && body?.success !== false && typeof b64 === "string" && b64.length > 100) {
      const bytes = Buffer.from(b64.replace(/^data:[^,]+,/, ""), "base64");
      return { bytes, mime: sniff(bytes) || "image/png" };
    }
    last = cloudflareProblem(res.status, body);
    if (res.status >= 500 || last.status === 429) await sleep(1500);
    else break;
  }
  throw last ?? new ArtError("Cloudflare could not make that face.");
}
