// Free picture-to-video AI: sends a drawn scene to a video model that runs on a public Hugging Face Space (free GPU time) and gets a short moving clip back.
// Spaces differ and change, so nothing here is hard-wired to one: the Space describes its own inputs (/gradio_api/info) and the values are filled in by name and type.
// Any failure (no free GPU time left, Space asleep or changed, timeout) just returns null and the scene keeps the normal animation.
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
const sh = promisify(execFile);

const DEFAULT_SPACES = ["Lightricks/LTX-Video-Distilled", "Lightricks/ltx-video-distilled", "multimodalart/wan2-1-fast"];
export const i2vSpaces = (): string[] => (process.env.HF_VIDEO_SPACES ? process.env.HF_VIDEO_SPACES.split(",").map((s) => s.trim()).filter(Boolean) : DEFAULT_SPACES);

type Param = { parameter_name?: string; label?: string; component?: string; type?: { type?: string; description?: string }; python_type?: { type?: string }; parameter_has_default?: boolean; parameter_default?: unknown };
type Endpoint = { parameters?: Param[] };

let off = false; // free GPU time used up this run: stop asking
const dead = new Set<string>();

const isImage = (p: Param) => /image/i.test(p.component ?? "") || /image/i.test(p.label ?? "") && /file/i.test(JSON.stringify(p.type ?? ""));
const isText = (p: Param) => /textbox/i.test(p.component ?? "") || p.type?.type === "string";

const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T> => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error("timeout")), ms); p.then((v) => { clearTimeout(t); res(v); }, (e) => { clearTimeout(t); rej(e); }); });

function findUrl(x: unknown): string | null {
  if (!x) return null;
  if (typeof x === "string") return /^https?:\/\/.+\.(mp4|webm)/i.test(x) ? x : null;
  if (Array.isArray(x)) { for (const v of x) { const u = findUrl(v); if (u) return u; } return null; }
  if (typeof x === "object") {
    const o = x as Record<string, unknown>;
    if (typeof o.url === "string" && /\.(mp4|webm)/i.test(o.url)) return o.url;
    for (const v of Object.values(o)) { const u = findUrl(v); if (u) return u; }
  }
  return null;
}

export async function animatePicture(pic: string, prompt: string, token: string, dir: string, tag: string, sec = 3): Promise<{ file: string; space: string } | null> {
  if (off) return null;
  let mod: typeof import("@gradio/client");
  try { mod = await import("@gradio/client"); } catch { console.log("Picture-to-video skipped: @gradio/client is not installed"); off = true; return null; }
  const img = await readFile(pic);
  for (const space of i2vSpaces()) {
    if (dead.has(space)) continue;
    try {
      const client = await withTimeout(mod.Client.connect(space, { hf_token: token as `hf_${string}` }), 60000);
      const api = (await withTimeout(client.view_api(), 30000)) as { named_endpoints?: Record<string, Endpoint> };
      const eps = Object.entries(api.named_endpoints ?? {}).filter(([, e]) => (e.parameters ?? []).some(isImage));
      eps.sort(([a], [b]) => Number(/image.?to.?video|i2v|generate/i.test(b)) - Number(/image.?to.?video|i2v|generate/i.test(a)));
      let done = false;
      for (const [name, ep] of eps) {
        const args: Record<string, unknown> = {};
        let ok = true, usedText = false, usedImg = false;
        for (const p of ep.parameters ?? []) {
          const key = p.parameter_name ?? "";
          if (!key) { ok = false; break; }
          if (!usedImg && isImage(p)) { args[key] = mod.handle_file(new Blob([new Uint8Array(img)], { type: "image/png" })); usedImg = true; }
          else if (/duration|length|seconds/i.test(`${key} ${p.label ?? ""}`) && typeof p.parameter_default === "number") args[key] = Math.min(Math.max(2, sec), 4);
          else if (!usedText && isText(p) && !/negative/i.test(`${key} ${p.label ?? ""}`)) { args[key] = prompt; usedText = true; }
          else if (p.parameter_has_default) args[key] = p.parameter_default;
          else { ok = false; break; }
        }
        if (!ok || !usedImg) continue;
        console.log(`Picture-to-video: asking ${space} (${name})`);
        const res = await withTimeout(client.predict(name, args), 300000);
        const url = findUrl((res as { data?: unknown }).data);
        if (!url) continue;
        const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
        if (!r.ok) continue;
        const file = join(dir, `${tag}.clip.mp4`);
        await writeFile(file, Buffer.from(await r.arrayBuffer()));
        done = true;
        // forward then backward, so the clip loops smoothly instead of jumping back to the start
        const pp = join(dir, `${tag}.pp.mp4`);
        try {
          await sh("ffmpeg", ["-y", "-i", file, "-an", "-filter_complex", "[0:v]fps=30,split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1[o]", "-map", "[o]", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", pp], { maxBuffer: 1 << 26 });
          return { file: pp, space };
        } catch {
          return { file, space };
        }
      }
      if (!done) dead.add(space);
    } catch (e) {
      const m = String((e as Error)?.message ?? e);
      console.log(`Picture-to-video: ${space} failed (${m.slice(0, 100)})`);
      if (/quota|GPU|exceeded|limit|402|429/i.test(m)) { off = true; return null; }
      dead.add(space);
    }
  }
  return null;
}
