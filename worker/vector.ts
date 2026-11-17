// Smooth "drawn by code" pictures: circles, rectangles, stars and friends with soft glow, gradients and light effects,
// plus ready-made pieces (sun, moon, planet, cloud, fire, explosion...), backdrops (city, mountains...) and weather effects.
// Everything is a list of shapes that is drawn for any moment in time, so the same art works as a still picture and as animation.

export type Shape = {
  type: "circle" | "rect" | "ellipse" | "tri" | "star" | "ring" | "ellring" | "line" | "poly" | "path" | "bitmap";
  bmp?: string; // bitmap: the key of a painted picture that was registered with registerBitmap
  flipX?: boolean; // bitmap: mirrored left to right
  x: number; // centre, percent of the width
  y: number; // centre, percent of the height
  w: number; // percent of the width (a circle's diameter)
  h?: number; // percent of the width (defaults to w)
  color: string;
  color2?: string; // gradient end
  grad?: "v" | "h" | "d" | "radial";
  subs?: { pts: [number, number][]; closed: boolean }[]; // path: curves flattened to lines, relative to the centre, percent of the width
  stroke?: string; // path outline colour
  strokeW?: number; // outline width, percent of the width
  feather?: number; // soft edge, percent of the width (airbrushed shading and highlights)
  noFill?: boolean; // path: draw only the outline
  ck?: string; // cache key: the same path at the same size is rasterised once
  glow?: number; // soft halo size, percent of the width
  glowColor?: string;
  opacity?: number;
  fill?: number; // 0 = only the glow is drawn
  rotate?: number; // degrees
  spin?: number; // degrees per second
  pulse?: number; // 0-1: breathes bigger and smaller
  driftX?: number; // percent of the width per second (wraps around)
  driftY?: number;
  bob?: number; // percent up and down
  flicker?: number; // 0-1 random brightness
  points?: number; // star points
  thick?: number; // ring / line thickness, percent of width
  clip?: "top" | "bottom";
  radius?: number; // rounded rect corners, percent of width
  pts?: [number, number][]; // poly points relative to centre, percent of width
  delay?: number; // seconds before it shows
  life?: number; // seconds it stays, loops
};

export type VectorInput = { type: string; [k: string]: unknown };

const NAMED: Record<string, string> = {
  red: "#e52521", blue: "#2a62d9", green: "#2faa3f", yellow: "#ffd600", orange: "#ff8a00", purple: "#8e44ad", pink: "#ff7aa8",
  white: "#ffffff", black: "#101010", gray: "#9a9a9a", grey: "#9a9a9a", brown: "#8b5a2b", cyan: "#2de2e6", teal: "#1abc9c",
  navy: "#14213d", gold: "#ffc300", sky: "#6fb5ff", lime: "#9be000", maroon: "#7b1e1e", beige: "#f1e0c5", silver: "#c0c0c0", dark: "#202028",
};
export function col(v: unknown, d: string): string {
  const s = String(v ?? "").trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(s)) return s;
  if (/^#[0-9a-f]{3}$/.test(s)) return "#" + s.slice(1).split("").map((c) => c + c).join("");
  return NAMED[s] ?? d;
}
const num = (v: unknown, lo: number, hi: number, d: number) => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const rgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mix = (a: string, b: string, t: number) => {
  const [r1, g1, b1] = rgb(a), [r2, g2, b2] = rgb(b);
  const h = (x: number) => Math.round(x).toString(16).padStart(2, "0");
  return `#${h(r1 + (r2 - r1) * t)}${h(g1 + (g2 - g1) * t)}${h(b1 + (b2 - b1) * t)}`;
};
let seedState = 1;
const rnd = () => ((seedState = (Math.imul(seedState, 1664525) + 1013904223) >>> 0) / 4294967296);
const seeded = (n: number) => { seedState = (n >>> 0) || 1; };


// ------------------------------------------------------------------ SVG-style paths (M L H V C S Q T A Z, upper or lower case) flattened to lines
export type SubPath = { pts: [number, number][]; closed: boolean };
export function parsePath(d: string): SubPath[] {
  const tok = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? [];
  const subs: SubPath[] = [];
  let cur: SubPath | null = null;
  let i = 0, cmd = "", x = 0, y = 0, sx = 0, sy = 0, cx2 = 0, cy2 = 0, prev = "";
  const n = () => { const v = parseFloat(tok[i++]); return isFinite(v) ? v : 0; };
  const hasNum = () => i < tok.length && !/^[a-zA-Z]$/.test(tok[i]);
  const add = (px: number, py: number) => { if (!cur) { cur = { pts: [[x, y]], closed: false }; subs.push(cur); } cur.pts.push([px, py]); x = px; y = py; };
  let guard = 0;
  while (i < tok.length && guard++ < 6000) {
    if (/^[a-zA-Z]$/.test(tok[i])) cmd = tok[i++];
    else if (!cmd) { i++; continue; }
    const rel = cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();
    const ox = rel ? x : 0, oy = rel ? y : 0;
    if (C === "Z") { if (cur) { (cur as SubPath).closed = true; x = sx; y = sy; } cur = null; prev = "Z"; cmd = ""; continue; }
    if (!hasNum()) { cmd = ""; continue; }
    if (C === "M") {
      x = ox + n(); y = oy + n(); sx = x; sy = y; cur = { pts: [[x, y]], closed: false }; subs.push(cur);
      cmd = rel ? "l" : "L"; prev = "M"; continue;
    }
    if (C === "L") { add(ox + n(), oy + n()); }
    else if (C === "H") { add(ox + n(), y); }
    else if (C === "V") { add(x, oy + n()); }
    else if (C === "C" || C === "S" || C === "Q" || C === "T") {
      const x0 = x, y0 = y;
      let c1x: number, c1y: number, c2x: number, c2y: number, ex: number, ey: number;
      if (C === "C") { c1x = ox + n(); c1y = oy + n(); c2x = ox + n(); c2y = oy + n(); ex = ox + n(); ey = oy + n(); }
      else if (C === "S") { c1x = prev === "C" ? 2 * x - cx2 : x; c1y = prev === "C" ? 2 * y - cy2 : y; c2x = ox + n(); c2y = oy + n(); ex = ox + n(); ey = oy + n(); }
      else {
        let qx: number, qy: number;
        if (C === "Q") { qx = ox + n(); qy = oy + n(); } else { qx = prev === "Q" ? 2 * x - cx2 : x; qy = prev === "Q" ? 2 * y - cy2 : y; }
        ex = ox + n(); ey = oy + n();
        cx2 = qx; cy2 = qy;
        c1x = x0 + (2 / 3) * (qx - x0); c1y = y0 + (2 / 3) * (qy - y0); c2x = ex + (2 / 3) * (qx - ex); c2y = ey + (2 / 3) * (qy - ey);
      }
      if (C === "C" || C === "S") { cx2 = c2x; cy2 = c2y; }
      const len = Math.hypot(c1x - x0, c1y - y0) + Math.hypot(c2x - c1x, c2y - c1y) + Math.hypot(ex - c2x, ey - c2y);
      const steps = Math.max(6, Math.min(40, Math.ceil(len / 2.2)));
      for (let k = 1; k <= steps; k++) {
        const u = k / steps, v = 1 - u;
        add(v * v * v * x0 + 3 * v * v * u * c1x + 3 * v * u * u * c2x + u * u * u * ex, v * v * v * y0 + 3 * v * v * u * c1y + 3 * v * u * u * c2y + u * u * u * ey);
      }
      prev = C === "T" ? "Q" : C === "Q" ? "Q" : "C";
      continue;
    }
    else if (C === "A") {
      let rx = Math.abs(n()), ry = Math.abs(n());
      const phi = (n() * Math.PI) / 180, fa = n() ? 1 : 0, fs = n() ? 1 : 0;
      const ex = ox + n(), ey = oy + n();
      if (rx < 1e-6 || ry < 1e-6) { add(ex, ey); prev = "A"; continue; }
      const cp = Math.cos(phi), sp = Math.sin(phi);
      const dx = (x - ex) / 2, dy = (y - ey) / 2;
      const x1p = cp * dx + sp * dy, y1p = -sp * dx + cp * dy;
      const lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
      if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
      const sgn = fa === fs ? -1 : 1;
      const num2 = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
      const co = sgn * Math.sqrt(Math.max(0, num2 / (rx * rx * y1p * y1p + ry * ry * x1p * x1p || 1)));
      const cxp = (co * rx * y1p) / ry, cyp = (-co * ry * x1p) / rx;
      const ccx = cp * cxp - sp * cyp + (x + ex) / 2, ccy = sp * cxp + cp * cyp + (y + ey) / 2;
      const ang = (ux: number, uy: number, vx: number, vy: number) => { const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy); return a; };
      const th1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
      let dth = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
      if (!fs && dth > 0) dth -= Math.PI * 2;
      if (fs && dth < 0) dth += Math.PI * 2;
      const steps = Math.max(8, Math.min(48, Math.ceil((Math.abs(dth) * Math.max(rx, ry)) / 2)));
      for (let k = 1; k <= steps; k++) {
        const a = th1 + (dth * k) / steps;
        add(cp * rx * Math.cos(a) - sp * ry * Math.sin(a) + ccx, sp * rx * Math.cos(a) + cp * ry * Math.sin(a) + ccy);
      }
    } else { i++; }
    prev = C;
  }
  return subs.filter((q) => q.pts.length >= 2);
}

