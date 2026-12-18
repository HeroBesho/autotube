// Turns a painted picture of ONE object on a plain white background into a cut-out (transparent background) picture.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { readRgba, writePng } from "./rig";

const run = promisify(execFile);

export type Sticker = { file: string; w: number; h: number; cut?: string };

// The cutting AI (rembg, a free open model that runs on the worker): it finds the object by itself, so it also works on busy backgrounds, white parts inside the object and soft edges.
// If it is not installed or fails, the colour-based cut below is used instead.
let rembgOff = false;
async function aiAlpha(src: string, dir: string, tag: string, w: number, h: number): Promise<Uint8Array | null> {
  if (rembgOff) return null;
  const out = join(dir, `${tag}.cut.png`);
  try {
    await run("rembg", ["i", "-m", process.env.REMBG_MODEL || "isnet-general-use", src, out], { timeout: 180000, maxBuffer: 1 << 24 });
    const r = await readRgba(out);
    if (r.w !== w || r.h !== h) return null;
    const a = new Uint8Array(w * h);
    for (let p = 0; p < a.length; p++) a[p] = r.px[p * 4 + 3];
    return a;
  } catch (e) {
    if ((e as NodeJS.ErrnoException)?.code === "ENOENT") { rembgOff = true; console.log("The cutting AI (rembg) is not installed, using the colour cut"); }
    else console.log(`The cutting AI failed (${String((e as Error)?.message ?? e).slice(0, 80)}), using the colour cut for this picture`);
    return null;
  }
}

export async function makeSticker(buf: Buffer, dir: string, tag: string): Promise<Sticker | null> {
  const raw = join(dir, `${tag}.src`);
  await writeFile(raw, buf);
  let im: { w: number; h: number; px: Uint8Array };
  try {
    im = await readRgba(raw);
  } catch {
    return null;
  }
  const { w, h } = im;
  const px = im.px;
  const N = w * h;

  // the background colour = the most common colour along the border
  const votes = new Map<number, number>();
  const q = (p: number) => ((px[p * 4] >> 4) << 8) | ((px[p * 4 + 1] >> 4) << 4) | (px[p * 4 + 2] >> 4);
  for (let x = 0; x < w; x++) for (const y of [0, h - 1]) votes.set(q(y * w + x), (votes.get(q(y * w + x)) ?? 0) + 1);
  for (let y = 0; y < h; y++) for (const x of [0, w - 1]) votes.set(q(y * w + x), (votes.get(q(y * w + x)) ?? 0) + 1);
  const top = [...votes.entries()].sort((a, b) => b[1] - a[1])[0];
  if (!top) return null;
  const br = ((top[0] >> 8) & 15) * 17, bgc = ((top[0] >> 4) & 15) * 17, bb = (top[0] & 15) * 17;
  const dist = (p: number) => Math.hypot(px[p * 4] - br, px[p * 4 + 1] - bgc, px[p * 4 + 2] - bb);
  const TOL = 42;
  const ai = await aiAlpha(raw, dir, tag, w, h);

  // flood in from the border: only background that touches the edge is removed, so white parts inside the object stay
  const bg = new Uint8Array(N);
  const stack: number[] = [];
  if (ai) for (let p = 0; p < N; p++) bg[p] = ai[p] < 40 ? 1 : 0;
  const push = (p: number) => { if (!bg[p] && dist(p) <= TOL) { bg[p] = 1; stack.push(p); } };
  if (!ai) for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  if (!ai) for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (stack.length) {
    const p = stack.pop()!, x = p % w, y = (p / w) | 0;
    if (x > 0) push(p - 1);
    if (x < w - 1) push(p + 1);
    if (y > 0) push(p - w);
    if (y < h - 1) push(p + w);
  }

  // keep only the biggest connected piece (drops specks)
  const lab = new Int32Array(N);
  let best = 0, bestN = 0, id = 0;
  for (let s = 0; s < N; s++) {
    if (bg[s] || lab[s]) continue;
    id++;
    let n = 0;
    lab[s] = id; stack.push(s);
    while (stack.length) {
      const p = stack.pop()!, x = p % w, y = (p / w) | 0;
      n++;
      for (const t of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) if (t >= 0 && !bg[t] && !lab[t]) { lab[t] = id; stack.push(t); }
    }
    if (n > bestN) { bestN = n; best = id; }
  }
  if (bestN < N * 0.02 || bestN > N * 0.9) return null; // nothing drawn, or the background did not come off

  // alpha, with a soft 1 px edge
  const a = new Uint8Array(N);
  for (let p = 0; p < N; p++) a[p] = !bg[p] && lab[p] === best ? 255 : 0;
  const soft = new Uint8Array(N);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = y * w + x;
    if (a[p] === 0) { soft[p] = 0; continue; }
    if (ai) {
      // halo clean-up: a pixel within 2 px of the removed background that still has the background's colour is leftover fringe, so it goes;
      // the remaining soft edge is tightened (smoothstep) so it does not glow
      let near = false;
      for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const t = yy * w + xx;
        if (a[t] === 0 || bg[t]) { near = true; break; }
      }
      if (near && dist(p) <= TOL * 1.7) { soft[p] = 0; continue; }
      const u = Math.min(1, Math.max(0, (ai[p] - 60) / 150));
      soft[p] = Math.round(255 * u * u * (3 - 2 * u));
      if (soft[p] < 8) soft[p] = 0;
      continue;
    }
    let off = 0;
    for (const t of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) if (t < 0 || a[t] === 0) off++;
    soft[p] = off ? 255 - off * 60 : 255;
  }
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (soft[y * w + x]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < x0) return null;
  const cw = x1 - x0 + 1, chh = y1 - y0 + 1;
  // quality checks: a good cut-out is whole (not cut off at the picture's edge), big enough, not a sliver, and solid (not a ghostly outline)
  let edge = 0;
  for (let x = 0; x < w; x++) { if (soft[x]) edge++; if (soft[(h - 1) * w + x]) edge++; }
  for (let y = 0; y < h; y++) { if (soft[y * w]) edge++; if (soft[y * w + w - 1]) edge++; }
  if (edge > (w + h) * 0.03) return null; // the object touches the edge: it is cut off
  const ratio = cw / chh;
  if (ratio > 5 || ratio < 0.2) return null; // a thin sliver
  if ((cw * chh) / N < 0.05) return null; // tiny
  let solid = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (soft[y * w + x]) solid++;
  if (solid / (cw * chh) < 0.22) return null; // mostly empty inside its box (stringy or ghostly)
  const out = new Uint8Array(cw * chh * 4);
  for (let y = 0; y < chh; y++) for (let x = 0; x < cw; x++) {
    const s = (y + y0) * w + (x + x0), d = (y * cw + x) * 4;
    out[d] = px[s * 4]; out[d + 1] = px[s * 4 + 1]; out[d + 2] = px[s * 4 + 2]; out[d + 3] = soft[s];
  }
  const file = join(dir, `${tag}.png`);
  await writePng(out, cw, chh, file);
  return { file, w: cw, h: chh, cut: ai ? "AI cutter (rembg)" : "colour cut" };
}

