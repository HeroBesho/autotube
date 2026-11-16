import { getKind, safeBaseUrl, type SlotConfig } from "@/lib/providers";

export type ConfigInput = { kind: string; key?: string; baseUrl?: string; model?: string; voice?: string; account?: string };

// Turns what the form sent into a clean, checked config. Returns an error message for the person when something is wrong.
export function buildConfig(slot: string, input: ConfigInput): { cfg: SlotConfig } | { error: string } {
  const info = getKind(input.kind);
  if (!info || info.slot !== slot) return { error: "Unknown provider." };
  if (info.needsKey && (!input.key || input.key.length < 8)) return { error: "Paste your key first." };

  const cfg: SlotConfig = { kind: input.kind };
  if (info.needsKey) cfg.key = input.key;

  const base = info.fields.includes("baseUrl") ? input.baseUrl || info.defaults.baseUrl || "" : info.defaults.baseUrl;
  if (base !== undefined) {
    const safe = safeBaseUrl(base);
    if (!safe) return { error: "The provider address must be a public https link." };
    cfg.baseUrl = safe;
  }
  if (info.defaults.model !== undefined || info.fields.includes("model")) {
    const m = (info.fields.includes("model") ? input.model || info.defaults.model : info.defaults.model) ?? "";
    if (!/^[\w.\-:\/]{1,120}$/.test(m)) return { error: "Enter a valid model name." };
    cfg.model = m;
  }
  if (info.fields.includes("account")) {
    const a = (input.account ?? "").trim();
    if (!/^[a-f0-9]{32}$/i.test(a)) return { error: "The Account ID is the 32-character code of letters and numbers shown on the Cloudflare Workers AI page (under Get Account ID)." };
    cfg.account = a.toLowerCase();
  }
  if (info.defaults.voice !== undefined || info.fields.includes("voice")) {
    const v = (info.fields.includes("voice") ? input.voice || info.defaults.voice : info.defaults.voice) ?? "";
    if (!/^[\w.\-]{1,80}$/.test(v)) return { error: "Enter a valid voice name." };
    cfg.voice = v;
  }
  return { cfg };
}