// ------------------------------------------------------------------ names the writer may use
export const PIECES = ["sun", "moon", "planet", "earth", "cloud", "star", "rainbow", "fire", "explosion", "lightning", "glowball", "heart", "mountain", "tree", "house", "building", "wave", "ship", "gear", "crystal", "ball"] as const;
export const PRIMITIVES = ["path", "circle", "rect", "ellipse", "tri", "star", "ring", "line", "poly"] as const;
export const BACKDROPS = ["city", "mountains", "hills", "forest", "desert", "ocean", "space", "underwater", "road", "none"] as const;
export const EFFECTS = ["rain", "snow", "stars", "sparkles", "fireworks", "speedlines", "fog", "confetti", "bubbles", "embers", "godrays", "none"] as const;

// ------------------------------------------------------------------ pieces: one name becomes several shapes
export function piece(o: Record<string, unknown>, ar: number): Shape[] {
  const t = String(o.type ?? o.piece ?? "").toLowerCase();
  const x = num(o.x, -20, 120, 50), y = num(o.y, -20, 120, 30) * ar;
  const size = num(o.size ?? o.w, 1, 150, 12);
  const color = o.color ? col(o.color, "") : "";
  const base = (s: Partial<Shape> & Pick<Shape, "type" | "color">): Shape => ({ x, y, w: size, h: size, ...s });
  switch (t) {
    case "sun": {
      const ring: Shape[] = [];
      for (let i = 0; i < 12; i++) {
        const a = (i * 30 * Math.PI) / 180;
        ring.push({ type: "tri", x, y, w: size * 0.17, h: size * 0.42, color: "#ffd24a", opacity: 0.9, rotate: i * 30, spin: 5, orbit: { r: size * 0.78, a } } as Shape);
      }
      return [
        base({ type: "circle", w: size * 1.1, color: "#fff7b0", glow: size * 2.4, glowColor: "#ffb000", fill: 0 }),
        ...ring,
        base({ type: "circle", w: size, color: "#fffbd0", color2: color || "#ffb300", grad: "radial", glow: size * 1.6, glowColor: "#ffc933", pulse: 0.05 }),
      ];
    }
    case "moon":
      return [
        base({ type: "circle", color: "#f4f1de", color2: "#cfd3e0", grad: "radial", glow: size * 1.8, glowColor: "#9db4ff", pulse: 0.02 }),
        base({ type: "circle", x: x - size * 0.18, y: y - size * 0.12, w: size * 0.22, color: "#c9ccd8", opacity: 0.8 }),
        base({ type: "circle", x: x + size * 0.2, y: y + size * 0.15, w: size * 0.3, color: "#c9ccd8", opacity: 0.7 }),
        base({ type: "circle", x: x + size * 0.12, y: y - size * 0.28, w: size * 0.14, color: "#c9ccd8", opacity: 0.7 }),
      ];
    case "planet": {
      const c1 = color || "#d9894a";
      return [
        base({ type: "ellring", w: size * 1.9, h: size * 0.5, thick: size * 0.07, color: "#e8d7b0", rotate: -18, clip: "top", opacity: 0.9 }),
        base({ type: "circle", color: mix(c1, "#ffffff", 0.35), color2: mix(c1, "#000000", 0.45), grad: "radial", glow: size * 0.7, glowColor: c1 }),
        base({ type: "ellipse", w: size * 0.9, h: size * 0.14, color: mix(c1, "#ffffff", 0.5), opacity: 0.35, y: y - size * 0.12 }),
        base({ type: "ellipse", w: size * 0.95, h: size * 0.1, color: mix(c1, "#000000", 0.5), opacity: 0.3, y: y + size * 0.14 }),
        base({ type: "ellring", w: size * 1.9, h: size * 0.5, thick: size * 0.07, color: "#e8d7b0", rotate: -18, clip: "bottom", opacity: 0.95 }),
      ];
    }
    case "earth":
      return [
        base({ type: "circle", color: "#3f8cff", color2: "#0b2a6b", grad: "radial", glow: size * 0.8, glowColor: "#5fb0ff" }),
        base({ type: "ellipse", x: x - size * 0.15, y: y - size * 0.1, w: size * 0.38, h: size * 0.3, color: "#3fa84a", rotate: 20 }),
        base({ type: "ellipse", x: x + size * 0.2, y: y + size * 0.15, w: size * 0.28, h: size * 0.22, color: "#3fa84a", rotate: -30 }),
        base({ type: "ellipse", x: x + size * 0.12, y: y - size * 0.3, w: size * 0.2, h: size * 0.08, color: "#ffffff", opacity: 0.6 }),
      ];
    case "cloud":
      return [
        base({ type: "circle", x: x - size * 0.28, y: y + size * 0.05, w: size * 0.5, color: "#ffffff", driftX: 1.2 }),
        base({ type: "circle", x: x, y: y - size * 0.1, w: size * 0.65, color: "#ffffff", driftX: 1.2 }),
        base({ type: "circle", x: x + size * 0.3, y: y + size * 0.04, w: size * 0.5, color: "#ffffff", driftX: 1.2 }),
        base({ type: "ellipse", x, y: y + size * 0.12, w: size * 1.05, h: size * 0.3, color: "#f2f6ff", driftX: 1.2 }),
      ];
    case "star":
      return [base({ type: "star", points: 5, color: color || "#ffe14d", color2: "#ffffff", grad: "radial", glow: size * 1.1, glowColor: "#ffd24a", pulse: 0.12, spin: 12 })];
    case "heart":
      return [
        base({ type: "circle", x: x - size * 0.22, y: y - size * 0.1, w: size * 0.55, color: color || "#ff3b5c", glow: size * 0.8, glowColor: "#ff3b5c", pulse: 0.08 }),
        base({ type: "circle", x: x + size * 0.22, y: y - size * 0.1, w: size * 0.55, color: color || "#ff3b5c", pulse: 0.08 }),
        base({ type: "tri", x, y: y + size * 0.18, w: size * 0.9, h: size * 0.75, color: color || "#ff3b5c", rotate: 180, pulse: 0.08 }),
      ];
    case "rainbow": {
      const cs = ["#ff3b3b", "#ff9a1f", "#ffe14d", "#46c95a", "#3f8cff", "#8e5cff"];
      return cs.map((c, i) => base({ type: "ring", w: size * (1 - i * 0.075), color: c, thick: size * 0.07, clip: "top" }));
    }
    case "fire":
      return [
        base({ type: "circle", w: size * 0.9, color: "#ff6a00", glow: size * 1.8, glowColor: "#ff6a00", fill: 0, flicker: 0.4 }),
        base({ type: "ellipse", w: size * 0.7, h: size * 1.0, color: "#ff5a1f", color2: "#ffb000", grad: "v", glow: size * 0.9, glowColor: "#ff7a00", flicker: 0.3, y: y + size * 0.05 }),
        base({ type: "tri", w: size * 0.7, h: size * 0.9, color: "#ff8a00", y: y - size * 0.3, flicker: 0.3, bob: 1.2 }),
        base({ type: "ellipse", w: size * 0.4, h: size * 0.6, color: "#fff2a0", y: y + size * 0.12, flicker: 0.4 }),
      ];
    case "explosion":
      return [
        base({ type: "circle", w: size * 1.6, color: "#fff2c0", color2: "#ff6a00", grad: "radial", glow: size * 2.4, glowColor: "#ff9a00", life: 1.6, pulse: 0.5 }),
        base({ type: "star", points: 9, w: size * 1.5, h: size * 1.5, color: "#ffdd33", color2: "#ff4a00", grad: "radial", life: 1.6, spin: 40, pulse: 0.45 }),
        base({ type: "ring", w: size * 1.9, color: "#ffe08a", thick: size * 0.1, life: 1.6, pulse: 0.8 }),
        base({ type: "circle", w: size * 0.6, color: "#ffffff", life: 1.6, pulse: 0.6 }),
      ];
    case "lightning":
      return [
        base({ type: "poly", w: size, h: size, color: "#fff7a0", glow: size * 0.8, glowColor: "#7fd0ff", flicker: 0.8,
          pts: [[0.15, -0.5], [-0.25, 0.05], [-0.02, 0.05], [-0.2, 0.5], [0.3, -0.08], [0.06, -0.08], [0.32, -0.5]].map(([a, b]) => [a * size, b * size] as [number, number]) }),
      ];
    case "glowball":
      return [base({ type: "circle", color: color || "#7fd0ff", color2: "#ffffff", grad: "radial", glow: size * 1.6, glowColor: color || "#7fd0ff", pulse: 0.12 })];
    case "ball":
      return [
        base({ type: "circle", color: color || "#e8e8f0", color2: mix(color || "#e8e8f0", "#000000", 0.5), grad: "radial", glow: size * 0.3, glowColor: color || "#e8e8f0" }),
        base({ type: "ellipse", x: x - size * 0.18, y: y - size * 0.2, w: size * 0.28, h: size * 0.16, color: "#ffffff", opacity: 0.6, rotate: -35 }),
      ];
    case "mountain": {
      const c = color || "#5c6b8a";
      return [
        base({ type: "tri", w: size * 1.3, h: size, color: c, color2: mix(c, "#000000", 0.35), grad: "v", y: y }),
        base({ type: "tri", w: size * 0.36, h: size * 0.28, color: "#ffffff", y: y - size * 0.36 }),
      ];
    }
    case "tree": {
      const c = color || "#2faa3f";
      return [
        base({ type: "rect", w: size * 0.14, h: size * 0.35, color: "#6b4423", y: y + size * 0.32 }),
        base({ type: "tri", w: size * 0.7, h: size * 0.6, color: c, color2: mix(c, "#000000", 0.35), grad: "v", y: y + size * 0.0 }),
        base({ type: "tri", w: size * 0.55, h: size * 0.5, color: mix(c, "#ffffff", 0.1), y: y - size * 0.28 }),
      ];
    }
    case "house": {
      const c = color || "#f2d9a8";
      return [
        base({ type: "rect", w: size, h: size * 0.65, color: c, y: y + size * 0.15 }),
        base({ type: "tri", w: size * 1.25, h: size * 0.5, color: "#b33a2b", y: y - size * 0.35 }),
        base({ type: "rect", w: size * 0.2, h: size * 0.32, color: "#6b4423", y: y + size * 0.31 }),
        base({ type: "rect", w: size * 0.18, h: size * 0.18, color: "#ffe08a", glow: size * 0.2, glowColor: "#ffd24a", x: x + size * 0.28, y: y + size * 0.1 }),
        base({ type: "rect", w: size * 0.18, h: size * 0.18, color: "#ffe08a", glow: size * 0.2, glowColor: "#ffd24a", x: x - size * 0.28, y: y + size * 0.1 }),
      ];
    }
    case "building": {
      const c = color || "#3a4466";
      const out: Shape[] = [base({ type: "rect", w: size * 0.6, h: size * 1.6, color: c, color2: mix(c, "#000000", 0.4), grad: "v" })];
      for (let r = 0; r < 6; r++) for (let k = 0; k < 2; k++) out.push(base({ type: "rect", x: x + (k ? 1 : -1) * size * 0.12, y: y - size * 0.62 + r * size * 0.24, w: size * 0.12, h: size * 0.1, color: "#ffe08a", flicker: 0.15 * ((r + k) % 2) }));
      return out;
    }
    case "wave":
      return [0, 1, 2].map((i) => base({ type: "ellipse", x: x + i * size * 0.5, y: y + (i % 2) * size * 0.05, w: size * 0.9, h: size * 0.28, color: mix(color || "#2a7ad9", "#ffffff", 0.12 * i), driftX: 1.6 * (i % 2 ? -1 : 1), bob: 0.8 }));
    case "ship":
      return [
        base({ type: "tri", w: size * 0.5, h: size * 0.7, color: "#ffffff", y: y - size * 0.4, bob: 0.6 }),
        base({ type: "rect", w: size * 0.85, h: size * 0.22, color: "#8b3a2b", y: y, bob: 0.6, radius: size * 0.08 }),
      ];
    case "gear": {
      const c = color || "#b0b8c8";
      return [
        base({ type: "star", points: 8, w: size, h: size, color: c, spin: 25 }),
        base({ type: "circle", w: size * 0.7, color: c, color2: mix(c, "#000000", 0.35), grad: "radial", spin: 25 }),
        base({ type: "circle", w: size * 0.3, color: "#2a2a35" }),
      ];
    }
    case "crystal":
      return [base({ type: "poly", w: size, h: size, color: color || "#7fe9ff", color2: "#2a6bd9", grad: "v", glow: size * 1.0, glowColor: color || "#7fe9ff", pulse: 0.06,
        pts: [[0, -0.5], [0.3, -0.1], [0.18, 0.5], [-0.18, 0.5], [-0.3, -0.1]].map(([a, b]) => [a * size, b * size] as [number, number]) })];
    default:
      return [];
  }
}