// The like and subscribe buttons for the end of every video are drawn by code, so they are always exactly right.
export async function makeOutroSticker(dir: string, tag: string): Promise<Sticker | null> {
  try {
    const sharp = (await import("sharp")).default;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="360" viewBox="0 0 900 360">
<rect x="6" y="40" width="270" height="280" rx="56" fill="#1d6fe8" stroke="#ffffff" stroke-width="12"/>
<path d="M92 270V160h42l44-80c26 0 40 18 34 44l-6 36h64c18 0 30 16 25 33l-22 82c-3 11-13 18-24 18H92z" fill="#ffffff"/>
<rect x="92" y="160" width="36" height="110" fill="#ffffff"/>
<rect x="318" y="40" width="576" height="280" rx="140" fill="#e5141b" stroke="#ffffff" stroke-width="12"/>
<path d="M404 118v124l108-62z" fill="#ffffff"/>
<text x="548" y="196" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-weight="bold" font-size="52" fill="#ffffff" text-anchor="start">SUBSCRIBE</text>
</svg>`;
    const file = join(dir, `${tag}.png`);
    await sharp(Buffer.from(svg)).png().toFile(file);
    return { file, w: 900, h: 360 };
  } catch {
    return null;
  }
}

// Splits a full painted scene into "what stands in front" and the rest, so the two can move at different speeds (depth parallax).
// Returns the path of a PNG with the front part opaque (same size as the picture), or null when there is no useful split.
export async function cutForeground(src: string, dir: string, tag: string): Promise<string | null> {
  if (rembgOff) return null;
  try {
    const im = await readRgba(src);
    const out = join(dir, `${tag}.fg.png`);
    await run("rembg", ["i", "-m", process.env.REMBG_MODEL || "isnet-general-use", src, out], { timeout: 180000, maxBuffer: 1 << 24 });
    const r = await readRgba(out);
    if (r.w !== im.w || r.h !== im.h) return null;
    let on = 0;
    for (let p = 3; p < r.px.length; p += 4) if (r.px[p] > 128) on++;
    const cover = on / (r.w * r.h);
    return cover > 0.04 && cover < 0.7 ? out : null; // nothing found, or almost everything: no depth to show
  } catch (e) {
    if ((e as NodeJS.ErrnoException)?.code === "ENOENT") rembgOff = true;
    return null;
  }
}

// The like-and-subscribe scene gets a backdrop drawn by code (a bright sunburst with confetti dots). A painting AI given "plain gradient" invents random things (a motorcycle...) instead.
export async function makeOutroBackdrop(W: number, H: number): Promise<Buffer | null> {
  try {
    const sharp = (await import("sharp")).default;
    const cx = W / 2, cy = H * 0.42, R = Math.hypot(W, H);
    const rays: string[] = [];
    const n = 20;
    for (let k = 0; k < n; k += 2) {
      const a0 = (k / n) * Math.PI * 2, a1 = ((k + 1) / n) * Math.PI * 2;
      rays.push(`<polygon points="${cx},${cy} ${cx + R * Math.cos(a0)},${cy + R * Math.sin(a0)} ${cx + R * Math.cos(a1)},${cy + R * Math.sin(a1)}" fill="#ffffff" fill-opacity="0.13"/>`);
    }
    const cols = ["#ffd23f", "#3bceac", "#ff6b9d", "#4cc9f0", "#ffffff"];
    const dots: string[] = [];
    for (let k = 0; k < 40; k++) {
      const x = Math.abs(Math.sin(k * 12.9898)) * W, y = Math.abs(Math.sin(k * 78.233)) * H, r = 8 + Math.abs(Math.sin(k * 37.7)) * 18;
      dots.push(`<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${r.toFixed(0)}" fill="${cols[k % cols.length]}" fill-opacity="0.85"/>`);
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><radialGradient id="g" cx="50%" cy="42%" r="75%"><stop offset="0" stop-color="#8e44ff"/><stop offset="1" stop-color="#3a1c9e"/></radialGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/>${rays.join("")}${dots.join("")}</svg>`;
    return await sharp(Buffer.from(svg)).png().toBuffer();
  } catch {
    return null;
  }
}
