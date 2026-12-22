// A free GPU for real picture-to-video: Kaggle gives every free account about 30 hours of GPU a week. The worker sends the painted pictures of a
// video to a private Kaggle notebook, which runs an open image-to-video model (Stable Video Diffusion) and returns one clip per picture.
// Switched on only when the worker has KAGGLE_USERNAME and KAGGLE_KEY (GitHub secrets). Any failure just leaves the normal animation in place.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

const sh = promisify(execFile);
const API = "https://www.kaggle.com/api/v1";
export type KaggleCreds = { token?: string; username?: string; key?: string };
const idOf = (c: KaggleCreds) => c.token ?? c.username ?? "";
// switched off per account after a failure that will repeat (wrong key, GPU or phone check missing, model terms not accepted)
const off = new Set<string>();

export const kaggleOn = (c?: KaggleCreds): boolean => Boolean(c && (c.token || (c.username && c.key))) && !off.has(idOf(c));

const auth = (c: KaggleCreds) => (c.token ? `Bearer ${c.token}` : `Basic ${Buffer.from(`${c.username}:${c.key}`).toString("base64")}`);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function api(c: KaggleCreds, path: string, init: RequestInit = {}): Promise<{ ok: boolean; status: number; json: Record<string, unknown> }> {
  const r = await fetch(`${API}${path}`, { ...init, headers: { Authorization: auth(c), "Content-Type": "application/json", ...(init.headers ?? {}) }, signal: AbortSignal.timeout(60000) });
  let json: Record<string, unknown> = {};
  try { json = (await r.json()) as Record<string, unknown>; } catch { /* no body */ }
  return { ok: r.ok, status: r.status, json };
}

const script = (items: { i: number; b64: string }[], hf: string, motion: number) => `
import base64, os, subprocess, sys, json, traceback
subprocess.run([sys.executable, "-m", "pip", "install", "-q", "-U", "diffusers", "transformers", "accelerate", "imageio", "imageio-ffmpeg"], check=False)
os.environ["HF_TOKEN"] = ${JSON.stringify(hf)}
import torch
from PIL import Image
import io
from diffusers import StableVideoDiffusionPipeline
from diffusers.utils import export_to_video
ITEMS = ${JSON.stringify(items)}
MODEL = os.environ.get("SVD_MODEL", "stabilityai/stable-video-diffusion-img2vid-xt")
pipe = StableVideoDiffusionPipeline.from_pretrained(MODEL, torch_dtype=torch.float16, variant="fp16", token=os.environ["HF_TOKEN"] or None)
pipe.enable_model_cpu_offload()
os.makedirs("/kaggle/working", exist_ok=True)
for it in ITEMS:
    try:
        img = Image.open(io.BytesIO(base64.b64decode(it["b64"]))).convert("RGB").resize((576, 1024))
        gen = torch.manual_seed(7 + it["i"])
        frames = pipe(img, decode_chunk_size=4, motion_bucket_id=${motion}, noise_aug_strength=0.03, num_frames=25, generator=gen).frames[0]
        export_to_video(frames, "/kaggle/working/clip%d.mp4" % it["i"], fps=8)
        print("done", it["i"], flush=True)
    except Exception:
        traceback.print_exc()
        print("failed", it["i"], flush=True)
`;