// ------------------------------------------------------------------ the writer's raw shape -> clean Shape
export function primitive(o: Record<string, unknown>, ar: number): Shape | null {
  const type = (PRIMITIVES as readonly string[]).includes(String(o.type)) ? (String(o.type) as Shape["type"]) : null;
  if (!type) return null;
  const w = num(o.w ?? o.size, 0.3, 200, 10);
  return {
    type, x: num(o.x, -50, 150, 50), y: num(o.y, -50, 150, 30) * ar, w, h: num(o.h ?? o.w ?? o.size, 0.3, 200, w),
    color: col(o.color, "#ffffff"), color2: o.color2 ? col(o.color2, "#ffffff") : undefined, grad: o.grad === "radial" ? "radial" : o.grad === "v" ? "v" : undefined,
    glow: o.glow !== undefined ? num(o.glow, 0, 150, 0) : undefined, glowColor: o.glowColor ? col(o.glowColor, "#ffffff") : undefined,
    opacity: num(o.opacity, 0, 1, 1), rotate: num(o.rotate, -360, 360, 0), spin: num(o.spin, -360, 360, 0), pulse: num(o.pulse, 0, 1, 0),
    driftX: num(o.driftX, -30, 30, 0), driftY: num(o.driftY, -30, 30, 0), bob: num(o.bob, 0, 20, 0), flicker: num(o.flicker, 0, 1, 0),
    points: Math.round(num(o.points, 3, 12, 5)), thick: num(o.thick, 0.2, 40, 2),
    clip: o.clip === "top" || o.clip === "bottom" ? o.clip : undefined, delay: num(o.delay, 0, 20, 0),
  };
}


// ------------------------------------------------------------------ cute building blocks: the writer says WHAT (a face, a blob, a limb, a sparkle), the engine paints it nicely
export const CUTE = ["blob", "tube", "face", "sparkle"] as const;
const darker = (c: string, t: number) => mix(c, "#1b1033", t);
const lighter = (c: string, t: number) => mix(c, "#ffffff", t);
const f1 = (n: number) => Math.round(n * 10) / 10;

