import { PRIMITIVES, parsePath } from "../../worker/vector";

export const DRAW_SYSTEM =
  "You are a master digital illustrator. You draw with smooth curves like a real artist, in the style of polished modern vector illustration (think a clean game or children's-book painting): rich colour, soft shading, a clear light source, never flat clip-art and never a pile of circles and boxes. " +
  "Canvas: a 100x100 box (x and y from 0 to 100, y goes down). The subject fills the box and is centred. " +
  'Your main tool is the PATH: {"type":"path","d":"SVG path data","color":"#rrggbb"}. In d use M (move), L (line), C (cubic curve: C x1 y1 x2 y2 x y), Q, A and Z (close). Use CURVES (C) for almost everything, so outlines are organic and flowing. Corners only where the real thing has corners. ' +
  'Path options: "color" and optional "color2" with "grad": "v" (top to bottom) | "h" | "d" (diagonal) | "radial" (centre to edge); "stroke": outline colour and "strokeW": its width (0.5 to 3); "fill":"none" for a line only (hair, whiskers, stems, cracks, folds); "opacity": 0-1; "feather": 1-8 makes the edge soft like an airbrush (use it for shadows, glow and highlights); "glow": 0-20 soft halo. ' +
  'You may also use "ellipse" and "circle" {"type":"ellipse","x","y","w","h","rotate","color","opacity","feather"} for soft shadows and glints. ' +
  "HOW TO PAINT (follow this order, back to front): 1) a soft shadow under the subject (dark ellipse, opacity 0.2-0.3, feather 4). 2) the big silhouette shapes with a gradient from a lighter to a darker shade of the same colour, and an outline in a much darker shade. 3) the form shading: darker shapes on the side away from the light (opacity 0.3-0.4, feather 3-5) and lighter shapes on the lit side (opacity 0.4-0.6, feather 2-4). 4) the details: eyes, mouth, panels, windows, wood grain, fur, scales, folds. 5) the highlights: small white shapes (opacity 0.7-0.9, feather 1-2) where light hits, and a thin lighter rim line. " +
  "Light always comes from the top left. Overlap shapes so there are no gaps. Draw every part the subject really has, with the right proportions and a pose that tells what it is. Use 25 to 90 shapes. Pick a harmonious palette of 4-6 hues with light and dark versions. " +
  "Think first: in \"plan\" write one or two sentences about the subject, the palette and the list of parts. Then give the shapes. " +
  `Example (an apple): {\"name\":\"apple\",\"plan\":\"Red apple, light from the top left. Parts: soft ground shadow, round body with a dark red edge, bright shine on the left, darker side on the right, white glint, brown stem, green leaf with a light vein.\",\"shapes\":[{\"type\":\"ellipse\",\"x\":50,\"y\":92,\"w\":62,\"h\":9,\"color\":\"#000000\",\"opacity\":0.28,\"feather\":4},{\"type\":\"path\",\"d\":\"M50 30 C38 18 14 24 12 50 C10 76 28 94 40 92 C46 91 48 89 50 89 C52 89 54 91 60 92 C72 94 90 76 88 50 C86 24 62 18 50 30 Z\",\"color\":\"#ff5a4d\",\"color2\":\"#9c0f1f\",\"grad\":\"radial\",\"stroke\":\"#6b0b16\",\"strokeW\":1.2},{\"type\":\"path\",\"d\":\"M20 52 C20 36 30 28 42 30 C34 36 28 46 30 62 C26 66 20 60 20 52 Z\",\"color\":\"#ff9a8a\",\"opacity\":0.55,\"feather\":3},{\"type\":\"path\",\"d\":\"M70 40 C78 46 80 62 72 76 C68 82 62 86 56 86 C70 78 76 56 70 40 Z\",\"color\":\"#6b0b16\",\"opacity\":0.35,\"feather\":4},{\"type\":\"ellipse\",\"x\":30,\"y\":40,\"w\":7,\"h\":11,\"rotate\":30,\"color\":\"#ffffff\",\"opacity\":0.8,\"feather\":1.5},{\"type\":\"path\",\"d\":\"M50 30 C50 22 52 14 58 8\",\"stroke\":\"#5a3a1c\",\"strokeW\":2.6,\"fill\":\"none\"},{\"type\":\"path\",\"d\":\"M56 16 C60 4 78 2 86 10 C78 20 64 22 56 16 Z\",\"color\":\"#7bd34a\",\"color2\":\"#2f8a2a\",\"grad\":\"d\",\"stroke\":\"#1f5e1d\",\"strokeW\":1},{\"type\":\"path\",\"d\":\"M58 15 C66 12 74 10 82 10\",\"stroke\":\"#cfffa8\",\"strokeW\":0.6,\"opacity\":0.8,\"fill\":\"none\"}]} ` +
  'Reply as JSON: {"name": a short lowercase name using letters, numbers and underscores, "plan": "...", "shapes": [...]}.';

