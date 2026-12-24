// Where every separately uploaded body part goes. Pure functions on RGBA pixels, shared by the browser preview and the video worker,
// so the picture the person sees on the Character tab is exactly what the video uses.
//
// With the full character picture: each part is found inside it (masked colour matching, a few scales, coarse to fine).
// Without it, or for a part that cannot be found: the part is attached where a body part normally goes (head on the chest, arms at the
// shoulders, hands at the ends of the arms, legs under the chest).

export type Img = { w: number; h: number; px: Uint8ClampedArray | Uint8Array }; // straight (not premultiplied) RGBA
export const PART_KEYS = ["head", "body", "arm_l", "arm_r", "hand_l", "hand_r", "legs"] as const;
export type PartKey = (typeof PART_KEYS)[number];
export type Place = { key: PartKey; x: number; y: number; w: number; h: number; flip: boolean; found: boolean }; // top-left and size on the canvas
export type Layout = {
  w: number; h: number;
  places: Place[]; // back to front
  neck: { x: number; y: number } | null; // the head turns around this point
  shoulders: { side: -1 | 1; x: number; y: number; tipX: number; tipY: number; keys: PartKey[] }[]; // side 1 = right of the picture
  matched: number; // how many parts were found in the full picture
};

export const flipImg = (a: Img): Img => {
  const px = new Uint8ClampedArray(a.w * a.h * 4);
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
    const s = (y * a.w + x) * 4, d = (y * a.w + (a.w - 1 - x)) * 4;
    px[d] = a.px[s]; px[d + 1] = a.px[s + 1]; px[d + 2] = a.px[s + 2]; px[d + 3] = a.px[s + 3];
  }
  return { w: a.w, h: a.h, px };
};

// Area average on premultiplied colour, so see-through edges do not leak colour.
export function resizeImg(a: Img, nw: number, nh: number): Img {
  nw = Math.max(1, Math.round(nw)); nh = Math.max(1, Math.round(nh));
  if (nw === a.w && nh === a.h) return a;
  const px = new Uint8ClampedArray(nw * nh * 4);
  const sx = a.w / nw, sy = a.h / nh;
  for (let y = 0; y < nh; y++) {
    const y0 = y * sy, y1 = Math.min(a.h, (y + 1) * sy);
    for (let x = 0; x < nw; x++) {
      const x0 = x * sx, x1 = Math.min(a.w, (x + 1) * sx);
      let r = 0, g = 0, b = 0, al = 0, wt = 0;
      for (let yy = Math.floor(y0); yy < Math.ceil(y1); yy++) {
        const wy = Math.min(yy + 1, y1) - Math.max(yy, y0);
        for (let xx = Math.floor(x0); xx < Math.ceil(x1); xx++) {
          const w = wy * (Math.min(xx + 1, x1) - Math.max(xx, x0));
          const p = (yy * a.w + xx) * 4, A = a.px[p + 3];
          r += a.px[p] * A * w; g += a.px[p + 1] * A * w; b += a.px[p + 2] * A * w; al += A * w; wt += w;
        }
      }
      const q = (y * nw + x) * 4;
      if (al > 0) { px[q] = r / al; px[q + 1] = g / al; px[q + 2] = b / al; }
      px[q + 3] = wt > 0 ? al / wt : 0;
    }
  }
  return { w: nw, h: nh, px };
}

const overGray = (a: Img): Uint8Array => {
  const out = new Uint8Array(a.w * a.h * 3);
  for (let i = 0, p = 0; i < a.w * a.h; i++, p += 4) {
    const al = a.px[p + 3] / 255;
    out[i * 3] = a.px[p] * al + 128 * (1 - al); out[i * 3 + 1] = a.px[p + 1] * al + 128 * (1 - al); out[i * 3 + 2] = a.px[p + 2] * al + 128 * (1 - al);
  }
  return out;
};

type Rect = { x0: number; x1: number; y0: number; y1: number };
type Placed = { img: Img; p: Place };

