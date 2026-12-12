import { getKind, safeBaseUrl, type SlotConfig } from "@/lib/providers";

// Returns an error message when the provider rejects the key, or null when it looks fine.
export async function validateKey(cfg: SlotConfig): Promise<string | null> {
  const info = getKind(cfg.kind);
  if (!info) return "Unknown provider.";
  const key = cfg.key ?? "";
  try {
    switch (cfg.kind) {
      case "gemini":
      case "groq":
      case "openrouter":
      case "ollama":
      case "openai":
      case "custom-llm":
      case "openai-tts":
      case "images-api":
      case "art-api": {
        const base = safeBaseUrl(cfg.baseUrl ?? "");
        if (!base) return "Enter a valid https address for the provider.";
        const r = await fetch(`${base}/models`, { headers: { Authorization: `Bearer ${key}` } });
        // Some providers have no /models list, so only a clear "wrong key" answer counts as a failure.
        return r.status === 401 || r.status === 403 ? `${info.name} did not accept this key. Check that you copied all of it.` : null;
      }
      case "huggingface": {
        const r = await fetch("https://huggingface.co/api/whoami-v2", { headers: { Authorization: `Bearer ${key}` } });
        return r.ok ? null : "Hugging Face did not accept this token. Copy all of it, it starts with hf_.";
      }
      case "cloudflare": {
        // Lists the AI models of that account: costs nothing, and fails clearly when the token or the Account ID is wrong.
        const acc = cfg.account ?? "";
        const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(acc)}/ai/models/search?per_page=1`, {
          headers: { Authorization: `Bearer ${key}` },
        });
        if (r.status === 401 || r.status === 403) return "Cloudflare did not accept this token with that Account ID. Copy both again from the Workers AI page (Use REST API).";
        return null;
      }
      case "elevenlabs": {
        const r = await fetch("https://api.elevenlabs.io/v1/user", { headers: { "xi-api-key": key } });
        if (r.ok) return null;
        const text = await r.text();
        if (r.status === 401 && text.includes("missing_permissions")) return null;
        return "ElevenLabs did not accept this key. Check that you copied all of it.";
      }
      case "pexels": {
        const r = await fetch("https://api.pexels.com/v1/search?query=nature&per_page=1", { headers: { Authorization: key } });
        return r.ok ? null : "Pexels did not accept this key. Check that you copied all of it.";
      }
      case "unsplash": {
        const r = await fetch("https://api.unsplash.com/search/photos?query=nature&per_page=1", { headers: { Authorization: `Client-ID ${key}` } });
        return r.ok ? null : "Unsplash did not accept this key. Use the Access Key (not the Secret key).";
      }
      case "pixabay": {
        const r = await fetch(`https://pixabay.com/api/videos/?key=${encodeURIComponent(key)}&q=nature&per_page=3`);
        return r.ok ? null : "Pixabay did not accept this key. Check that you copied all of it.";
      }
      case "replicate": {
        const r = await fetch("https://api.replicate.com/v1/account", { headers: { Authorization: `Bearer ${key}` } });
        return r.ok ? null : "Replicate did not accept this token. Check that you copied all of it.";
      }
      case "fal":
        return key.length >= 20 ? null : "That key looks too short. Copy the full key from fal.ai.";
      default:
        return null; // edge, images: nothing to check
    }
  } catch {
    return "Could not reach the provider to check this key. Try again in a moment.";
  }
}
