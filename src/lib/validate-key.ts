import type { ProviderId } from "@/lib/providers";

// Returns an error message when the provider rejects the key, or null when it looks fine.
export async function validateKey(provider: ProviderId, key: string): Promise<string | null> {
  try {
    switch (provider) {
      case "openai": {
        const r = await fetch("https://api.openai.com/v1/models", {
          headers: { Authorization: `Bearer ${key}` },
        });
        return r.ok ? null : "OpenAI did not accept this key. Check that you copied all of it.";
      }
      case "replicate": {
        const r = await fetch("https://api.replicate.com/v1/account", {
          headers: { Authorization: `Bearer ${key}` },
        });
        return r.ok ? null : "Replicate did not accept this token. Check that you copied all of it.";
      }
      case "elevenlabs": {
        const r = await fetch("https://api.elevenlabs.io/v1/user", { headers: { "xi-api-key": key } });
        if (r.ok) return null;
        // Keys limited to Text to Speech can't read the account, but they are still valid.
        const text = await r.text();
        if (r.status === 401 && text.includes("missing_permissions")) return null;
        return "ElevenLabs did not accept this key. Check that you copied all of it.";
      }
      case "fal": {
        // fal.ai has no cheap check endpoint, so only the shape is verified here.
        return key.length >= 20 ? null : "That key looks too short. Copy the full key from fal.ai.";
      }
      default:
        return "Unknown provider.";
    }
  } catch {
    return "Could not reach the provider to check this key. Try again in a moment.";
  }
}
