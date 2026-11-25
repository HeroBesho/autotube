// A simple puppet made from ONE full-body picture: the head, one arm and the body are cut into three pieces so the head can nod and tilt
// and the arm can wave or point. The cut points come from the person (tapped once on the Character page) or, for the neck, are guessed.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { layoutParts, flipImg, resizeImg, PART_KEYS, type Img, type PartImgs, type PartKey, type Place } from "./parts-layout";

const run = promisify(execFile);

export type RigInput = { shoulder?: [number, number]; hand?: [number, number]; neck?: [number, number]; armW?: number }; // fractions of the picture (0-1)
// One moving arm (an arm, or an arm with its hand): a square picture centred on the shoulder, turned around its middle.
export type Limb = { file: string; x: number; y: number; r: number; baseAngle: number; side: 1 | -1 };
export type Rig = {
  limbs?: Limb[]; // the arms of a character that was uploaded in separate parts (instead of `arm` and `shoulder`)
  faceHeads?: Record<string, string>; // a head picture for each feeling (same canvas as `head`): the face changes with the emotion
  preview?: string; // a still of the whole assembled character, same canvas as the rig

  w: number; h: number; // the full picture
  body: string; head: string; arm: string | null; // png files, all the same size as the picture except head and arm (see canvas sizes)
  neck: { x: number; y: number; r: number }; // pivot of the head, in picture pixels, and the half size of the head canvas
  shoulder: { x: number; y: number; r: number; baseAngle: number; side: 1 | -1 } | null; // pivot of the arm; baseAngle = direction shoulder->hand, degrees clockwise from "right"
};

export async function readRgba(path: string): Promise<{ w: number; h: number; px: Uint8Array }> {
  const probe = await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0:s=x", path]);
  const [w, h] = probe.stdout.trim().split("x").map(Number);
  const { stdout } = await run("ffmpeg", ["-v", "error", "-i", path, "-f", "rawvideo", "-pix_fmt", "rgba", "-"], { encoding: "buffer", maxBuffer: 1 << 28 });
  return { w, h, px: new Uint8Array(stdout as unknown as Buffer) };
}

