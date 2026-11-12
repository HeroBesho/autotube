// A simple puppet made from ONE full-body picture: the head, one arm and the body are cut into three pieces so the head can nod and tilt
// and the arm can wave or point. The cut points come from the person (tapped once on the Character page) or, for the neck, are guessed.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { writeFile, rm } from "node:fs/promises";
import { join } from "node:path";

const run = promisify(execFile);

export type RigInput = { shoulder?: [number, number]; hand?: [number, number]; neck?: [number, number]; armW?: number }; // fractions of the picture (0-1)
export type Rig = {
  w: number; h: number; // the full picture
  body: string; head: string; arm: string | null; // png files, all the same size as the picture except head and arm (see canvas sizes)
  neck: { x: number; y: number; r: number }; // pivot of the head, in picture pixels, and the half size of the head canvas
  shoulder: { x: number; y: number; r: number; baseAngle: number; side: 1 | -1 } | null; // pivot of the arm; baseAngle = direction shoulder->hand, degrees clockwise from "right"
};

async function readRgba(path: string): Promise<{ w: number; h: number; px: Uint8Array }> {
  const probe = await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0:s=x", path]);
  const [w, h] = probe.stdout.trim().split("x").map(Number);
  const { stdout } = await run("ffmpeg", ["-v", "error", "-i", path, "-f", "rawvideo", "-pix_fmt", "rgba", "-"], { encoding: "buffer", maxBuffer: 1 << 28 });
  return { w, h, px: new Uint8Array(stdout as unknown as Buffer) };
}

async function writePng(px: Uint8Array, w: number, h: number, out: string): Promise<void> {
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

// ---------------------------------------------------------------------------------------------------------------
// Puppet from SEPARATE pictures: the person uploads the head, the chest, an arm (and optionally a hand and legs) as their own PNGs.
// They are assembled here. The head turns about the bottom of the head, the arm about its top end; a second arm is the same arm flipped and kept still.
export type PartFiles = { head: string; body: string; arm?: string | null; hand?: string | null; legs?: string | null };
type Img = { w: number; h: number; px: Uint8Array };

function trim(im: Img): Img {
  let x0 = im.w, y0 = im.h, x1 = -1, y1 = -1;
  for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) if (im.px[(y * im.w + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return { w: 1, h: 1, px: new Uint8Array(4) };
  const w = x1 - x0 + 1, h = y1 - y0 + 1, px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) px.set(im.px.subarray(((y + y0) * im.w + x0) * 4, ((y + y0) * im.w + x0 + w) * 4), y * w * 4);
  return { w, h, px };
}
function flipX(im: Img): Img {
  const px = new Uint8Array(im.px.length);
  for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) px.set(im.px.subarray((y * im.w + x) * 4, (y * im.w + x) * 4 + 4), (y * im.w + (im.w - 1 - x)) * 4);
  return { ...im, px };
}
function scaleTo(im: Img, k: number): Img {
  const w = Math.max(1, Math.round(im.w * k)), h = Math.max(1, Math.round(im.h * k)), px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = Math.min(im.w - 1, Math.floor((x + 0.5) / k)), sy = Math.min(im.h - 1, Math.floor((y + 0.5) / k));
    px.set(im.px.subarray((sy * im.w + sx) * 4, (sy * im.w + sx) * 4 + 4), (y * w + x) * 4);
  }
  return { w, h, px };
}
// puts `src` over `dst` with its top-left corner at (ox, oy)
function over(dst: Img, src: Img, ox: number, oy: number): void {
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
    const X = x + ox, Y = y + oy;
    if (X < 0 || Y < 0 || X >= dst.w || Y >= dst.h) continue;
    const s = (y * src.w + x) * 4, d = (Y * dst.w + X) * 4, a = src.px[s + 3] / 255;
    if (a <= 0) continue;
    const da = dst.px[d + 3] / 255, oa = a + da * (1 - a);
    for (let c = 0; c < 3; c++) dst.px[d + c] = Math.round((src.px[s + c] * a + dst.px[d + c] * da * (1 - a)) / (oa || 1));
    dst.px[d + 3] = Math.round(oa * 255);
  }
}
const blank = (w: number, h: number): Img => ({ w, h, px: new Uint8Array(w * h * 4) });