// Pixels (at working size `sc`) that other, already placed parts cover in the full picture. A piece under them is not judged there.
function coverMask(mw: number, mh: number, sc: number, placed: Placed[]): Uint8Array {
  const m = new Uint8Array(mw * mh);
  for (const { img, p } of placed) {
    const r = resizeImg(p.flip ? flipImg(img) : img, p.w * sc, p.h * sc);
    const ox = Math.round(p.x * sc), oy = Math.round(p.y * sc);
    for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
      const X = ox + x, Y = oy + y;
      if (X >= 0 && Y >= 0 && X < mw && Y < mh && r.px[(y * r.w + x) * 4 + 3] >= 128) m[Y * mw + X] = 1;
    }
  }
  return m;
}

// Best place of `tpl` (already at the model's working size) inside the model, comparing the part's outline and inside.
function searchAt(mc: Uint8Array, mw: number, mh: number, tpl: Img, rect?: Rect, cover?: Uint8Array, priorCx?: number): { x: number; y: number; d: number } | null {
  // Samples: the outline of the part (solid pixels next to see-through ones) and some of its inside. Outline pixels are what tells the
  // right size apart from a smaller copy that would also fit inside the same colour.
  const samples: number[] = [];
  const edge: number[] = [], inner: number[] = [];
  const A = (x: number, y: number) => (x < 0 || y < 0 || x >= tpl.w || y >= tpl.h ? 0 : tpl.px[(y * tpl.w + x) * 4 + 3]);
  for (let y = 0; y < tpl.h; y++) for (let x = 0; x < tpl.w; x++) {
    if (A(x, y) < 230) continue;
    const i = y * tpl.w + x;
    if (A(x - 2, y) < 128 || A(x + 2, y) < 128 || A(x, y - 2) < 128 || A(x, y + 2) < 128) edge.push(i); else inner.push(i);
  }
  if (edge.length + inner.length < 6) return null;
  const pick = (list: number[], want: number) => {
    const st = Math.max(1, Math.floor(list.length / want));
    for (let k = 0; k < list.length; k += st) { const i = list[k]; samples.push(i % tpl.w, Math.floor(i / tpl.w), tpl.px[i * 4], tpl.px[i * 4 + 1], tpl.px[i * 4 + 2]); }
  };
  pick(edge, 300); pick(inner, 200);
  const n = samples.length / 5;
  const xa = Math.max(0, rect?.x0 ?? 0), xb = Math.min(mw - tpl.w, rect?.x1 ?? mw - tpl.w);
  const ya = Math.max(0, rect?.y0 ?? 0), yb = Math.min(mh - tpl.h, rect?.y1 ?? mh - tpl.h);
  let best = Infinity, bx = -1, by = -1;
  for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
    let d = 0, used = 0;
    for (let s = 0; s < samples.length; s += 5) {
      const q = (y + samples[s + 1]) * mw + x + samples[s];
      if (cover && cover[q]) continue;
      used++;
      const p = q * 3;
      d += Math.min(380, Math.abs(mc[p] - samples[s + 2]) + Math.abs(mc[p + 1] - samples[s + 3]) + Math.abs(mc[p + 2] - samples[s + 4])); // one covered pixel must not ruin a good match
    }
    let m = used ? d / (used * 765) + 0.3 * (1 - used / n) : 1;
    if (priorCx !== undefined) m += (0.04 * Math.abs(x + tpl.w / 2 - priorCx)) / tpl.w; // frontal characters: chest and legs sit under the head
    if (m < best) { best = m; bx = x; by = y; }
  }
  return bx < 0 ? null : { x: bx, y: by, d: best };
}

type Found = { x: number; y: number; w: number; h: number; k: number; d: number; flip: boolean };
const ACCEPT_KNOWN_SIZE = 0.24;
const ACCEPT = 0.07; // average colour difference (0-1) of the part's solid pixels that still counts as "found"