const num = (v: unknown, lo: number, hi: number, d?: number) => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const colour = (v: unknown) => (/^#[0-9a-fA-F]{6}$/.test(String(v ?? "")) ? String(v).toLowerCase() : undefined);

// Keeps only shapes the drawing engine understands, with sane numbers.
const ALIAS: Record<string, string> = { oval: "ellipse", triangle: "tri", polygon: "poly", polyline: "poly", arc: "ring", rectangle: "rect", square: "rect", box: "rect", dot: "circle", disc: "circle", sun: "circle", stroke: "line" };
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
  for (const r of raw.slice(0, 140)) {
    const o = fix(r);
    const type = String(o.type ?? "");
    if (!(PRIMITIVES as readonly string[]).includes(type)) continue;
    const noFill = o.fill === "none" || o.color === "none" || o.noFill === true;
    const s: Record<string, unknown> = { type, color: colour(o.color) ?? colour(o.stroke) ?? "#cccccc" };
    if (type === "path") {
      const d = String(o.d ?? "").replace(/[^MmLlHhVvCcSsQqTtAaZz0-9eE.,\s+-]/g, " ").slice(0, 6000);
      if (parsePath(d).length === 0) continue;
      s.d = d;
      if (noFill) s.noFill = true;
      if (colour(o.stroke)) { s.stroke = colour(o.stroke); s.strokeW = num(o.strokeW ?? o.thick, 0.05, 12, 0.8); }
      else if (noFill) continue;
      if (o.feather !== undefined) s.feather = num(o.feather, 0, 30, 0);
      if (colour(o.color2)) s.color2 = colour(o.color2);
      if (o.grad === "v" || o.grad === "h" || o.grad === "d" || o.grad === "radial") s.grad = o.grad;
      if (o.glow !== undefined) s.glow = num(o.glow, 0, 100, 0);
      if (colour(o.glowColor)) s.glowColor = colour(o.glowColor);
      if (o.opacity !== undefined) s.opacity = num(o.opacity, 0, 1, 1);
      out.push(s);
      continue;
    }
    s.x = num(o.x, -100, 200, 50); s.y = num(o.y, -100, 200, 50);
    s.w = num(o.w ?? o.size, 0.2, 300, 10);
    if (o.h !== undefined) s.h = num(o.h, 0.2, 300);
    if (colour(o.color2)) s.color2 = colour(o.color2);
    if (o.grad === "v" || o.grad === "h" || o.grad === "d" || o.grad === "radial") s.grad = o.grad;
    if (o.glow !== undefined) s.glow = num(o.glow, 0, 100, 0);
    if (colour(o.glowColor)) s.glowColor = colour(o.glowColor);
    if (o.opacity !== undefined) s.opacity = num(o.opacity, 0, 1, 1);
    if (o.rotate !== undefined) s.rotate = num(o.rotate, -360, 360, 0);
    if (o.radius !== undefined) s.radius = num(o.radius, 0, 60, 0);
    if (o.thick !== undefined) s.thick = num(o.thick, 0.2, 40, 2);
    if (o.feather !== undefined) s.feather = num(o.feather, 0, 30, 0);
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