// a smooth curve through points (Catmull-Rom turned into cubic curves)
function smooth(pts: [number, number][], closed: boolean): string {
  const n = pts.length;
  if (n < 2) return "";
  const at = (i: number) => (closed ? pts[((i % n) + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    d += ` C${f1(p1[0] + (p2[0] - p0[0]) / 6)} ${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)} ${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])} ${f1(p2[1])}`;
  }
  return closed ? d + " Z" : d;
}
const ptsOf = (v: unknown): [number, number][] =>
  (Array.isArray(v) ? v : []).slice(0, 24).map((q) => (Array.isArray(q) ? ([num(q[0], -50, 150, 50), num(q[1], -50, 150, 50)] as [number, number]) : null)).filter(Boolean) as [number, number][];

export function expandCute(list: Record<string, unknown>[]): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  for (const r of list) {
    const type = String(r.type);
    if (type === "blob") {
      const pts = ptsOf(r.pts);
      if (pts.length >= 3) out.push({ ...r, type: "path", d: smooth(pts, true) });
    } else if (type === "tube") {
      const pts = ptsOf(r.pts);
      if (pts.length < 2) continue;
      const c = col(r.color, "#ff9f43"), w = num(r.w ?? r.strokeW, 0.5, 14, 5);
      const d = smooth(pts, false);
      out.push({ type: "path", d, fill: "none", stroke: col(r.outline, darker(c, 0.5)), strokeW: w + 1.8, opacity: num(r.opacity, 0, 1, 1) });
      out.push({ type: "path", d, fill: "none", stroke: c, strokeW: w, opacity: num(r.opacity, 0, 1, 1) });
      out.push({ type: "path", d, fill: "none", stroke: lighter(c, 0.45), strokeW: Math.max(0.3, w * 0.28), opacity: 0.55, feather: 0.6 });
    } else if (type === "sparkle") {
      const x = num(r.x, -50, 150, 50), y = num(r.y, -50, 150, 50), z = num(r.size ?? r.w, 1, 60, 8), c = col(r.color, "#fff3a8");
      out.push({ type: "path", d: `M${f1(x)} ${f1(y - z)} Q${f1(x)} ${f1(y)} ${f1(x + z)} ${f1(y)} Q${f1(x)} ${f1(y)} ${f1(x)} ${f1(y + z)} Q${f1(x)} ${f1(y)} ${f1(x - z)} ${f1(y)} Q${f1(x)} ${f1(y)} ${f1(x)} ${f1(y - z)} Z`, color: c, color2: "#ffd36b", grad: "radial", glow: z * 0.9, glowColor: c, opacity: num(r.opacity, 0, 1, 0.95), polish: false });
    } else if (type === "face") {
      const x = num(r.x, -50, 150, 50), y = num(r.y, -50, 150, 50), z = num(r.size ?? r.w, 6, 90, 30);
      const mood = String(r.mood ?? "happy").toLowerCase();
      const ink = col(r.eye, "#2a1c45"), pink = col(r.blush, "#ff8fb0");
      const ex = z * 0.25, ew = z * 0.15, eh = z * 0.2;
      const closed = mood === "sleepy" || mood === "happy_closed" || mood === "joy";
      for (const sd of [-1, 1]) {
        const cx = x + sd * ex;
        if (closed || (mood === "wink" && sd === -1)) {
          out.push({ type: "path", d: `M${f1(cx - ew * 0.55)} ${f1(y + eh * 0.15)} Q${f1(cx)} ${f1(y - eh * 0.75)} ${f1(cx + ew * 0.55)} ${f1(y + eh * 0.15)}`, fill: "none", stroke: ink, strokeW: Math.max(0.6, z * 0.035) });
        } else if (mood === "love") {
          const hz = ew * 0.62;
          out.push({ type: "path", d: `M${f1(cx)} ${f1(y + hz * 1.1)} C${f1(cx - hz * 2.2)} ${f1(y - hz * 0.2)} ${f1(cx - hz * 0.9)} ${f1(y - hz * 1.5)} ${f1(cx)} ${f1(y - hz * 0.4)} C${f1(cx + hz * 0.9)} ${f1(y - hz * 1.5)} ${f1(cx + hz * 2.2)} ${f1(y - hz * 0.2)} ${f1(cx)} ${f1(y + hz * 1.1)} Z`, color: "#ff4d79", color2: "#c2185b", grad: "v", polish: false });
          out.push({ type: "ellipse", x: cx - hz * 0.55, y: y - hz * 0.55, w: hz * 0.5, h: hz * 0.4, color: "#ffffff", opacity: 0.85, rotate: -30 });
        } else {
          const bigger = mood === "surprised" ? 1.2 : 1;
          out.push({ type: "ellipse", x: cx, y, w: ew * 2 * bigger, h: eh * 2 * bigger, color: ink, color2: "#4b3a7d", grad: "radial", opacity: 1 });
          out.push({ type: "circle", x: cx - ew * 0.3, y: y - eh * 0.32, w: ew * 0.82, color: "#ffffff", opacity: 0.98 });
          out.push({ type: "circle", x: cx + ew * 0.35, y: y + eh * 0.34, w: ew * 0.38, color: "#ffffff", opacity: 0.9 });
          if (mood === "angry") out.push({ type: "path", d: `M${f1(cx - sd * ew * 1.3)} ${f1(y - eh * 1.5)} L${f1(cx + sd * ew * 1.1)} ${f1(y - eh * 0.95)}`, fill: "none", stroke: ink, strokeW: z * 0.04 });
          if (mood === "sad") out.push({ type: "path", d: `M${f1(cx - sd * ew * 1.1)} ${f1(y - eh * 1.0)} L${f1(cx + sd * ew * 1.2)} ${f1(y - eh * 1.5)}`, fill: "none", stroke: ink, strokeW: z * 0.04 });
        }
      }
      for (const sd of [-1, 1]) out.push({ type: "ellipse", x: x + sd * z * 0.4, y: y + z * 0.15, w: z * 0.16, h: z * 0.09, color: pink, opacity: 0.6, feather: 1.4 });
      const my = y + z * 0.2, m = z * 0.075;
      if (mood === "surprised") out.push({ type: "ellipse", x, y: my + m * 0.4, w: m * 1.6, h: m * 2, color: "#5a1a3a" });
      else if (mood === "sad") out.push({ type: "path", d: `M${f1(x - m)} ${f1(my + m * 0.6)} Q${f1(x)} ${f1(my - m * 0.7)} ${f1(x + m)} ${f1(my + m * 0.6)}`, fill: "none", stroke: ink, strokeW: Math.max(0.5, z * 0.03) });
      else if (mood === "happy" || mood === "joy" || mood === "wink" || mood === "love") {
        out.push({ type: "path", d: `M${f1(x - m * 1.5)} ${f1(my)} Q${f1(x)} ${f1(my + m * 3.2)} ${f1(x + m * 1.5)} ${f1(my)} Z`, color: "#6b1736", color2: "#a82a55", grad: "v", stroke: ink, strokeW: Math.max(0.4, z * 0.025), polish: false });
        out.push({ type: "ellipse", x, y: my + m * 1.35, w: m * 1.7, h: m * 0.9, color: "#ff7a9c", opacity: 0.95 });
      } else out.push({ type: "path", d: `M${f1(x - m)} ${f1(my)} Q${f1(x - m * 0.5)} ${f1(my + m * 1.2)} ${f1(x)} ${f1(my)} Q${f1(x + m * 0.5)} ${f1(my + m * 1.2)} ${f1(x + m)} ${f1(my)}`, fill: "none", stroke: ink, strokeW: Math.max(0.5, z * 0.03) });
    } else out.push(r);
  }
  return out;
}

// ------------------------------------------------------------------ groups: the writer draws ANY thing (a car, a person, a house, a console) from shapes
// in a 100x100 box; the engine places it, scales it, flips it and moves it. This is what makes every topic possible.
export function group(o: Record<string, unknown>, ar: number, t: number): Shape[] {
  const list = expandCute(Array.isArray(o.shapes) ? (o.shapes.slice(0, 150) as Record<string, unknown>[]) : []).slice(0, 500);
  const size = num(o.size ?? o.w, 4, 120, 24);
  const k = size / 100;
  const flip = o.flip === true ? -1 : 1;
  const x0 = num(o.x, -30, 130, 50), y0 = num(o.y, -30, 130, 50);
  const to = num(o.to, -30, 130, x0);
  const move = String(o.move ?? "none");
  let gx = x0, lift = 0;
  if (move === "walk" || move === "slide" || move === "fly") {
    const speed = move === "walk" ? 11 : 20;
    const d = to - x0;
    gx = x0 + Math.sign(d) * Math.min(Math.abs(d), speed * t);
    if (move === "walk") lift = -Math.abs(Math.sin(t * 8)) * 0.8 * k;
    if (move === "fly") lift = Math.sin(t * 2.2) * 1.2 * k;
  } else if (move === "bob") lift = Math.sin(t * 2.4) * 1.5 * k;
  else if (move === "jump") lift = -Math.abs(Math.sin(t * 3)) * 10 * k;
  const gy = y0 * ar + lift;
  const out: Shape[] = [];
  for (const raw of list) {
    const r = raw as Record<string, unknown>;
    if (r.type === "image") {
      // a painted picture (Training tab, "Paint real art"): it fills the 100x100 box as far as its shape allows, centred like every other drawing
      const key = typeof r.path === "string" ? r.path : "";
      const bm = key ? BITMAPS.get(key) : undefined;
      if (!bm) continue;
      const m = Math.max(bm.w, bm.h);
      out.push({
        type: "bitmap", bmp: key, flipX: flip < 0 || undefined, x: gx, y: gy, w: Math.max(0.05, (bm.w / m) * 100 * k), h: Math.max(0.05, (bm.h / m) * 100 * k),
        color: "#ffffff", opacity: num(r.opacity, 0, 1, 1), rotate: num(r.rotate, -360, 360, 0) * flip,
        pulse: r.pulse !== undefined ? num(r.pulse, 0, 1, 0) : undefined, spin: r.spin !== undefined ? num(r.spin, -720, 720, 0) : undefined,
      });
      continue;
    }
    const type = (PRIMITIVES as readonly string[]).includes(String(r.type)) ? String(r.type) : "";
    if (!type) continue;
    if (type === "path") {
      const subs0 = parsePath(String(r.d ?? "").slice(0, 6000));
      const all = subs0.flatMap((q) => q.pts);
      if (all.length < 3) continue;
      const x0b = Math.min(...all.map((q) => q[0])), x1b = Math.max(...all.map((q) => q[0])), y0b = Math.min(...all.map((q) => q[1])), y1b = Math.max(...all.map((q) => q[1]));
      const mx = (x0b + x1b) / 2, my = (y0b + y1b) / 2;
      const fillNone = r.noFill === true || r.fill === "none" || r.color === "none";
      const base0 = col(r.color, r.stroke ? col(r.stroke, "#cccccc") : "#cccccc");
      const solid = !fillNone && num(r.opacity, 0, 1, 1) >= 0.85 && r.feather === undefined && r.polish !== false;
      // polish: every solid shape gets a darker outline and a light-to-dark shade, so even plain colours look finished
      const strokeCol = r.stroke ? col(r.stroke, "#000000") : solid ? darker(base0, 0.5) : undefined;
      const polishGrad = solid && !r.color2 && !r.grad;
      out.push({
        type: "path", x: gx + (mx - 50) * k * flip, y: gy + (my - 50) * k, w: Math.max(0.01, (x1b - x0b) * k), h: Math.max(0.01, (y1b - y0b) * k),
        subs: subs0.map((q) => ({ pts: q.pts.map(([a, b]) => [(a - mx) * k * flip, (b - my) * k] as [number, number]), closed: q.closed })),
        color: polishGrad ? lighter(base0, 0.14) : col(r.color, strokeCol ?? "#cccccc"), color2: polishGrad ? darker(base0, 0.2) : r.color2 ? col(r.color2, "#cccccc") : undefined,
        grad: polishGrad ? "d" : r.grad === "radial" ? "radial" : r.grad === "v" || r.grad === "h" || r.grad === "d" ? (r.grad === "h" ? "h" : r.grad === "d" ? "d" : "v") : undefined,
        stroke: strokeCol, strokeW: strokeCol ? num(r.strokeW ?? r.thick, 0.05, 14, 0.9) * k : undefined, feather: r.feather !== undefined ? num(r.feather, 0, 30, 0) * k : undefined,
        noFill: fillNone || undefined, opacity: num(r.opacity, 0, 1, 1),
        glow: r.glow !== undefined ? num(r.glow, 0, 100, 0) * k : undefined, glowColor: r.glowColor ? col(r.glowColor, "#ffffff") : undefined,
        ck: `${String(r.d).length}:${String(r.d).slice(0, 40)}:${String(r.d).slice(-40)}|${k.toFixed(4)}|${flip}`,
      });
      continue;
    }
    const lx = num(r.x, -100, 200, 50), ly = num(r.y, -100, 200, 50);
    const lw = num(r.w ?? r.size, 0.2, 300, 10), lh = num(r.h ?? r.w ?? r.size, 0.2, 300, lw);
    const sh: Shape = {
      type: type as Shape["type"], x: gx + (lx - 50) * k * flip, y: gy + (ly - 50) * k, w: lw * k, h: lh * k,
      color: col(r.color, "#cccccc"), color2: r.color2 ? col(r.color2, "#cccccc") : undefined, grad: r.grad === "radial" ? "radial" : r.grad === "v" ? "v" : undefined,
      glow: r.glow !== undefined ? num(r.glow, 0, 100, 0) * k : undefined, glowColor: r.glowColor ? col(r.glowColor, "#ffffff") : undefined,
      opacity: num(r.opacity, 0, 1, 1), rotate: num(r.rotate, -360, 360, 0) * flip, thick: num(r.thick, 0.2, 40, 2) * k,
      radius: num(r.radius, 0, 60, 0) * k, points: Math.round(num(r.points, 3, 12, 5)), clip: r.clip === "top" || r.clip === "bottom" ? (flip < 0 ? r.clip : r.clip) : undefined,
      pulse: r.pulse !== undefined ? num(r.pulse, 0, 1, 0) : undefined, flicker: r.flicker !== undefined ? num(r.flicker, 0, 1, 0) : undefined, spin: r.spin !== undefined ? num(r.spin, -720, 720, 0) : undefined,
    };
    if (type === "poly") {
      const pts = (Array.isArray(r.pts) ? r.pts : Array.isArray(r.points) ? r.points : []).slice(0, 16)
        .map((q) => (Array.isArray(q) ? [num(q[0], -100, 200, 50), num(q[1], -100, 200, 50)] : null)).filter(Boolean) as number[][];
      if (pts.length < 3) continue;
      const mx = (Math.min(...pts.map((q) => q[0])) + Math.max(...pts.map((q) => q[0]))) / 2, my = (Math.min(...pts.map((q) => q[1])) + Math.max(...pts.map((q) => q[1]))) / 2;
      sh.x = gx + (mx - 50) * k * flip; sh.y = gy + (my - 50) * k;
      sh.w = (Math.max(...pts.map((q) => q[0])) - Math.min(...pts.map((q) => q[0]))) * k; sh.h = (Math.max(...pts.map((q) => q[1])) - Math.min(...pts.map((q) => q[1]))) * k;
      sh.pts = pts.map((q) => [(q[0] - mx) * k * flip, (q[1] - my) * k] as [number, number]);
    }
    out.push(sh);
  }
  return out;
}

// ------------------------------------------------------------------ backdrops, grown from shapes so they can scroll
export function backdrop(kind: string, t: number, seed: number, horizon: number, ar: number): Shape[] {
  const out: Shape[] = [];
  seeded(seed + 11);
  const scroll = (speed: number, span = 140) => ((((-t * speed) % span) + span) % span) - 20;
  switch (kind) {
    case "mountains":
      for (let layer = 0; layer < 3; layer++) {
        const c = ["#7b86a8", "#5a6688", "#3c4668"][layer];
        for (let i = 0; i < 4; i++) {
          const sz = 40 - layer * 7 + rnd() * 10;
          const bx = ((i * 38 + layer * 14 + scroll(0.8 + layer * 0.8)) % 150) - 15;
          out.push({ type: "tri", x: bx, y: horizon - sz * 0.22 - layer * 1.5, w: sz * 1.6, h: sz * 0.9, color: c, color2: mix(c, "#000000", 0.3), grad: "v" });
          if (layer === 0) out.push({ type: "tri", x: bx, y: horizon - sz * 0.22 - sz * 0.33 - layer * 1.5, w: sz * 0.5, h: sz * 0.26, color: "#ffffff" });
        }
      }
      break;
    case "city":
      for (let layer = 0; layer < 2; layer++) {
        const base = layer ? "#1c2340" : "#2c3560";
        for (let i = 0; i < 12; i++) {
          const bw = 8 + rnd() * 6, bh = 18 + rnd() * 30 + (layer ? 0 : 10);
          const bx = ((i * 13 + layer * 6 + scroll(layer ? 1.2 : 3)) % 170) - 12;
          out.push({ type: "rect", x: bx, y: horizon - bh * 0.5 * 0.5, w: bw, h: bh * 0.5, color: base });
          if (!layer) for (let r = 0; r < 3; r++) for (let k = 0; k < 2; k++) if (rnd() > 0.35) out.push({ type: "rect", x: bx + (k ? 1 : -1) * bw * 0.22, y: horizon - bh * 0.5 * 0.9 + r * 3.2, w: 1.6, h: 1.6, color: "#ffe08a", flicker: 0.2 });
        }
      }
      break;
    case "hills":
      for (let layer = 0; layer < 2; layer++) for (let i = 0; i < 4; i++) {
        const c = layer ? "#3a9a4a" : "#5fbf5a";
        out.push({ type: "ellipse", x: ((i * 45 + layer * 20 + scroll(1 + layer * 1.5, 180)) % 180) - 25, y: horizon + 4 - layer * 3, w: 70 - layer * 10, h: 30 - layer * 4, color: c });
      }
      break;
    case "forest":
      for (let layer = 0; layer < 2; layer++) for (let i = 0; i < 9; i++) {
        const c = layer ? "#1d6a34" : "#2d8a44";
        const sz = 12 + rnd() * 8 - layer * 2;
        const bx = ((i * 17 + layer * 8 + scroll(layer ? 1.5 : 4)) % 160) - 12;
        out.push({ type: "tri", x: bx, y: horizon - sz * 0.35, w: sz * 0.8, h: sz * 1.2, color: c, color2: mix(c, "#000000", 0.35), grad: "v" });
      }
      break;
    case "desert":
      for (let i = 0; i < 4; i++) out.push({ type: "ellipse", x: ((i * 48 + scroll(1.5, 190)) % 190) - 30, y: horizon + 2 + (i % 2) * 2, w: 70, h: 18, color: i % 2 ? "#e3b45a" : "#f0c877" });
      break;
    case "ocean":
      for (let i = 0; i < 12; i++) out.push({ type: "ellipse", x: ((i * 14 + scroll(3 + (i % 3), 170)) % 170) - 15, y: horizon + 2 + (i % 4) * 3, w: 18, h: 2.4, color: "#ffffff", opacity: 0.35, bob: 0.4 });
      break;
    case "space":
      for (let i = 0; i < 3; i++) out.push({ type: "circle", x: 20 + i * 30, y: 30 + (i % 2) * 20, w: 60, color: ["#6a2bd9", "#d92b6a", "#2b6ad9"][i], opacity: 0.12, glow: 25, glowColor: ["#6a2bd9", "#d92b6a", "#2b6ad9"][i] });
      break;
    case "underwater":
      for (let i = 0; i < 10; i++) {
        const sx = rnd() * 100, sp = 3 + rnd() * 4;
        out.push({ type: "circle", x: sx, y: 100 - ((t * sp + rnd() * 100) % 110) + 5, w: 1.2 + rnd() * 1.6, color: "#bfe9ff", opacity: 0.6 });
      }
      out.push({ type: "tri", x: 12, y: horizon, w: 5, h: 22, color: "#2faa7a", bob: 0.6 }, { type: "tri", x: 88, y: horizon, w: 6, h: 26, color: "#2faa7a", bob: 0.6 }, { type: "tri", x: 78, y: horizon, w: 5, h: 18, color: "#1d8a60", bob: 0.5 });
      break;
    default:
      break;
  }
  return out.map((o) => ({ ...o, y: o.y * ar }));
}

// ------------------------------------------------------------------ weather and light effects (front layer)
export function effect(kind: string, t: number, seed: number, ar: number): Shape[] {
  const out: Shape[] = [];
  seeded(seed + 97);
  switch (kind) {
    case "rain":
      for (let i = 0; i < 70; i++) {
        const sx = rnd() * 110, sp = 70 + rnd() * 40, ph = rnd();
        out.push({ type: "line", x: sx - ((t * sp * 0.15) % 12), y: ((t * sp + ph * 120) % 125) - 10, w: 0.4, h: 4.5, color: "#bfd8ff", opacity: 0.55, rotate: 12, thick: 0.35 });
      }
      break;
    case "snow":
      for (let i = 0; i < 60; i++) {
        const sx = rnd() * 100, sp = 8 + rnd() * 14, ph = rnd(), sz = 0.8 + rnd() * 1.6;
        out.push({ type: "circle", x: sx + Math.sin(t * 1.5 + i) * 2, y: ((t * sp + ph * 120) % 125) - 10, w: sz, color: "#ffffff", opacity: 0.9 });
      }
      break;
    case "stars":
      for (let i = 0; i < 40; i++) {
        const x = rnd() * 100, y = rnd() * 70, ph = rnd() * 6;
        out.push({ type: "star", points: 4, x, y, w: 1.4 + rnd() * 1.6, h: 1.4 + rnd() * 1.6, color: "#ffffff", glow: 3, glowColor: "#bfd8ff", opacity: 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 2.4 + ph)) });
      }
      break;
    case "sparkles":
      for (let i = 0; i < 14; i++) {
        const x = rnd() * 100, y = rnd() * 80, ph = rnd() * 6;
        const a = Math.max(0, Math.sin(t * 3 + ph));
        out.push({ type: "star", points: 4, x, y, w: 2.5 + rnd() * 2.5, h: 2.5 + rnd() * 2.5, color: "#fff7b0", glow: 5, glowColor: "#ffd24a", opacity: a, spin: 40 });
      }
      break;
    case "fireworks":
      for (let b = 0; b < 3; b++) {
        const cyc = 2.2, ph = (t + b * 0.75) % cyc, k = ph / cyc;
        const cx = 20 + ((b * 31 + Math.floor((t + b * 0.75) / cyc) * 17) % 60), cy = 18 + ((b * 13 + Math.floor((t + b * 0.75) / cyc) * 7) % 22);
        const colr = ["#ff5a6e", "#ffd24a", "#5ad0ff", "#9bff6a"][(b + Math.floor((t + b * 0.75) / cyc)) % 4];
        if (k < 0.25) out.push({ type: "circle", x: cx, y: cy + (0.25 - k) * 160, w: 1.4, color: "#fff7b0", glow: 4, glowColor: "#ffd24a" });
        else for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2, r = (k - 0.25) * 30;
          out.push({ type: "circle", x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r + (k - 0.25) * (k - 0.25) * 40, w: 1.6 * (1 - k * 0.6), color: colr, glow: 3, glowColor: colr, opacity: Math.max(0, 1 - (k - 0.25) * 1.3) });
        }
      }
      break;
    case "speedlines":
      for (let i = 0; i < 18; i++) {
        const y = rnd() * 100, sp = 160 + rnd() * 120, ph = rnd();
        out.push({ type: "line", x: 110 - ((t * sp + ph * 160) % 170), y, w: 14 + rnd() * 18, h: 0.4, color: "#ffffff", opacity: 0.35, thick: 0.35 });
      }
      break;
    case "fog":
      for (let i = 0; i < 5; i++) out.push({ type: "ellipse", x: ((i * 28 + t * (2 + i)) % 140) - 20, y: 70 + (i % 2) * 8, w: 60, h: 14, color: "#ffffff", opacity: 0.16 });
      break;
    case "confetti":
      for (let i = 0; i < 50; i++) {
        const sx = rnd() * 100, sp = 18 + rnd() * 20, ph = rnd(), c = ["#ff5a6e", "#ffd24a", "#5ad0ff", "#9bff6a", "#d28bff"][i % 5];
        out.push({ type: "rect", x: sx + Math.sin(t * 3 + i) * 3, y: ((t * sp + ph * 120) % 125) - 10, w: 1.3, h: 0.7, color: c, rotate: t * 200 + i * 40 });
      }
      break;
    case "bubbles":
      for (let i = 0; i < 18; i++) {
        const sx = rnd() * 100, sp = 6 + rnd() * 10, ph = rnd(), sz = 1.4 + rnd() * 3;
        out.push({ type: "ring", x: sx + Math.sin(t * 2 + i) * 1.6, y: 110 - ((t * sp + ph * 120) % 125), w: sz, color: "#d8f2ff", thick: 0.25, opacity: 0.7 });
      }
      break;
    case "embers":
      for (let i = 0; i < 26; i++) {
        const sx = rnd() * 100, sp = 8 + rnd() * 12, ph = rnd();
        out.push({ type: "circle", x: sx + Math.sin(t * 2 + i) * 2, y: 105 - ((t * sp + ph * 120) % 120), w: 0.8 + rnd() * 1.2, color: "#ffb347", glow: 2.5, glowColor: "#ff6a00", opacity: 0.85 });
      }
      break;
    case "godrays":
      for (let i = 0; i < 6; i++) out.push({ type: "tri", x: 20 + i * 14, y: 40, w: 7, h: 130, color: "#fff2b0", opacity: 0.08 + 0.05 * Math.sin(t * 0.9 + i), rotate: -18 });
      break;
    default:
      break;
  }
  return out.map((o) => ({ ...o, y: o.y * ar }));
}