export async function writePng(px: Uint8Array, w: number, h: number, out: string): Promise<void> {
  const raw = out + ".raw";
  await writeFile(raw, px);
  await run("ffmpeg", ["-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${w}x${h}`, "-i", raw, out]);
  await rm(raw, { force: true });
}

export async function buildRig(modelPath: string, input: RigInput, dir: string, tag: string): Promise<Rig> {
  const { w, h, px } = await readRgba(modelPath);
  const A = (x: number, y: number) => px[(y * w + x) * 4 + 3];
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && A(x, y) > 40;

  // silhouette width per row, used to guess the neck and the middle of the body
  const rowL = new Int32Array(h).fill(-1), rowR = new Int32Array(h).fill(-1), width = new Float32Array(h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) if (solid(x, y)) { if (rowL[y] < 0) rowL[y] = x; rowR[y] = x; }
    width[y] = rowL[y] < 0 ? 0 : rowR[y] - rowL[y] + 1;
  }
  let top = 0; while (top < h && width[top] === 0) top++;
  let bottom = h - 1; while (bottom > 0 && width[bottom] === 0) bottom--;
  const H = Math.max(1, bottom - top);
  let cxBody = 0, n = 0;
  for (let y = top + Math.round(H * 0.45); y < top + Math.round(H * 0.8); y++) if (width[y]) { cxBody += (rowL[y] + rowR[y]) / 2; n++; }
  cxBody = n ? cxBody / n : w / 2;

  // neck: the person's tap, otherwise the narrowest row between 18% and 40% of the height
  let neckY: number, neckX: number;
  if (input.neck) { neckX = Math.round(input.neck[0] * w); neckY = Math.round(input.neck[1] * h); }
  else {
    let best = Infinity; neckY = top + Math.round(H * 0.3);
    for (let y = top + Math.round(H * 0.18); y <= top + Math.round(H * 0.4); y++) if (width[y] > 0 && width[y] < best - 0.5) { best = width[y]; neckY = y; }
    neckX = Math.round(rowL[neckY] >= 0 ? (rowL[neckY] + rowR[neckY]) / 2 : cxBody);
  }
  neckY = Math.min(h - 2, Math.max(top + 8, neckY));

  // the arm: a strip from the shoulder to the hand
  const armMask = new Uint8Array(w * h);
  let sh: Rig["shoulder"] = null;
  if (input.shoulder && input.hand) {
    const sx = input.shoulder[0] * w, sy = input.shoulder[1] * h, hx = input.hand[0] * w, hy = input.hand[1] * h;
    const L = Math.hypot(hx - sx, hy - sy) || 1;
    const ux = (hx - sx) / L, uy = (hy - sy) / L;
    const r = Math.max(6, ((input.armW ?? 0.075) * H) / 2) * 1.12 + 3;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!solid(x, y)) continue;
      const dx = x - sx, dy = y - sy;
      const along = dx * ux + dy * uy, across = Math.abs(-dx * uy + dy * ux);
      if (along >= -2 && along <= L * 1.12 && across <= r) armMask[y * w + x] = 1;
    }
    sh = { x: sx, y: sy, r: Math.ceil(L * 1.25 + r + 4), baseAngle: (Math.atan2(hy - sy, hx - sx) * 180) / Math.PI, side: hx >= cxBody ? 1 : -1 };
  }

  // Where does the torso end on the arm's side? Measured just below the hand. Arm pixels inside that edge were in front of the torso and get torso colour back; the rest become see-through.
  let armMinY = h, armMaxY = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (armMask[y * w + x]) { armMinY = Math.min(armMinY, y); armMaxY = Math.max(armMaxY, y); }
  let edge = sh ? (sh.side === 1 ? -1 : w + 1) : 0;
  if (sh) {
    const vals: number[] = [];
    for (let y = armMaxY + 6; y <= Math.min(h - 1, armMaxY + 40); y++) {
      let ex = -1;
      if (sh.side === 1) { for (let x = w - 1; x >= 0; x--) if (solid(x, y) && !armMask[y * w + x]) { ex = x; break; } }
      else { for (let x = 0; x < w; x++) if (solid(x, y) && !armMask[y * w + x]) { ex = x; break; } }
      if (ex >= 0) vals.push(ex);
    }
    if (vals.length) { vals.sort((a, b) => a - b); edge = vals[Math.floor(vals.length / 2)]; }
  }
  const luma = (p: number) => 0.3 * px[p] + 0.59 * px[p + 1] + 0.11 * px[p + 2];
  const body = new Uint8Array(px.length), head = new Uint8Array(px.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = (y * w + x) * 4;
    if (y < neckY) { head[p] = px[p]; head[p + 1] = px[p + 1]; head[p + 2] = px[p + 2]; head[p + 3] = px[p + 3]; if (!armMask[y * w + x]) continue; }
    if (armMask[y * w + x]) {
      const insideTorso = sh ? (sh.side === 1 ? x <= edge : x >= edge) : false;
      if (!insideTorso || y < neckY) continue;
      const dir = x < cxBody ? 1 : -1;
      let first = -1, fill = -1;
      for (let k = 1; k < w; k++) {
        const xx = x + dir * k;
        if (xx < 0 || xx >= w) break;
        if (armMask[y * w + xx]) continue;
        const q = (y * w + xx) * 4;
        if (A(xx, y) <= 40) break;
        if (first < 0) first = q;
        if (luma(q) > 70) { fill = q; break; }
      }
      const q = fill >= 0 ? fill : first;
      if (q >= 0) { body[p] = px[q]; body[p + 1] = px[q + 1]; body[p + 2] = px[q + 2]; body[p + 3] = 255; }
      continue;
    }
    if (y >= neckY) { body[p] = px[p]; body[p + 1] = px[p + 1]; body[p + 2] = px[p + 2]; body[p + 3] = px[p + 3]; }
  }
  // arm pieces that sit above the neck line stay with the head's copy; they are removed from it so they are not drawn twice
  for (let y = 0; y < neckY; y++) for (let x = 0; x < w; x++) if (armMask[y * w + x]) head[(y * w + x) * 4 + 3] = 0;

  const files: Rig = { w, h, body: join(dir, `${tag}-body.png`), head: join(dir, `${tag}-head.png`), arm: null, neck: { x: neckX, y: neckY, r: 0 }, shoulder: sh };
  await writePng(body, w, h, files.body);

  // head canvas: square, centred on the neck so rotating the canvas rotates the head around the neck
  const hr = Math.ceil(Math.hypot(Math.max(neckX, w - neckX), neckY - top) + 6);
  const hc = new Uint8Array(hr * 2 * hr * 2 * 4);
  for (let y = 0; y < neckY; y++) for (let x = 0; x < w; x++) {
    const p = (y * w + x) * 4;
    if (!head[p + 3]) continue;
    const X = x - neckX + hr, Y = y - neckY + hr;
    if (X < 0 || Y < 0 || X >= hr * 2 || Y >= hr * 2) continue;
    const q = (Y * hr * 2 + X) * 4;
    hc[q] = head[p]; hc[q + 1] = head[p + 1]; hc[q + 2] = head[p + 2]; hc[q + 3] = head[p + 3];
  }
  await writePng(hc, hr * 2, hr * 2, files.head);
  files.neck.r = hr;

  if (sh) {
    const R = sh.r;
    const ac = new Uint8Array(R * 2 * R * 2 * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!armMask[y * w + x]) continue;
      const p = (y * w + x) * 4;
      const X = Math.round(x - sh.x + R), Y = Math.round(y - sh.y + R);
      if (X < 0 || Y < 0 || X >= R * 2 || Y >= R * 2) continue;
      const q = (Y * R * 2 + X) * 4;
      ac[q] = px[p]; ac[q + 1] = px[p + 1]; ac[q + 2] = px[p + 2]; ac[q + 3] = px[p + 3];
    }
    const armFile = join(dir, `${tag}-arm.png`);
    await writePng(ac, R * 2, R * 2, armFile);
    files.arm = armFile;
  }
  return files;
}