// `k` is the size of the part in the model's pixels divided by its own pixels. `kHint` narrows the scales to try.
function findPart(model: Img, part: Img, flip: boolean, kHint: number | null, region?: Rect, placed?: Placed[], priorCx?: number): Found | null {
  const tp = flip ? flipImg(part) : part;
  const coarseH = Math.min(model.h, 150);
  const s0 = coarseH / model.h;
  const m0 = resizeImg(model, model.w * s0, coarseH), mc0 = overGray(m0);
  const cv0 = placed && placed.length ? coverMask(m0.w, m0.h, s0, placed) : undefined;
  const ks = kHint ? [kHint] : [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.25, 1.4, 1.6, 1.8, 2.1];
  let best: { x: number; y: number; k: number; d: number } | null = null;
  for (const k of ks) {
    const tw = tp.w * k * s0, th = tp.h * k * s0;
    if (tw < 5 || th < 5 || tw > m0.w || th > m0.h) continue;
    const t = resizeImg(tp, tw, th);
    const r = region ? { x0: Math.floor(region.x0 * s0) - 2, x1: Math.ceil(region.x1 * s0) + 2, y0: Math.floor(region.y0 * s0) - 2, y1: Math.ceil(region.y1 * s0) + 2 } : undefined;
    const h = searchAt(mc0, m0.w, m0.h, t, r, cv0, priorCx === undefined ? undefined : priorCx * s0);
    if (h) { h.d += 0.004 * Math.abs(Math.log(k)); if (!best || h.d < best.d) best = { ...h, k }; }
  }
  if (!best) return null;
  // refine at a bigger working size around the coarse answer
  const fineH = Math.min(model.h, 520);
  if (fineH > coarseH * 1.4) {
    const s1 = fineH / model.h;
    const m1 = resizeImg(model, model.w * s1, fineH), mc1 = overGray(m1);
    const cv1 = placed && placed.length ? coverMask(m1.w, m1.h, s1, placed) : undefined;
    let fine: { x: number; y: number; k: number; d: number } | null = null;
    const ratio = s1 / s0;
    for (const kk of kHint ? [best.k] : [best.k * 0.96, best.k, best.k * 1.04]) {
      const tw = tp.w * kk * s1, th = tp.h * kk * s1;
      if (tw < 4 || th < 4 || tw > m1.w || th > m1.h) continue;
      const t = resizeImg(tp, tw, th);
      const cx = best.x * ratio, cy = best.y * ratio, pad = Math.ceil(ratio * 3) + 3;
      const h = searchAt(mc1, m1.w, m1.h, t, { x0: cx - pad, x1: cx + pad, y0: cy - pad, y1: cy + pad }, cv1, priorCx === undefined ? undefined : priorCx * s1);
      if (h && (!fine || h.d < fine.d)) fine = { ...h, k: kk };
    }
    if (fine) return { x: fine.x / s1, y: fine.y / s1, w: tp.w * fine.k, h: tp.h * fine.k, k: fine.k, d: fine.d, flip };
  }
  return { x: best.x / s0, y: best.y / s0, w: tp.w * best.k, h: tp.h * best.k, k: best.k, d: best.d, flip };
}

export type PartImgs = Partial<Record<PartKey, Img>>;

// Anatomy rules for a part that has no place yet. `body` is where the chest is; k is the part scale.
function attachRules(parts: PartImgs, k: number, got: Partial<Record<PartKey, Place>>): Place[] {
  const out: Place[] = [];
  const has = (key: PartKey) => got[key];
  const sz = (key: PartKey) => ({ w: parts[key]!.w * k, h: parts[key]!.h * k });
  const body = got.body!;
  const bcx = body.x + body.w / 2;
  const put = (key: PartKey, x: number, y: number, flip = false) => { got[key] = { key, x, y, ...sz(key), flip, found: false }; out.push(got[key]!); };
  if (!has("head") && parts.head) { const s = sz("head"); put("head", bcx - s.w / 2, body.y - s.h * 0.92); }
  for (const side of ["l", "r"] as const) {
    const key = `arm_${side}` as PartKey, other = `arm_${side === "l" ? "r" : "l"}` as PartKey;
    if (!has(key)) {
      const src = parts[key] ? key : parts[other] ? other : null;
      if (src) {
        const s = { w: parts[src]!.w * k, h: parts[src]!.h * k };
        const left = side === "l";
        // the arm hangs just outside the chest edge, its top a little below the top of the chest
        const x = left ? body.x - s.w * 0.6 : body.x + body.w - s.w * 0.4;
        got[key] = { key, x, y: body.y + body.h * 0.04, ...s, flip: src !== key, found: false };
        out.push(got[key]!);
      }
    }
    const hk = `hand_${side}` as PartKey, ho = `hand_${side === "l" ? "r" : "l"}` as PartKey;
    const arm = got[key];
    if (!has(hk) && arm) {
      const src = parts[hk] ? hk : parts[ho] ? ho : null;
      if (src) {
        const s = { w: parts[src]!.w * k, h: parts[src]!.h * k };
        got[hk] = { key: hk, x: arm.x + arm.w / 2 - s.w / 2, y: arm.y + arm.h - s.h * 0.22, ...s, flip: src !== hk, found: false };
        out.push(got[hk]!);
      }
    }
  }
  if (!has("legs") && parts.legs) { const s = sz("legs"); put("legs", bcx - s.w / 2, body.y + body.h - s.h * 0.08); }
  return out;
}

