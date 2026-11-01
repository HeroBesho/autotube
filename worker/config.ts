import { decrypt } from "../src/lib/crypto";
import { getKind, type SlotConfig } from "../src/lib/providers";
import type { Db } from "./pipeline";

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
  | { kind: "imageapi"; baseUrl: string; model: string; key: string }
  | { kind: "fal"; key: string }
  | { kind: "replicate"; key: string };

export type Resolved = {
  script?: LlmCfg;
  voice: VoiceCfg;
  video: VideoCfg;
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
export async function loadConfig(db: Db, userId: string): Promise<Resolved> {
  const { data } = await db.from("api_keys").select("provider,ciphertext").eq("user_id", userId);
  const raw: Record<string, string> = {};
  for (const row of data ?? []) {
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

  let voice: VoiceCfg = { kind: "edge", voice: "en-US-AriaNeural" };
  const vc = parse(raw.voice);
  if (vc?.kind === "edge") voice = { kind: "edge", voice: vc.voice || "en-US-AriaNeural" };
  else if (vc?.kind === "elevenlabs" && vc.key) voice = { kind: "elevenlabs", key: vc.key };
  else if (vc?.kind === "openai-tts" && vc.key && vc.baseUrl)
    voice = { kind: "openai-tts", baseUrl: vc.baseUrl, model: vc.model || "tts-1", voice: vc.voice || "alloy", key: vc.key };
  else if (!vc && raw.elevenlabs) voice = { kind: "elevenlabs", key: raw.elevenlabs };

  let video: VideoCfg = { kind: "motion" };
  const dc = parse(raw.video);
  if (dc?.kind === "horde") video = { kind: "horde" };
  else if (dc?.kind === "images") video = { kind: "images" };
  else if (dc?.kind === "pixabay" && dc.key) video = { kind: "pixabay", key: dc.key };
  else if (dc?.kind === "images-api" && dc.key && dc.baseUrl && dc.model)
    video = { kind: "imageapi", baseUrl: dc.baseUrl, model: dc.model, key: dc.key };
  else if (dc?.kind === "pexels" && dc.key) video = { kind: "pexels", key: dc.key };
  else if (dc?.kind === "fal" && dc.key) video = { kind: "fal", key: dc.key };
  else if (dc?.kind === "replicate" && dc.key) video = { kind: "replicate", key: dc.key };
  else if (!dc && raw.fal) video = { kind: "fal", key: raw.fal };
  else if (!dc && raw.replicate) video = { kind: "replicate", key: raw.replicate };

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

  return { script, voice, video, youtube: raw.youtube, google };
}