// ------------------------------------------------------------------ drawing
type Orbit = { orbit?: { r: number; a: number } };
function apply(s: Shape & Orbit, t: number): (Shape & { a: number }) | null {
  if (s.delay && t < s.delay) return null;
  let tt = t;
  if (s.life) tt = t % s.life;
  const pulseK = s.pulse ? 1 + s.pulse * Math.sin((tt * Math.PI * 2) / (s.life ? s.life : 1.6)) : 1;
  const k = s.life ? Math.min(1, 0.25 + (tt / s.life) * 1.4) : 1;
  const grow = s.life ? k * pulseK : pulseK;
  let a = s.opacity ?? 1;
  if (s.flicker) a *= 1 - s.flicker * (0.5 + 0.5 * Math.sin(t * 23 + s.x * 3.1)) * 0.6;
  if (s.life) a *= Math.max(0, 1 - Math.pow(tt / s.life, 3));
  const rot = (s.rotate ?? 0) + (s.spin ?? 0) * t;
  let x = s.x + (s.driftX ?? 0) * t, y = s.y + (s.driftY ?? 0) * t + (s.bob ? Math.sin(t * 2.4 + s.x) * s.bob : 0);
  if (s.driftX) x = ((((x + 20) % 140) + 140) % 140) - 20;
  if (s.orbit) {
    const ang = s.orbit.a + ((s.spin ?? 0) * t * Math.PI) / 180;
    x = s.x + Math.cos(ang) * s.orbit.r;
    y = s.y + Math.sin(ang) * s.orbit.r;
    return { ...s, x, y, w: s.w * grow, h: (s.h ?? s.w) * grow, rotate: rot + 90, a };
  }
  return { ...s, x, y, w: s.w * grow, h: (s.h ?? s.w) * grow, rotate: rot, a };
}

