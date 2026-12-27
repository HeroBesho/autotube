import { decrypt } from "../src/lib/crypto";
import { getKind, type SlotConfig } from "../src/lib/providers";
import type { Db } from "./pipeline";
import type { ArtCfg } from "./artpaint";

export type LlmCfg = { baseUrl: string; model: string; key: string; backup?: LlmCfg };
export type VoiceCfg =
  | { kind: "edge"; voice: string }
  | { kind: "elevenlabs"; key: string }
  | { kind: "openai-tts"; baseUrl: string; model: string; voice: string; key: string };
export type VideoCfg =
  | { kind: "motion" }
  | { kind: "horde" }
  | { kind: "images" }
  | { kind: "pexels"; key: string }
  | { kind: "pixabay"; key: string }
  | { kind: "unsplash"; key: string }
  | { kind: "webphotos" }
  | { kind: "imageapi"; baseUrl: string; model: string; key: string }
  | { kind: "fal"; key: string }
  | { kind: "replicate"; key: string };

export type Resolved = {
  script?: LlmCfg;
  voice: VoiceCfg;
  video: VideoCfg;
  voices: VoiceCfg[]; // main voice, then its backup
  videos: VideoCfg[]; // main visuals, then their backup
  hfToken?: string; // a Hugging Face token (from a Hugging Face Drawing AI): also used for the free picture-to-video AI
  art?: ArtCfg; // the Drawing AI: paints the pictures of "drawn" videos
  arts?: ArtCfg[]; // the main Drawing AI first, then its backup: the next one paints when one is used up
  kaggle?: { token?: string; username?: string; key?: string }; // the person's own Kaggle account (free GPU for real picture-to-video)
  youtube?: string;
  google?: { clientId: string; clientSecret: string };
};

function parse(s: string | undefined): SlotConfig | null {
  if (!s) return null;
  try {
    const o = JSON.parse(s);
    return o && typeof o === "object" && typeof o.kind === "string" ? (o as SlotConfig) : null;
  } catch {
    return null;
  }
}

