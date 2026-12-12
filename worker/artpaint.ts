// Paints one picture with the person's Drawing AI (Cloudflare FLUX.1-schnell, or any OpenAI-style image API).
// Used by "drawn" videos so every scene is a real painted picture instead of a few coloured shapes.
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type ArtCfg =
  | { kind: "cloudflare"; account: string; key: string }
  | { kind: "api"; baseUrl: string; model: string; key: string }
  | { kind: "hf"; key: string }
  | { kind: "horde" };

export async function paintArt(cfg: ArtCfg, prompt: string): Promise<Buffer> {
  if (cfg.kind === "horde") {
    const { hordeImage } = await import("./providers");
    return hordeImage(prompt.slice(0, 900), false);
  }
  if (cfg.kind === "hf") {
    let last = "";
    for (const url of ["https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell", "https://api-inference.huggingface.co/models/black-forest-labs/FLUX.1-schnell"]) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { Authorization: `Bearer ${cfg.key}`, "Content-Type": "application/json", Accept: "image/png" },
          body: JSON.stringify({ inputs: prompt.slice(0, 1500), parameters: { width: 768, height: 1024, num_inference_steps: 4 } }),
          signal: AbortSignal.timeout(90000),
        });
        if (res.ok && (res.headers.get("content-type") ?? "").startsWith("image/")) return Buffer.from(await res.arrayBuffer());
        if (res.status === 402 || res.status === 429) throw new Error("Your free Hugging Face pictures for this month are used up");
        last = `${res.status}`;
      } catch (e) {
        if (e instanceof Error && /used up/.test(e.message)) throw e;
        last = e instanceof Error ? e.message : "error";
      }
    }
    throw new Error(`Hugging Face could not paint it (${last})`);
  }
  if (cfg.kind === "cloudflare") {
    const url = `https://api.cloudflare.com/client/v4/accounts/${cfg.account}/ai/run/@cf/black-forest-labs/flux-1-schnell`;
    let last = "";
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { Authorization: `Bearer ${cfg.key}`, "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: prompt.slice(0, 2000), steps: 4 }),
          signal: AbortSignal.timeout(60000),
        });
        const type = res.headers.get("content-type") ?? "";
        if (res.ok && type.startsWith("image/")) return Buffer.from(await res.arrayBuffer());
        const body = (await res.json().catch(() => null)) as { result?: { image?: string } | null; errors?: { code?: number; message?: string }[] } | null;
        const b64 = body?.result?.image;
        if (res.ok && typeof b64 === "string" && b64.length > 100) return Buffer.from(b64.replace(/^data:[^,]+,/, ""), "base64");
        last = `${res.status} ${(body?.errors ?? []).map((e) => `${e.code ?? ""} ${e.message ?? ""}`).join(" | ")}`.slice(0, 200);
        if (/4006|neurons|daily free/i.test(last)) throw new Error("Your free Cloudflare pictures for today are used up");
        if (res.status === 400 || res.status === 401 || res.status === 403) break;
      } catch (e) {
        last = e instanceof Error ? e.message : "error";
        if (/used up/.test(last)) throw e;
      }
      await sleep(2000 * (attempt + 1));
    }
    throw new Error(`Cloudflare could not paint it (${last})`);
  }
  const res = await fetch(`${cfg.baseUrl}/images/generations`, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.key}`, "Content-Type": "application/json" },
    body: JSON.stringify(/together/i.test(cfg.baseUrl) ? { model: cfg.model, prompt: prompt.slice(0, 1500), n: 1, width: 768, height: 1024, steps: 4 } : { model: cfg.model, prompt: prompt.slice(0, 1500), n: 1 }),
    signal: AbortSignal.timeout(90000),
  });
  if (res.status === 429 || res.status === 402) throw new Error("Your free pictures from this painter for today are used up");
  if (!res.ok) throw new Error(`The image provider said ${res.status}`);
  const data = (await res.json().catch(() => null)) as { data?: { b64_json?: string; url?: string }[] } | null;
  const item = data?.data?.[0];
  if (item?.b64_json) return Buffer.from(item.b64_json, "base64");
  if (item?.url) {
    const r = await fetch(item.url, { signal: AbortSignal.timeout(30000) });
    if (r.ok) return Buffer.from(await r.arrayBuffer());
  }
  throw new Error("The image provider sent back no picture");
}