// signed distance (negative inside), in pixels
function sdPoly(px: number, py: number, pts: [number, number][]): number {
  let d = 1e9, inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[j];
    const ex = x2 - x1, ey = y2 - y1, wx = px - x1, wy = py - y1;
    const tt = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1)));
    d = Math.min(d, Math.hypot(wx - ex * tt, wy - ey * tt));
    if ((y1 > py) !== (y2 > py) && px < ((x2 - x1) * (py - y1)) / (y2 - y1 || 1e-9) + x1) inside = !inside;
  }
  return inside ? -d : d;
}

// Paths are rasterised once per size and then copied onto every frame (a drawing of 100 curves would be far too slow to redraw 12 times a second).
const PATCHES = new Map<string, { w: number; h: number; data: Uint8ClampedArray }>();
let patchBytes = 0;

// Draws the shapes for moment t onto an RGBA buffer (w x h). `buf` may already hold a sky.
export function drawShapes(buf: Uint8ClampedArray, w: number, h: number, shapes: (Shape & Orbit)[], t: number): void {
  const U = w / 100; // pixels per percent
  for (const raw of shapes) {
    const s = apply(raw, t);
    if (!s || s.a <= 0.003) continue;
    if (s.type === "bitmap") {
      drawBitmap(buf, w, h, s, U);
      continue;
    }
    if (s.type === "path") {
      if (!s.subs?.length) continue;
      const patch = pathPatch(s, U);
      const ox = Math.round(s.x * U - patch.w / 2), oy = Math.round(s.y * U - patch.h / 2);
      for (let py = 0; py < patch.h; py++) {
        const y = oy + py;
        if (y < 0 || y >= h) continue;
        for (let px = 0; px < patch.w; px++) {
          const x = ox + px;
          if (x < 0 || x >= w) continue;
          const q = (py * patch.w + px) * 4;
          const al = patch.data[q + 3];
          if (al < 2) continue;
          blend(buf, (y * w + x) * 4, patch.data[q], patch.data[q + 1], patch.data[q + 2], (al / 255) * s.a);
        }
      }
      continue;
    }
    drawOne(buf, w, h, s, U, s.x * U, s.y * U);
  }
}