const DRAW: PartKey[] = ["legs", "body", "arm_l", "arm_r", "hand_l", "hand_r", "head"];

export function layoutParts(parts: PartImgs, model: Img | null): Layout {
  let got: Partial<Record<PartKey, Place>> = {};
  let matched = 0;
  let canvas: { w: number; h: number } | null = null;
  let k = 1;

  if (model && parts.body) {
    const placedList = (): Placed[] => PART_KEYS.filter((key) => got[key] && parts[key]).map((key) => ({ img: parts[key]!, p: got[key]! }));
    const tryFind = (key: PartKey, flip: boolean, hint: number | null, region?: Rect, prior?: number, srcKey: PartKey = key) => {
      const src = parts[srcKey] ?? null;
      if (!src) return null;
      // parts are normally cut from the same picture, so they share the size of the head; at that size a piece that is partly covered
      // (the chest under an arm) still has its best place. When the size is not known, only a clean match counts.
      const cov = hint ? placedList() : undefined;
      const f = findPart(model, src, flip, hint, region, cov, prior);
      if (f && f.d <= (hint ? ACCEPT_KNOWN_SIZE : ACCEPT)) return f;
      const g = hint ? findPart(model, src, flip, null, region, undefined, prior) : null;
      return g && g.d <= ACCEPT ? g : null;
    };
    const toPlace = (key: PartKey, f: Found): Place => ({ key, x: f.x, y: f.y, w: f.w, h: f.h, flip: f.flip, found: true });
    // The head is on top of everything, so nothing covers it: it tells the size of the parts and where the middle is.
    const fh = parts.head ? tryFind("head", false, null) : null;
    let fb: Found | null = null;
    if (!fh) fb = tryFind("body", false, null);
    if (fh || fb) {
      if (fh) { got.head = toPlace("head", fh); matched++; }
      if (fb) { got.body = toPlace("body", fb); matched++; }
      k = fh ? fh.k : fb!.k;
      const midX = fh ? fh.x + fh.w / 2 : fb!.x + fb!.w / 2;
      for (const side of ["l", "r"] as const) {
        const key = `arm_${side}` as PartKey, other = `arm_${side === "l" ? "r" : "l"}` as PartKey;
        const half = side === "l" ? { x0: 0, x1: Math.round(midX), y0: 0, y1: model.h } : { x0: Math.round(midX), x1: model.w, y0: 0, y1: model.h };
        const f = parts[key] ? tryFind(key, false, k, half) : parts[other] ? tryFind(key, true, k, half, undefined, other) : null;
        if (f) { got[key] = toPlace(key, f); matched++; }
      }
      for (const side of ["l", "r"] as const) {
        const key = `hand_${side}` as PartKey, other = `hand_${side === "l" ? "r" : "l"}` as PartKey;
        const arm = got[`arm_${side}` as PartKey];
        const region: Rect | undefined = arm ? { x0: arm.x - arm.w, x1: arm.x + arm.w * 2, y0: arm.y + arm.h * 0.4, y1: arm.y + arm.h * 1.6 } : undefined;
        const f = parts[key] ? tryFind(key, false, k, region) : parts[other] ? tryFind(key, true, k, region, undefined, other) : null;
        if (f) { got[key] = toPlace(key, f); matched++; }
      }
      if (!fb) { const f = tryFind("body", false, k, undefined, midX); if (f) { got.body = toPlace("body", f); matched++; } }
      if (got.body && parts.legs) { const f = tryFind("legs", false, k, undefined, midX); if (f) { got.legs = toPlace("legs", f); matched++; } }
      canvas = { w: model.w, h: model.h };
    }
  }

  // A match must make anatomical sense, or it is a false match (for example when the full picture is not the same drawing as the pieces):
  // the head is above the chest, the legs below it, the arms beside it. A piece that breaks that goes back to the normal attach rules.
  if (got.body) {
    const mid = (q: Place) => q.y + q.h / 2;
    const b = got.body;
    if (got.head && mid(got.head) >= mid(b)) got = {}; // the head under the chest: the picture is not trusted at all
    else {
      if (got.legs && mid(got.legs) <= b.y + b.h * 0.6) delete got.legs;
      for (const side of ["l", "r"] as const) {
        const a = got[`arm_${side}` as PartKey];
        if (a && (mid(a) < b.y - b.h * 0.3 || mid(a) > b.y + b.h * 1.4)) { delete got[`arm_${side}` as PartKey]; delete got[`hand_${side}` as PartKey]; }
      }
      for (const side of ["l", "r"] as const) {
        const hnd = got[`hand_${side}` as PartKey];
        if (hnd && !got[`arm_${side}` as PartKey]) delete got[`hand_${side}` as PartKey];
      }
    }
  }

  if (!got.body) {
    // no picture to compare with (or the chest was not found): everything is attached by the anatomy rules
    got = {};
    if (parts.body) { got.body = { key: "body", x: 0, y: 0, w: parts.body.w, h: parts.body.h, flip: false, found: false }; k = 1; }
    else if (parts.head) { got.body = { key: "body", x: 0, y: parts.head.h * 0.9, w: parts.head.w * 1.1, h: parts.head.h * 1.1, flip: false, found: false }; }
    canvas = null; matched = 0;
  }
  if (got.body) attachRules(parts, k, got);

  const places = DRAW.map((key) => got[key]).filter((p): p is Place => Boolean(p));
  // when nothing was matched, the canvas is the box around the assembled parts
  let ox = 0, oy = 0, W = canvas?.w ?? 0, H = canvas?.h ?? 0;
  if (!canvas) {
    const pad = 8;
    const x0 = Math.min(...places.map((p) => p.x)), y0 = Math.min(...places.map((p) => p.y));
    const x1 = Math.max(...places.map((p) => p.x + p.w)), y1 = Math.max(...places.map((p) => p.y + p.h));
    ox = pad - x0; oy = pad - y0; W = Math.ceil(x1 - x0 + pad * 2); H = Math.ceil(y1 - y0 + pad * 2);
  }
  const final = places.map((p) => ({ ...p, x: p.x + ox, y: p.y + oy }));
  const by = (key: PartKey) => final.find((p) => p.key === key);
  const head = by("head");
  const neck = head ? { x: head.x + head.w / 2, y: head.y + head.h * 0.94 } : null;
  const shoulders: Layout["shoulders"] = [];
  for (const side of ["l", "r"] as const) {
    const arm = by(`arm_${side}` as PartKey);
    if (!arm) continue;
    const hand = by(`hand_${side}` as PartKey);
    const sx = arm.x + arm.w / 2, sy = arm.y + Math.min(arm.h * 0.12, arm.w * 0.5);
    const tipX = hand ? hand.x + hand.w / 2 : arm.x + arm.w / 2, tipY = hand ? hand.y + hand.h * 0.7 : arm.y + arm.h * 0.95;
    const body = by("body");
    const cx = body ? body.x + body.w / 2 : W / 2;
    shoulders.push({ side: sx >= cx ? 1 : -1, x: sx, y: sy, tipX, tipY, keys: hand ? [arm.key, hand.key] : [arm.key] });
  }
  return { w: W, h: H, places: final, neck, shoulders, matched };
}
