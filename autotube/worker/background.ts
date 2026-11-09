import { execFile } from "child_process";
import { writeFile } from "fs/promises";
import { join } from "path";
import { promisify } from "util";

const run = promisify(execFile);

export type BgStyle = "plain" | "gradient" | "dots" | "shapes" | "rays" | "grid";
type RGB = [number, number, number];

const hexToRgb = (hex: string): RGB => {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const luminance = (c: RGB) => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;

// A small seeded random generator so a video always gets the same pattern.
function rng(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Draws a soft decorated background in plain code (no pictures needed) and saves it as a PNG.
export async function makeBackground(dir: string, hex: string, style: BgStyle, W: number, H: number, seed: string): Promise<{ path: string; dark: boolean }> {
  const base = hexToRgb(hex);
  const dark = luminance(base) < 0.5;
  const white: RGB = [255, 255, 255];
  const black: RGB = [0, 0, 0];
  const top = dark ? mix(base, white, 0.14) : mix(base, white, 0.45);
  const bottom = dark ? mix(base, black, 0.4) : mix(base, black, 0.07);
  const accent = dark ? white : black;
  const px = new Float32Array(W * H * 3);

  // Soft vertical gradient with a light glow at the top and a gentle dark edge.
  for (let y = 0; y < H; y++) {
    const ty = y / (H - 1);
    const row = style === "plain" ? base : mix(top, bottom, ty);
    for (let x = 0; x < W; x++) {
      let [r, g, b] = row;
      if (style !== "plain") {
        const dx = (x - W / 2) / (W / 2);
        const dy = (y - H * 0.3) / (H / 2);
        const glow = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy)) * 0.18;
        const edge = Math.pow(Math.max(Math.abs(dx), Math.abs((y - H / 2) / (H / 2))), 3) * 0.06;
        r = r + (255 - r) * glow - r * edge;
        g = g + (255 - g) * glow - g * edge;
        b = b + (255 - b) * glow - b * edge;
      }
      const i = (y * W + x) * 3;
      px[i] = r;
      px[i + 1] = g;
      px[i + 2] = b;
    }
  }

  const blend = (x: number, y: number, c: RGB, a: number) => {
    if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
    const i = (y * W + x) * 3;
    px[i] += (c[0] - px[i]) * a;
    px[i + 1] += (c[1] - px[i + 1]) * a;
    px[i + 2] += (c[2] - px[i + 2]) * a;
  };
  const rand = rng(seed + style);
  const S = Math.min(W, H);

  const disc = (cx: number, cy: number, r: number, c: RGB, a: number, ring = 0) => {
    for (let y = Math.max(0, Math.floor(cy - r - 1)); y <= Math.min(H - 1, Math.ceil(cy + r + 1)); y++) {
      for (let x = Math.max(0, Math.floor(cx - r - 1)); x <= Math.min(W - 1, Math.ceil(cx + r + 1)); x++) {
        const d = Math.hypot(x - cx, y - cy);
        let cover = Math.min(1, Math.max(0, r - d + 0.5));
        if (ring) cover = Math.min(cover, Math.min(1, Math.max(0, d - (r - ring) + 0.5)));
        if (cover > 0) blend(x, y, c, a * cover);
      }
    }
  };
  const roundRect = (cx: number, cy: number, half: number, rad: number, rot: number, c: RGB, a: number) => {
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const ext = Math.ceil(half * 1.5);
    for (let y = Math.max(0, Math.floor(cy - ext)); y <= Math.min(H - 1, Math.ceil(cy + ext)); y++) {
      for (let x = Math.max(0, Math.floor(cx - ext)); x <= Math.min(W - 1, Math.ceil(cx + ext)); x++) {
        const lx = (x - cx) * cos + (y - cy) * sin;
        const ly = -(x - cx) * sin + (y - cy) * cos;
        const qx = Math.abs(lx) - (half - rad);
        const qy = Math.abs(ly) - (half - rad);
        const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad;
        const cover = Math.min(1, Math.max(0, 0.5 - d));
        if (cover > 0) blend(x, y, c, a * cover);
      }
    }
  };

  if (style === "dots") {
    const step = Math.round(S / 18);
    for (let gy = step / 2, row = 0; gy < H + step; gy += step * 0.866, row++) {
      for (let gx = (row % 2) * (step / 2); gx < W + step; gx += step) {
        const r = step * (0.1 + 0.16 * (1 - gy / H));
        disc(gx, gy, r, accent, 0.07);
      }
    }
  } else if (style === "shapes") {
    const n = Math.round((W * H) / 150000) + 8;
    for (let k = 0; k < n; k++) {
      const cx = rand() * W;
      const cy = rand() * H;
      const size = S * (0.05 + rand() * 0.13);
      const light = rand() < 0.55;
      const c = light ? white : accent;
      const a = 0.07 + rand() * 0.1;
      const t = rand();
      if (t < 0.4) disc(cx, cy, size, c, a);
      else if (t < 0.6) disc(cx, cy, size, c, a * 1.4, Math.max(5, size * 0.12));
      else roundRect(cx, cy, size * 0.8, size * 0.25, rand() * Math.PI, c, a);
    }
    // A few small crisp sparkles.
    for (let k = 0; k < 26; k++) disc(rand() * W, rand() * H, 3 + rand() * 5, white, 0.35);
  } else if (style === "rays") {
    const cx = W / 2;
    const cy = H * 0.35;
    const rays = 28;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const ang = Math.atan2(y - cy, x - cx);
        const band = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * rays);
        if (band % 2 === 0) blend(x, y, white, dark ? 0.04 : 0.16);
      }
    }
  } else if (style === "grid") {
    const step = Math.round(S / 14);
    for (let x = 0; x < W; x += step) for (let y = 0; y < H; y++) { blend(x, y, accent, 0.06); blend(x + 1, y, accent, 0.06); }
    for (let y = 0; y < H; y += step) for (let x = 0; x < W; x++) { blend(x, y, accent, 0.06); blend(x, y + 1, accent, 0.06); }
  }

  const header = Buffer.from(`P6\n${W} ${H}\n255\n`);
  const body = Buffer.alloc(W * H * 3);
  for (let i = 0; i < body.length; i++) body[i] = Math.max(0, Math.min(255, Math.round(px[i])));
  const ppm = join(dir, "bg.ppm");
  await writeFile(ppm, Buffer.concat([header, body]));
  const path = join(dir, "bg.png");
  await run("ffmpeg", ["-y", "-i", ppm, path]);
  return { path, dark };
}

// A background photo from the person: fitted to the video, and its brightness is measured so text stays readable.
export async function fitBackgroundPhoto(dir: string, src: string, W: number, H: number): Promise<{ path: string; dark: boolean }> {
  const path = join(dir, "bg.png");
  await run("ffmpeg", ["-y", "-i", src, "-vf", `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},format=rgb24`, "-frames:v", "1", path]);
  const { stdout } = await run("ffmpeg", ["-i", path, "-vf", "scale=1:1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { encoding: "buffer", maxBuffer: 1 << 20 });
  const b = stdout as unknown as Buffer;
  return { path, dark: luminance([b[0], b[1], b[2]]) < 0.5 };
}