function pathPatch(s: Shape & { a: number }, U: number): { w: number; h: number; data: Uint8ClampedArray } {
  const rad = ((s.rotate ?? 0) * Math.PI) / 180;
  const hw = (s.w * U) / 2, hh = ((s.h ?? s.w) * U) / 2;
  const pad = (s.glow ?? 0) * U * 1.6 + (s.feather ?? 0) * U * 2 + (s.stroke ? (s.strokeW ?? 0) * U : 0) + 3;
  const ex = Math.abs(Math.cos(rad)) * hw + Math.abs(Math.sin(rad)) * hh + pad, ey = Math.abs(Math.sin(rad)) * hw + Math.abs(Math.cos(rad)) * hh + pad;
  const pw = Math.min(2400, Math.ceil(ex * 2)), ph = Math.min(2400, Math.ceil(ey * 2));
  const key = `${s.ck ?? JSON.stringify(s.subs?.[0]?.pts.slice(0, 3))}|${s.color}|${s.color2 ?? ""}|${s.grad ?? ""}|${s.stroke ?? ""}|${(s.strokeW ?? 0).toFixed(3)}|${(s.feather ?? 0).toFixed(3)}|${s.glow ?? 0}|${s.noFill ? 1 : 0}|${s.w.toFixed(2)}|${(s.rotate ?? 0).toFixed(1)}|${U.toFixed(3)}`;
  const hit = PATCHES.get(key);
  if (hit) return hit;
  const data = new Uint8ClampedArray(pw * ph * 4);
  drawOne(data, pw, ph, { ...s, a: 1, flicker: 0, opacity: 1 } as Shape & { a: number }, U, pw / 2, ph / 2);
  const out = { w: pw, h: ph, data };
  patchBytes += data.length;
  if (patchBytes > 160e6 || PATCHES.size > 600) { PATCHES.clear(); patchBytes = data.length; }
  PATCHES.set(key, out);
  return out;
}

// distance (px, negative inside) to a set of paths: fill uses every edge (even-odd), stroke only the real segments
function pathDist(px: number, py: number, E: Float32Array, wantInside: boolean): number {
  let d = 1e9, inside = false;
  for (let i = 0; i < E.length; i += 4) {
    const x1 = E[i], y1 = E[i + 1], x2 = E[i + 2], y2 = E[i + 3];
    const ex = x2 - x1, ey = y2 - y1, wx = px - x1, wy = py - y1;
    const tt = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1)));
    const dd = (wx - ex * tt) * (wx - ex * tt) + (wy - ey * tt) * (wy - ey * tt);
    if (dd < d) d = dd;
    if (wantInside && (y1 > py) !== (y2 > py) && px < (ex * (py - y1)) / (ey || 1e-9) + x1) inside = !inside;
  }
  d = Math.sqrt(d);
  return wantInside && inside ? -d : d;
}

function drawOne(buf: Uint8ClampedArray, w: number, h: number, s: Shape & { a: number }, U: number, cx: number, cy: number): void {
  const hw = (s.w * U) / 2, hh = ((s.h ?? s.w) * U) / 2;
  const glowPx = (s.glow ?? 0) * U;
  const rad = ((s.rotate ?? 0) * Math.PI) / 180, cs = Math.cos(-rad), sn = Math.sin(-rad);
  const featherPx = (s.feather ?? 0) * U * 2;
  const reach = Math.hypot(hw, hh) + glowPx * 1.6 + featherPx + (s.stroke ? (s.strokeW ?? 0) * U : 0) + 2;
  const x0 = Math.max(0, Math.floor(cx - reach)), x1 = Math.min(w - 1, Math.ceil(cx + reach));
  const y0 = Math.max(0, Math.floor(cy - reach)), y1 = Math.min(h - 1, Math.ceil(cy + reach));
  if (x1 < x0 || y1 < y0) return;
  const c1 = rgb(s.color), c2 = rgb(s.color2 ?? s.color), gc = rgb(s.glowColor ?? s.color2 ?? s.color);
  const th = (s.thick ?? 2) * U;
  const star = s.type === "star" ? starPts(hw, hh, s.points ?? 5) : null;
  const polyPts = s.type === "poly" && s.pts ? s.pts.map(([a, b]) => [a * U, b * U] as [number, number]) : s.type === "tri" ? ([[0, -hh], [hw, hh], [-hw, hh]] as [number, number][]) : null;
  const rr = Math.min(hw, hh, (s.radius ?? 0) * U);
  let fillE: Float32Array | null = null, strokeE: Float32Array | null = null;
  const sc1 = s.stroke ? rgb(s.stroke) : c1;
  if (s.type === "path" && s.subs) {
    const f: number[] = [], k: number[] = [];
    for (const sub of s.subs) {
      const P = sub.pts.map(([a, b]) => [a * U, b * U]);
      for (let i = 0; i + 1 < P.length; i++) { f.push(P[i][0], P[i][1], P[i + 1][0], P[i + 1][1]); k.push(P[i][0], P[i][1], P[i + 1][0], P[i + 1][1]); }
      const last = P[P.length - 1], first = P[0];
      f.push(last[0], last[1], first[0], first[1]);
      if (sub.closed) k.push(last[0], last[1], first[0], first[1]);
    }
    fillE = new Float32Array(f); strokeE = new Float32Array(k);
  }
  const strokeHalf = ((s.stroke ? s.strokeW ?? 0.8 : 0) * U) / 2;
  for (let y = y0; y <= y1; y++) {
    if (s.clip === "top" && y > cy) continue;
    if (s.clip === "bottom" && y < cy) continue;
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      const lx = dx * cs - dy * sn, ly = dx * sn + dy * cs;
      let d: number;
      let scov = 0;
      switch (s.type) {
        case "circle": d = Math.hypot(lx, ly) - Math.min(hw, hh); break;
        case "ellipse": d = (Math.hypot(lx / (hw || 1), ly / (hh || 1)) - 1) * Math.min(hw, hh); break;
        case "ring": d = Math.abs(Math.hypot(lx, ly) - Math.min(hw, hh)) - th / 2; break;
        case "ellring": d = Math.abs((Math.hypot(lx / (hw || 1), ly / (hh || 1)) - 1) * Math.min(hw, hh)) - th / 2; break;
        case "rect": { const qx = Math.abs(lx) - hw + rr, qy = Math.abs(ly) - hh + rr; d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rr; break; }
        case "line": { const qx = Math.abs(lx) - hw, qy = Math.abs(ly) - Math.max(0.6, th / 2); d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0); break; }
        case "path": {
          d = s.noFill ? 1e9 : pathDist(lx, ly, fillE!, true);
          if (strokeHalf > 0 && (s.noFill || Math.abs(d) < strokeHalf + featherPx + 2)) scov = Math.max(0, Math.min(1, 0.5 - (pathDist(lx, ly, strokeE!, false) - strokeHalf)));
          else if (strokeHalf > 0 && d > 0) scov = 0;
          break;
        }
        default: d = sdPoly(lx, ly, (star ?? polyPts)!); break;
      }
      let cov: number;
      if (featherPx > 0) { const q = Math.max(0, Math.min(1, 0.5 - d / featherPx)); cov = q * q * (3 - 2 * q); }
      else cov = Math.max(0, Math.min(1, 0.5 - d));
      let g = 0;
      if (glowPx > 0) {
        const dd = Math.max(0, d);
        g = Math.exp(-(dd * dd) / (2 * (glowPx * 0.42) * (glowPx * 0.42))) * 0.75;
        if (d < 0) g = 0.75;
      }
      if (s.fill !== undefined) cov *= s.fill;
      if (cov <= 0 && g < 0.01 && scov <= 0) continue;
      const p = (y * w + x) * 4;
      if (g > 0.01) blend(buf, p, gc[0], gc[1], gc[2], g * s.a * (cov > 0 ? 0.55 : 1));
      if (cov > 0) {
        let r = c1[0], gg = c1[1], b = c1[2];
        let kk = -1;
        if (s.grad === "radial") kk = Math.min(1, Math.hypot(lx / (hw || 1), ly / (hh || 1)));
        else if (s.grad === "v") kk = Math.max(0, Math.min(1, (ly + hh) / (2 * hh || 1)));
        else if (s.grad === "h") kk = Math.max(0, Math.min(1, (lx + hw) / (2 * hw || 1)));
        else if (s.grad === "d") kk = Math.max(0, Math.min(1, ((lx + hw) / (2 * hw || 1) + (ly + hh) / (2 * hh || 1)) / 2));
        if (kk >= 0) { r = c1[0] + (c2[0] - c1[0]) * kk; gg = c1[1] + (c2[1] - c1[1]) * kk; b = c1[2] + (c2[2] - c1[2]) * kk; }
        blend(buf, p, r, gg, b, cov * s.a);
      }
      if (scov > 0) blend(buf, p, sc1[0], sc1[1], sc1[2], scov * s.a);
    }
  }
}