export async function buildRigFromParts(parts: PartFiles, dir: string, tag: string): Promise<{ rig: Rig; model: string }> {
  const load = async (p?: string | null) => (p ? trim(await readRgba(p)) : null);
  const head0 = (await load(parts.head))!, chest = (await load(parts.body))!;
  let arm = await load(parts.arm), hand = await load(parts.hand);
  const legs = await load(parts.legs);

  // Pictures drawn at very different sizes are brought to a believable size: a head is about 0.8 to 1.2 chest widths wide.
  let head = head0;
  const hk = chest.w / head0.w;
  if (hk < 0.5 || hk > 2) head = scaleTo(head0, Math.min(1.1, Math.max(0.7, (chest.w * 0.95) / head0.w)));
  if (arm && arm.h > chest.h * 1.3) arm = scaleTo(arm, (chest.h * 1.1) / arm.h);
  if (hand && arm && hand.w > arm.w * 2) hand = scaleTo(hand, (arm.w * 1.4) / hand.w);

  // the arm picture is drawn hanging down; the hand is glued to its bottom end
  let armFull: Img | null = null;
  if (arm) {
    const handH = hand ? hand.h : 0;
    const overlap = hand ? Math.round(handH * 0.3) : 0;
    const W = Math.max(arm.w, hand ? hand.w : 0), H = arm.h + handH - overlap;
    armFull = blank(W, H);
    over(armFull, arm, Math.round((W - arm.w) / 2), 0);
    if (hand) over(armFull, hand, Math.round((W - hand.w) / 2), arm.h - overlap);
  }

  // layout (picture pixels): chest on top of legs, head on the chest, the arm on the right shoulder
  const legsH = legs ? legs.h : 0, bodyW = Math.max(chest.w, legs ? legs.w : 0);
  const torsoH = chest.h + legsH - (legs ? Math.round(legs.h * 0.05) : 0);
  const mx = Math.round(Math.max(bodyW, head.w) * 0.35) + (armFull ? armFull.w : 0); // room to the sides for the arm swing
  const top = Math.round(head.h * 0.85) + 6;
  const W = Math.round(Math.max(bodyW, head.w) + mx * 2), cx = Math.round(W / 2);
  const H = top + torsoH + 6;
  const chestX = cx - Math.round(chest.w / 2), chestY = top;
  const bodyLayer = blank(W, H);
  if (legs) over(bodyLayer, legs, cx - Math.round(legs.w / 2), chestY + chest.h - Math.round(legs.h * 0.05));
  over(bodyLayer, chest, chestX, chestY);

  const neckX = cx, neckY = chestY + Math.round(chest.h * 0.05); // head turns about here
  const headX = cx - Math.round(head.w / 2), headY = neckY - head.h + Math.round(head.h * 0.06);

  let sh: Rig["shoulder"] = null;
  const model = blank(W, H);
  const shY = chestY + Math.round(chest.h * 0.16);
  const rightX = chestX + chest.w - Math.round(chest.w * 0.1);
  if (armFull) {
    // the other arm: the same arm, flipped, hanging still behind the chest edge
    const still = flipX(armFull);
    over(bodyLayer, still, chestX + Math.round(chest.w * 0.1) - Math.round(still.w / 2), shY - Math.round(Math.min(still.w, 20) / 2));
  }
  over(model, bodyLayer, 0, 0);
  over(model, head, headX, headY);

  const files: Rig = { w: W, h: H, body: join(dir, `${tag}-body.png`), head: join(dir, `${tag}-head.png`), arm: null, neck: { x: neckX, y: neckY, r: 0 }, shoulder: null };
  await writePng(bodyLayer.px, W, H, files.body);

  // head canvas centred on the neck
  const hr = Math.ceil(Math.hypot(Math.max(headX + head.w - neckX, neckX - headX), neckY - headY) + 6);
  const hc = blank(hr * 2, hr * 2);
  over(hc, head, headX - neckX + hr, headY - neckY + hr);
  await writePng(hc.px, hr * 2, hr * 2, files.head);
  files.neck.r = hr;

  if (armFull) {
    const pivotOff = Math.min(Math.round(armFull.w / 2), Math.round(armFull.h * 0.12));
    const L = armFull.h - pivotOff;
    const R = Math.ceil(L * 1.15 + armFull.w + 8);
    const ac = blank(R * 2, R * 2);
    over(ac, armFull, R - Math.round(armFull.w / 2), R - pivotOff);
    const armFile = join(dir, `${tag}-arm.png`);
    await writePng(ac.px, R * 2, R * 2, armFile);
    files.arm = armFile;
    sh = { x: rightX, y: shY, r: R, baseAngle: 90, side: 1 };
    files.shoulder = sh;
    over(model, { w: R * 2, h: R * 2, px: ac.px }, rightX - R, shY - R);
  }
  const modelFile = join(dir, `${tag}-model.png`);
  await writePng(model.px, W, H, modelFile);
  return { rig: files, model: modelFile };
}