/** pics: scene index + picture file. Returns scene index -> clip file for the pictures that worked. */
export async function kaggleAnimate(c: KaggleCreds | undefined, pics: { i: number; file: string }[], hfToken: string, dir: string, maxMin = 30): Promise<Map<number, string>> {
  const got = new Map<number, string>();
  if (!c || !kaggleOn(c) || !pics.length) return got;
  try {
    const sharp = (await import("sharp")).default;
    const items: { i: number; b64: string }[] = [];
    for (const p of pics) items.push({ i: p.i, b64: (await sharp(p.file).resize(576, 1024, { fit: "cover" }).jpeg({ quality: 88 }).toBuffer()).toString("base64") });
    // with only a token the account name is found from the account's own notebooks, when it has any
    let owner = c.username ?? "";
    if (!owner) {
      const mine = await api(c, "/kernels/list?mine=true&pageSize=5").catch(() => null);
      const list = Array.isArray(mine?.json) ? (mine!.json as unknown as { ref?: string; ownerUser?: string }[]) : [];
      owner = list.map((k) => k.ownerUser || String(k.ref ?? "").split("/").filter(Boolean).slice(-2)[0] || "").find(Boolean) ?? "";
    }
    const name = `autotube-clips-${Date.now().toString(36)}`;
    const slug = owner ? `${owner}/${name}` : name;
    const push = await api(c, "/kernels/push", {
      method: "POST",
      body: JSON.stringify({ slug, newTitle: name, text: script(items, hfToken, Number(process.env.KAGGLE_MOTION) || 140), language: "python", kernelType: "script", isPrivate: true, enableGpu: true, enableInternet: true, datasetDataSources: [], kernelDataSources: [], competitionDataSources: [], categoryIds: [] }),
    });
    if (!push.ok || push.json.error) {
      console.log(`Kaggle video: could not start (${push.status} ${String(push.json.error ?? push.json.message ?? "").slice(0, 160)})`);
      if (push.status === 401 || push.status === 403) off.add(idOf(c));
      return got;
    }
    // the account name comes back in the notebook address (user/slug), so only the token is needed
    const m0 = /([\w.-]+)\/([\w.-]+)\/?$/.exec(String(push.json.ref ?? push.json.url ?? ""));
    const user = c.username ?? m0?.[1] ?? "";
    const nb = m0?.[2] ?? name;
    if (!user) { console.log("Kaggle video: could not tell the account name from Kaggle's answer"); return got; }
    console.log(`Kaggle video: started ${nb} with ${items.length} pictures`);
    const end = Date.now() + maxMin * 60000;
    let state = "";
    while (Date.now() < end) {
      await sleep(30000);
      const st = await api(c, `/kernels/status?userName=${encodeURIComponent(user)}&kernelSlug=${encodeURIComponent(nb)}`).catch(() => null);
      state = String(st?.json?.status ?? "").toLowerCase();
      if (/complete|error|cancel/.test(state)) break;
    }
    if (!/complete/.test(state)) {
      console.log(`Kaggle video: stopped (${state || "no answer"}) ${/error/.test(state) ? "- see the notebook log on Kaggle" : ""}`);
      if (/error/.test(state)) off.add(idOf(c)); // most likely the model terms were not accepted or the account is not phone-verified: do not retry for every video
      return got;
    }
    const out = await api(c, `/kernels/output?userName=${encodeURIComponent(user)}&kernelSlug=${encodeURIComponent(nb)}`);
    const files = (out.json.files as { fileName?: string; url?: string }[] | undefined) ?? [];
    for (const f of files) {
      const m = /clip(\d+)\.mp4$/.exec(f.fileName ?? "");
      if (!m || !f.url) continue;
      const r = await fetch(f.url, { signal: AbortSignal.timeout(120000) });
      if (!r.ok) continue;
      const raw = join(dir, `kg${m[1]}.mp4`), pp = join(dir, `kg${m[1]}.pp.mp4`);
      await writeFile(raw, Buffer.from(await r.arrayBuffer()));
      // forward then backward, so the short clip loops smoothly
      try {
        await sh("ffmpeg", ["-y", "-i", raw, "-an", "-filter_complex", "[0:v]fps=30,split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1[o]", "-map", "[o]", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", pp], { maxBuffer: 1 << 26 });
        got.set(Number(m[1]), pp);
      } catch {
        got.set(Number(m[1]), raw);
      }
    }
    console.log(`Kaggle video: ${got.size} of ${items.length} clips received`);
  } catch (e) {
    console.log(`Kaggle video: skipped (${e instanceof Error ? e.message.slice(0, 120) : "error"})`);
  }
  return got;
}