function starPts(hw: number, hh: number, n: number): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 0.42 : 1;
    pts.push([Math.cos(a) * hw * r, Math.sin(a) * hh * r]);
  }
  return pts;
}

// "over" blend onto a straight-alpha RGBA pixel
function blend(buf: Uint8ClampedArray, p: number, r: number, g: number, b: number, a: number): void {
  const da = buf[p + 3] / 255;
  const oa = a + da * (1 - a);
  if (oa <= 0) return;
  buf[p] = (r * a + buf[p] * da * (1 - a)) / oa;
  buf[p + 1] = (g * a + buf[p + 1] * da * (1 - a)) / oa;
  buf[p + 2] = (b * a + buf[p + 2] * da * (1 - a)) / oa;
  buf[p + 3] = oa * 255;
}

// ------------------------------------------------------------------ painted pictures
// A picture made by the Drawing AI (see-through background already cut away). It is kept with premultiplied alpha and a chain of
// half-size copies, so it stays clean when it is scaled, turned or mirrored, at any size, on every frame.
type MipLevel = { w: number; h: number; d: Uint8ClampedArray };
export type Bitmap = { w: number; h: number; levels: MipLevel[] };
const BITMAPS = new Map<string, Bitmap>();

export const hasBitmap = (key: string): boolean => BITMAPS.has(key);
export const clearBitmaps = (): void => BITMAPS.clear();

// `rgba` is straight (not premultiplied) 8-bit RGBA, w x h, as ffmpeg writes it.
export function registerBitmap(key: string, w: number, h: number, rgba: Uint8Array | Uint8ClampedArray): boolean {
  if (!(w >= 1 && h >= 1 && w <= 4096 && h <= 4096) || rgba.length < w * h * 4) return false;
  const base = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h * 4; i += 4) {
    const a = rgba[i + 3];
    base[i] = (rgba[i] * a + 127) / 255;
    base[i + 1] = (rgba[i + 1] * a + 127) / 255;
    base[i + 2] = (rgba[i + 2] * a + 127) / 255;
    base[i + 3] = a;
  }
  const levels: MipLevel[] = [{ w, h, d: base }];
  while (levels.length < 7) {
    const p = levels[levels.length - 1];
    if (p.w <= 2 && p.h <= 2) break;
    const nw = Math.max(1, p.w >> 1), nh = Math.max(1, p.h >> 1);
    const d = new Uint8ClampedArray(nw * nh * 4);
    for (let y = 0; y < nh; y++) {
      const ya = Math.min(p.h - 1, y * 2), yb = Math.min(p.h - 1, y * 2 + 1);
      for (let x = 0; x < nw; x++) {
        const xa = Math.min(p.w - 1, x * 2), xb = Math.min(p.w - 1, x * 2 + 1);
        const a = (ya * p.w + xa) * 4, b = (ya * p.w + xb) * 4, c = (yb * p.w + xa) * 4, e = (yb * p.w + xb) * 4, o = (y * nw + x) * 4;
        d[o] = (p.d[a] + p.d[b] + p.d[c] + p.d[e] + 2) >> 2;
        d[o + 1] = (p.d[a + 1] + p.d[b + 1] + p.d[c + 1] + p.d[e + 1] + 2) >> 2;
        d[o + 2] = (p.d[a + 2] + p.d[b + 2] + p.d[c + 2] + p.d[e + 2] + 2) >> 2;
        d[o + 3] = (p.d[a + 3] + p.d[b + 3] + p.d[c + 3] + p.d[e + 3] + 2) >> 2;
      }
    }
    levels.push({ w: nw, h: nh, d });
  }
  // many drawings in one video are fine, but a runaway list must not fill the memory
  if (BITMAPS.size >= 40) BITMAPS.delete(BITMAPS.keys().next().value as string);
  BITMAPS.set(key, { w, h, levels });
  return true;
}

function drawBitmap(buf: Uint8ClampedArray, w: number, h: number, s: Shape & { a: number }, U: number): void {
  const bm = s.bmp ? BITMAPS.get(s.bmp) : undefined;
  if (!bm) return;
  const hw = (s.w * U) / 2, hh = ((s.h ?? s.w) * U) / 2;
  if (hw < 0.5 || hh < 0.5) return;
  const cx = s.x * U, cy = s.y * U;
  const rad = ((s.rotate ?? 0) * Math.PI) / 180, cs = Math.cos(-rad), sn = Math.sin(-rad);
  const reach = Math.hypot(hw, hh) + 2;
  const x0 = Math.max(0, Math.floor(cx - reach)), x1 = Math.min(w - 1, Math.ceil(cx + reach));
  const y0 = Math.max(0, Math.floor(cy - reach)), y1 = Math.min(h - 1, Math.ceil(cy + reach));
  if (x1 < x0 || y1 < y0) return;
  // the half-size copy that is still at least as sharp as the screen needs
  const ratio = Math.max(bm.w / (2 * hw), bm.h / (2 * hh));
  let li = 0;
  while (li + 1 < bm.levels.length && ratio / 2 ** (li + 1) >= 1) li++;
  const L = bm.levels[li], D = L.d, LW = L.w, LH = L.h;
  const flip = s.flipX === true;
  for (let y = y0; y <= y1; y++) {
    const dy = y + 0.5 - cy;
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx;
      const lx = dx * cs - dy * sn, ly = dx * sn + dy * cs;
      if (lx < -hw - 1 || lx > hw + 1 || ly < -hh - 1 || ly > hh + 1) continue;
      let u = (lx + hw) / (2 * hw);
      if (flip) u = 1 - u;
      const tx = u * LW - 0.5, ty = ((ly + hh) / (2 * hh)) * LH - 0.5;
      const ix = Math.floor(tx), iy = Math.floor(ty), fx = tx - ix, fy = ty - iy;
      let r = 0, g = 0, b = 0, a = 0;
      // bilinear, with everything outside the picture counted as see-through (that softens the picture's own edge)
      for (let j = 0; j < 2; j++) {
        const yy = iy + j;
        if (yy < 0 || yy >= LH) continue;
        const wy = j ? fy : 1 - fy;
        for (let i = 0; i < 2; i++) {
          const xx = ix + i;
          if (xx < 0 || xx >= LW) continue;
          const wgt = wy * (i ? fx : 1 - fx);
          const q = (yy * LW + xx) * 4;
          r += D[q] * wgt; g += D[q + 1] * wgt; b += D[q + 2] * wgt; a += D[q + 3] * wgt;
        }
      }
      if (a < 1) continue;
      blend(buf, (y * w + x) * 4, (r * 255) / a, (g * 255) / a, (b * 255) / a, (a / 255) * s.a);
    }
  }
}

// A smooth vertical sky. Fast: one colour per row.
export function fillSky(buf: Uint8ClampedArray, w: number, h: number, stops: string[]): void {
  for (let y = 0; y < h; y++) {
    const k = (y / Math.max(1, h - 1)) * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(k));
    const [r1, g1, b1] = rgb(stops[i]), [r2, g2, b2] = rgb(stops[i + 1]);
    const f = k - i;
    const r = r1 + (r2 - r1) * f, g = g1 + (g2 - g1) * f, b = b1 + (b2 - b1) * f;
    for (let x = 0; x < w; x++) { const p = (y * w + x) * 4; buf[p] = r; buf[p + 1] = g; buf[p + 2] = b; buf[p + 3] = 255; }
  }
}

export const SKY_STOPS: Record<string, string[]> = {
  day: ["#3b82f6", "#6fb5ff", "#bfe3ff"],
  sunset: ["#2b1a55", "#a6406a", "#ff8a3d", "#ffd27a"],
  night: ["#03061a", "#0b1340", "#1c2a66"],
  space: ["#000000", "#05061a", "#10123a"],
  cave: ["#120c08", "#2a1e16", "#3a2a1e"],
  sea: ["#0a3f7a", "#1470b7", "#3fb0e8"],
  dawn: ["#2a2a6a", "#d96a8a", "#ffc58a"],
  storm: ["#1c212e", "#3a4258", "#5a6580"],
};