// ------------------------------------------------------------------ a character uploaded as separate parts
function compose(dst: Uint8Array, dw: number, dh: number, src: Img, p: Place, offX: number, offY: number): void {
  const r = resizeImg(p.flip ? flipImg(src) : src, Math.max(1, Math.round(p.w)), Math.max(1, Math.round(p.h)));
  const ox = Math.round(p.x + offX), oy = Math.round(p.y + offY);
  for (let y = 0; y < r.h; y++) {
    const Y = oy + y;
    if (Y < 0 || Y >= dh) continue;
    for (let x = 0; x < r.w; x++) {
      const X = ox + x;
      if (X < 0 || X >= dw) continue;
      const s = (y * r.w + x) * 4, d = (Y * dw + X) * 4;
      const sa = r.px[s + 3] / 255;
      if (sa <= 0) continue;
      const da = dst[d + 3] / 255, oa = sa + da * (1 - sa);
      for (let c = 0; c < 3; c++) dst[d + c] = (r.px[s + c] * sa + dst[d + c] * da * (1 - sa)) / oa;
      dst[d + 3] = oa * 255;
    }
  }
}

// Builds the puppet from the separate pieces (head, chest, arms, hands, legs). Where each piece goes comes from parts-layout (found in the
// full picture when there is one). The head turns around the neck, every arm (with its hand) around its shoulder; the rest stays still.
export async function buildPartsRig(files: Partial<Record<PartKey, string>>, modelFile: string | null, dir: string, tag: string, faces: Record<string, string> = {}): Promise<Rig> {
  const parts: PartImgs = {};
  for (const k of PART_KEYS) {
    const f = files[k];
    if (!f) continue;
    try { const im = await readRgba(f); parts[k] = { w: im.w, h: im.h, px: im.px }; } catch { /* a piece that cannot be read is left out */ }
  }
  if (!parts.body && !parts.head) throw new Error("Upload at least the head and the chest.");
  let model: Img | null = null;
  if (modelFile) { try { const m = await readRgba(modelFile); model = { w: m.w, h: m.h, px: m.px }; } catch { model = null; } }
  const L = layoutParts(parts, model);
  const W = L.w, H = L.h;
  const place = (k: PartKey) => L.places.find((p) => p.key === k);

  // the still part: legs and chest, plus any hand that has no arm to belong to
  const body = new Uint8Array(W * H * 4);
  for (const k of ["legs", "body"] as const) { const p = place(k); if (p && parts[k]) compose(body, W, H, parts[k]!, p, 0, 0); }
  const moving = new Set<PartKey>(L.shoulders.flatMap((s) => s.keys));
  for (const k of ["hand_l", "hand_r"] as const) { const p = place(k); if (p && parts[k] && !moving.has(k)) compose(body, W, H, parts[k]!, p, 0, 0); }
  const bodyFile = join(dir, `${tag}-body.png`);
  await writePng(body, W, H, bodyFile);

  // the head: a square picture centred on the neck, so turning the picture turns the head around the neck
  const neck = L.neck ?? { x: W / 2, y: H * 0.2 };
  const hp = place("head");
  const reach = (p: Place, cx: number, cy: number) => Math.max(...[[p.x, p.y], [p.x + p.w, p.y], [p.x, p.y + p.h], [p.x + p.w, p.y + p.h]].map(([x, y]) => Math.hypot(x - cx, y - cy)));
  const hr = hp ? Math.ceil(reach(hp, neck.x, neck.y)) + 4 : 2;
  const headPx = new Uint8Array(hr * 2 * hr * 2 * 4);
  if (hp && parts.head) compose(headPx, hr * 2, hr * 2, parts.head, hp, hr - neck.x, hr - neck.y);
  const headFile = join(dir, `${tag}-head.png`);
  await writePng(headPx, hr * 2, hr * 2, headFile);

  // one head per feeling: each saved face is fitted into the same place as the normal head, so only the face changes
  const faceHeads: Record<string, string> = {};
  if (hp) {
    for (const [emotion, file] of Object.entries(faces)) {
      try {
        const im = await readRgba(file);
        const px = new Uint8Array(hr * 2 * hr * 2 * 4);
        compose(px, hr * 2, hr * 2, { w: im.w, h: im.h, px: im.px }, hp, hr - neck.x, hr - neck.y);
        const out = join(dir, `${tag}-face-${emotion}.png`);
        await writePng(px, hr * 2, hr * 2, out);
        faceHeads[emotion] = out;
      } catch { /* a face that cannot be read is skipped */ }
    }
  }

  const limbs: Limb[] = [];
  for (let i = 0; i < L.shoulders.length; i++) {
    const sh = L.shoulders[i];
    const ps = sh.keys.map((k) => place(k)).filter((p): p is Place => Boolean(p));
    const R = Math.ceil(Math.max(...ps.map((p) => reach(p, sh.x, sh.y)))) + 4;
    const px = new Uint8Array(R * 2 * R * 2 * 4);
    for (const k of sh.keys) { const p = place(k); if (p && parts[k]) compose(px, R * 2, R * 2, parts[k]!, p, R - sh.x, R - sh.y); }
    const file = join(dir, `${tag}-limb${i}.png`);
    await writePng(px, R * 2, R * 2, file);
    limbs.push({ file, x: sh.x, y: sh.y, r: R, baseAngle: (Math.atan2(sh.tipY - sh.y, sh.tipX - sh.x) * 180) / Math.PI, side: sh.side });
  }

  // a still of everything in place (used for the character's size and as the picture when no full-body model was uploaded)
  const all = new Uint8Array(W * H * 4);
  for (const p of L.places) if (parts[p.key]) compose(all, W, H, parts[p.key]!, p, 0, 0);
  const preview = join(dir, `${tag}-preview.png`);
  await writePng(all, W, H, preview);

  return { w: W, h: H, body: bodyFile, head: headFile, arm: null, neck: { x: neck.x, y: neck.y, r: hr }, shoulder: null, limbs, preview, faceHeads };
}
