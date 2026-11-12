import { PRIMITIVES } from "../../worker/vector";

export const DRAW_SYSTEM =
  "You are a vector illustrator. Draw the thing the person asks for as a group of 8 to 40 smooth shapes in a 100x100 box (x and y from 0 to 100, y down; the thing should fill the box, centred). " +
  `Each shape: {"type": one of ${PRIMITIVES.join("|")}, "x","y" (centre), "w","h" (size, same units; a circle uses w only), "color": "#rrggbb", "color2": optional second colour for a gradient, "grad": "v" (top to bottom) or "radial", "glow": 0-30 optional soft glow size, "glowColor", "opacity": 0-1, "rotate": degrees, "radius": rounded corner size for rect, "thick": line or ring thickness, "clip": "top" or "bottom" (a ring with clip is an arc: smiles, eyebrows, rainbows), "pts": [[x,y],...] 3 to 12 corners for poly}. ` +
  "Shapes are drawn in order, so put the background and big parts first and details last. Use rich gradients, highlights (small white ellipses at low opacity), shadows (dark ellipses at low opacity) and a little glow so it looks like a clean modern illustration, never flat and never pixelated. " +
  'Example, a car: [{"type":"rect","x":50,"y":62,"w":96,"h":26,"color":"#e53935","color2":"#a02020","grad":"v","radius":10},{"type":"poly","pts":[[22,50],[34,28],[66,28],[80,50]],"color":"#e53935"},{"type":"poly","pts":[[30,48],[38,32],[62,32],[72,48]],"color":"#bfe8ff"},{"type":"circle","x":24,"y":78,"w":22,"color":"#15151a"},{"type":"circle","x":24,"y":78,"w":10,"color":"#c8c8d0"},{"type":"circle","x":76,"y":78,"w":22,"color":"#15151a"},{"type":"circle","x":76,"y":78,"w":10,"color":"#c8c8d0"}]. ' +
  'Reply as JSON: {"name": a short lowercase name using letters, numbers and underscores, "shapes": [...]}.';

const num = (v: unknown, lo: number, hi: number, d?: number) => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const colour = (v: unknown) => (/^#[0-9a-fA-F]{6}$/.test(String(v ?? "")) ? String(v).toLowerCase() : undefined);

// Keeps only shapes the drawing engine understands, with sane numbers.
const ALIAS: Record<string, string> = { oval: "ellipse", triangle: "tri", polygon: "poly", path: "poly", polyline: "poly", arc: "ring", rectangle: "rect", square: "rect", box: "rect", dot: "circle", disc: "circle", sun: "circle", stroke: "line" };
const fix = (r: unknown): Record<string, unknown> => {
  const o = { ...((r ?? {}) as Record<string, unknown>) };
  const t = String(o.type ?? o.shape ?? o.kind ?? "").toLowerCase();
  o.type = ALIAS[t] ?? t;
  if (o.color === undefined) o.color = o.fill ?? o.colour ?? o.fillColor ?? o.fill_color;
  if (o.x === undefined) o.x = o.cx;
  if (o.y === undefined) o.y = o.cy;
  if (o.w === undefined) o.w = o.width ?? (o.r !== undefined ? Number(o.r) * 2 : o.rx !== undefined ? Number(o.rx) * 2 : o.radius_x);
  if (o.h === undefined) o.h = o.height ?? (o.ry !== undefined ? Number(o.ry) * 2 : undefined);
  if (o.pts === undefined) o.pts = o.points ?? o.corners;
  // a corner list given as "x,y x,y ..." text
  if (typeof o.pts === "string") o.pts = o.pts.trim().split(/\s+/).map((p: string) => p.split(",").map(Number));
  return o;
};

export function cleanShapes(input: unknown): Record<string, unknown>[] {
  const raw = Array.isArray(input) ? input : input && typeof input === "object" && Array.isArray((input as { shapes?: unknown }).shapes) ? (input as { shapes: unknown[] }).shapes : [];
  const out: Record<string, unknown>[] = [];
  for (const r of raw.slice(0, 48)) {
    const o = fix(r);
    const type = String(o.type ?? "");
    if (!(PRIMITIVES as readonly string[]).includes(type)) continue;
    const s: Record<string, unknown> = { type, color: colour(o.color) ?? "#cccccc" };
    s.x = num(o.x, -100, 200, 50); s.y = num(o.y, -100, 200, 50);
    s.w = num(o.w ?? o.size, 0.2, 300, 10);
    if (o.h !== undefined) s.h = num(o.h, 0.2, 300);
    if (colour(o.color2)) s.color2 = colour(o.color2);
    if (o.grad === "v" || o.grad === "radial") s.grad = o.grad;
    if (o.glow !== undefined) s.glow = num(o.glow, 0, 100, 0);
    if (colour(o.glowColor)) s.glowColor = colour(o.glowColor);
    if (o.opacity !== undefined) s.opacity = num(o.opacity, 0, 1, 1);
    if (o.rotate !== undefined) s.rotate = num(o.rotate, -360, 360, 0);
    if (o.radius !== undefined) s.radius = num(o.radius, 0, 60, 0);
    if (o.thick !== undefined) s.thick = num(o.thick, 0.2, 40, 2);
    if (o.clip === "top" || o.clip === "bottom") s.clip = o.clip;
    if (o.pulse !== undefined) s.pulse = num(o.pulse, 0, 1, 0);
    if (type === "poly") {
      const pts = (Array.isArray(o.pts) ? o.pts : []).slice(0, 16).map((q) => (Array.isArray(q) ? [num(q[0], -100, 200, 50), num(q[1], -100, 200, 50)] : null)).filter(Boolean);
      if (pts.length < 3) continue;
      s.pts = pts;
    }
    out.push(s);
  }
  return out;
}

export const cleanName = (v: unknown) => String(v ?? "").toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30);
