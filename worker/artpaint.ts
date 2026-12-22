// Paints one picture with the person's Drawing AI (Cloudflare FLUX.1-schnell, or any OpenAI-style image API).
// Used by "drawn" videos so every scene is a real painted picture instead of a few coloured shapes.
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type ArtCfg =
  | { kind: "cloudflare"; account: string; key: string }
  | { kind: "api"; baseUrl: string; model: string; key: string }
  | { kind: "hf"; key: string }
  | { kind: "horde" }
  | { kind: "kaggle"; creds: import("./kaggle").KaggleCreds; hf: string; dir: string };

export async function paintArt(cfg: ArtCfg, prompt: string): Promise<Buffer> {
  if (cfg.kind === "kaggle") {
    const { kaggleDrawOne } = await import("./kaggle");
    return kaggleDrawOne(cfg.creds, prompt, cfg.hf, cfg.dir);
  }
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
        const c = e instanceof Error ? (e as Error & { cause?: { code?: string; message?: string } }).cause : undefined;
        last = e instanceof Error ? `${e.message}${c ? ` [${c.code ?? c.message ?? ""}]` : ""}` : "error";
      }
    }
    // the direct service did not answer: ask the public FLUX.1-schnell Space instead (the same route the picture-to-video AI uses, which works from the worker)
    try {
      return await spaceImage(prompt, cfg.key);
    } catch (e) {
      if (e instanceof Error && /used up/.test(e.message)) throw e;
      last = `${last}; Space: ${(e instanceof Error ? e.message : typeof e === "object" ? JSON.stringify(e) : String(e)).slice(0, 120)}`;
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

async function spaceImage(prompt: string, token: string): Promise<Buffer> {
  const mod = await import("@gradio/client");
  const client = await Promise.race([mod.Client.connect(process.env.HF_ART_SPACE || "black-forest-labs/FLUX.1-schnell", { hf_token: token as `hf_${string}` }), new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 60000))]);
  const api = (await client.view_api()) as { named_endpoints?: Record<string, { parameters?: { parameter_name?: string; label?: string; component?: string; parameter_has_default?: boolean; parameter_default?: unknown }[] }> };
  const eps = Object.entries(api.named_endpoints ?? {}).filter(([, e]) => (e.parameters ?? []).some((p) => /textbox/i.test(p.component ?? "")) && !(e.parameters ?? []).some((p) => /image/i.test(p.component ?? "")));
  if (!eps.length) throw new Error("no usable endpoint");
  eps.sort(([a], [b]) => Number(/infer|generate/i.test(b)) - Number(/infer|generate/i.test(a)));
  const [name, ep] = eps[0];
  const args: Record<string, unknown> = {};
  let usedText = false;
  for (const p of ep.parameters ?? []) {
    const key = p.parameter_name ?? "";
    const tag = `${key} ${p.label ?? ""}`;
    if (!usedText && /textbox/i.test(p.component ?? "")) { args[key] = prompt.slice(0, 1500); usedText = true; }
    else if (/randomi[sz]e/i.test(tag)) args[key] = true;
    else if (/width/i.test(tag)) args[key] = 768;
    else if (/height/i.test(tag)) args[key] = 1024;
    else if (/step/i.test(tag)) args[key] = 4;
    else if (p.parameter_has_default) args[key] = p.parameter_default;
  }
  let res: { data?: unknown };
  try {
    res = (await Promise.race([client.predict(name, args), new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 180000))])) as { data?: unknown };
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    if (/quota|GPU|exceeded/i.test(m)) throw new Error("Your free Hugging Face pictures for today are used up");
    throw e;
  }
  const find = (x: unknown): string | null => {
    if (!x) return null;
    if (typeof x === "string") return /^https?:\/\/.+\.(png|webp|jpe?g)/i.test(x) ? x : null;
    if (Array.isArray(x)) { for (const v of x) { const u = find(v); if (u) return u; } return null; }
    if (typeof x === "object") { const o = x as Record<string, unknown>; if (typeof o.url === "string" && /\.(png|webp|jpe?g)/i.test(o.url)) return o.url; for (const v of Object.values(o)) { const u = find(v); if (u) return u; } }
    return null;
  };
  const url = find(res.data);
  if (!url) throw new Error("no picture returned");
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`download ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}