// Turns the saved rows (new slots and older single-provider keys) into what the pipeline needs.
// Voice and video fall back to free options when nothing is saved.
export async function loadConfig(db: Db, userId: string, channelId?: string | null): Promise<Resolved> {
  const { data: all } = await db.from("api_keys").select("provider,ciphertext,channel_id").eq("user_id", userId);
  const raw: Record<string, string> = {};
  // Shared (account-level) setups first, then this channel's own, so a channel's own setup wins for that card.
  const data = [...(all ?? []).filter((r) => !r.channel_id), ...(all ?? []).filter((r) => r.channel_id && r.channel_id === channelId)];
  for (const row of data) {
    try {
      raw[row.provider as string] = decrypt(row.ciphertext as string);
    } catch {
      // A row that cannot be decrypted is treated as missing.
    }
  }

  const toLlm = (c: SlotConfig | null | undefined): LlmCfg | undefined => {
    if (!c) return undefined;
    const d = getKind(c.kind)?.defaults;
    const baseUrl = c.baseUrl || d?.baseUrl;
    // Models Google has retired are swapped for the current default so saved settings keep working.
    const retired = c.kind === "gemini" && (!c.model || /^gemini-(1|2)\./.test(c.model));
    const model = retired ? d?.model : c.model || d?.model;
    return baseUrl && model && c.key ? { baseUrl, model, key: c.key } : undefined;
  };

  let script: LlmCfg | undefined;
  const sc = parse(raw.script);
  if (sc) {
    script = toLlm(sc);
    if (script) script.backup = toLlm(sc.backup);
  } else if (raw.openai) {
    script = { baseUrl: "https://api.openai.com/v1", model: process.env.OPENAI_MODEL || "gpt-4o-mini", key: raw.openai };
  }

  const toVoice = (vc: SlotConfig | null | undefined): VoiceCfg | null => {
    if (!vc) return null;
    if (vc.kind === "edge") return { kind: "edge", voice: vc.voice || "en-US-GuyNeural" };
    if (vc.kind === "elevenlabs" && vc.key) return { kind: "elevenlabs", key: vc.key };
    if (vc.kind === "openai-tts" && vc.key && vc.baseUrl) return { kind: "openai-tts", baseUrl: vc.baseUrl, model: vc.model || "tts-1", voice: vc.voice || "alloy", key: vc.key };
    return null;
  };
  const toVideo = (dc: SlotConfig | null | undefined): VideoCfg | null => {
    if (!dc) return null;
    if (dc.kind === "motion") return { kind: "motion" };
    if (dc.kind === "horde") return { kind: "horde" };
    if (dc.kind === "images") return { kind: "images" };
    if (dc.kind === "webphotos") return { kind: "webphotos" };
    if (dc.kind === "unsplash" && dc.key) return { kind: "unsplash", key: dc.key };
    if (dc.kind === "pixabay" && dc.key) return { kind: "pixabay", key: dc.key };
    if (dc.kind === "images-api" && dc.key && dc.baseUrl && dc.model) return { kind: "imageapi", baseUrl: dc.baseUrl, model: dc.model, key: dc.key };
    if (dc.kind === "pexels" && dc.key) return { kind: "pexels", key: dc.key };
    if (dc.kind === "fal" && dc.key) return { kind: "fal", key: dc.key };
    if (dc.kind === "replicate" && dc.key) return { kind: "replicate", key: dc.key };
    return null;
  };

  const vc = parse(raw.voice);
  let voice: VoiceCfg = toVoice(vc) ?? { kind: "edge", voice: "en-US-GuyNeural" };
  if (!vc && raw.elevenlabs) voice = { kind: "elevenlabs", key: raw.elevenlabs };
  const voices: VoiceCfg[] = [voice];
  const vb = toVoice(vc?.backup);
  if (vb) voices.push(vb);

  const dc = parse(raw.video);
  let video: VideoCfg = toVideo(dc) ?? { kind: "motion" };
  if (!dc && raw.fal) video = { kind: "fal", key: raw.fal };
  else if (!dc && raw.replicate) video = { kind: "replicate", key: raw.replicate };
  const videos: VideoCfg[] = [video];
  const db2 = toVideo(dc?.backup);
  if (db2) videos.push(db2);

  // The person's own Google app, or the site's shared one for connections made before that existed.
  let google: Resolved["google"];
  try {
    const g = raw.ytapp ? (JSON.parse(raw.ytapp) as { clientId?: string; clientSecret?: string }) : null;
    if (g?.clientId && g.clientSecret) google = { clientId: g.clientId, clientSecret: g.clientSecret };
  } catch {
    /* fall back below */
  }
  if (!google && process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
    google = { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET };
  }

  const ac = parse(raw.art);
  const toArt = (c: SlotConfig | null | undefined): ArtCfg | undefined => {
    if (!c) return undefined;
    if (c.kind === "horde-art") return { kind: "horde" };
    if (!c.key) return undefined;
    if (c.kind === "huggingface") return { kind: "hf", key: c.key };
    if (c.kind === "cloudflare" && c.account && /^[a-f0-9]{32}$/i.test(c.account)) return { kind: "cloudflare", account: c.account.toLowerCase(), key: c.key };
    if (c.kind === "art-api" && c.baseUrl && c.model) return { kind: "api", baseUrl: c.baseUrl.replace(/\/+$/, ""), model: c.model, key: c.key };
    return undefined;
  };
  let art = toArt(ac);
  const artBackup = toArt(ac?.backup);
  const arts = [art, artBackup].filter((a): a is ArtCfg => Boolean(a));
  if (!art && artBackup) art = artBackup;

  let kaggle: Resolved["kaggle"];
  try {
    const k = raw.kaggle ? (JSON.parse(raw.kaggle) as { token?: string; username?: string; key?: string }) : null;
    if (k?.token) kaggle = { token: k.token, username: k.username };
    else if (k?.username && k.key) kaggle = { username: k.username, key: k.key };
  } catch {
    /* not set */
  }
  if (!kaggle && process.env.KAGGLE_API_TOKEN) kaggle = { token: process.env.KAGGLE_API_TOKEN, username: process.env.KAGGLE_USERNAME || undefined };
  if (!kaggle && process.env.KAGGLE_USERNAME && process.env.KAGGLE_KEY) kaggle = { username: process.env.KAGGLE_USERNAME, key: process.env.KAGGLE_KEY };

  const hf = [ac, ac?.backup].find((c) => c?.kind === "huggingface" && c.key);
  return { script, voice, video, voices, videos, art, arts, hfToken: process.env.HF_TOKEN || hf?.key, kaggle, youtube: raw.youtube, google };
}
