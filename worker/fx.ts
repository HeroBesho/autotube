// Drawn (not pixel) expressions that sit next to the character: an emoji face in a pop-up bubble that shows how he feels,
// plus effects like floating hearts, sweat, tears, anger sparks and sparkles. Everything is made of smooth shapes.
import type { Shape } from "./vector";

type P = Partial<Shape> & Pick<Shape, "type" | "color">;
const sh = (x: number, y: number, w: number, o: P): Shape => ({ x, y, w, h: w, ...o });
const ease = (p: number) => { const c = 1.70158, q = p - 1; return 1 + (c + 1) * q * q * q + c * q * q; }; // pop with overshoot
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export type Face = "neutral" | "happy" | "laugh" | "sad" | "angry" | "shock" | "scared" | "confused" | "love" | "cool" | "sleepy" | "nervous" | "think" | "proud";
export const FACES: Face[] = ["neutral", "happy", "laugh", "sad", "angry", "shock", "scared", "confused", "love", "cool", "sleepy", "nervous", "think", "proud"];

export const FACE_FOR: Record<string, Face> = {
  neutral: "neutral", happy: "happy", excited: "laugh", laughing: "laugh", sad: "sad", angry: "angry", shocked: "shock", scared: "scared",
  confused: "confused", thinking: "think", love: "love", proud: "proud", sleepy: "sleepy", cool: "cool", nervous: "nervous",
};

const INK = "#2b1b0e";

// One round emoji face of radius R centred at (cx, cy). t is the time in seconds (for blinking, trembling and tears).
export function faceShapes(face: Face, cx: number, cy: number, R: number, t: number): Shape[] {
  const out: Shape[] = [];
  const angry = face === "angry";
  out.push(sh(cx, cy, R * 2, { type: "circle", color: angry ? "#ff6a4d" : "#ffe27a", color2: angry ? "#d62a1f" : "#ffa91f", grad: "radial", glow: R * 0.35, glowColor: angry ? "#ff3b1f" : "#ffd24a" }));
  out.push(sh(cx, cy, R * 2, { type: "ring", color: angry ? "#9b1b12" : "#c77a00", thick: R * 0.07 }));
  // a soft highlight on the top left
  out.push(sh(cx - R * 0.35, cy - R * 0.55, R * 0.55, { type: "ellipse", h: R * 0.28, color: "#ffffff", opacity: 0.35, rotate: -25 }));
  const ex = R * 0.38, ey = cy - R * 0.14;
  const blink = Math.pow(Math.max(0, Math.sin(t * 2.1 + 1)), 60) > 0.5 ? 0.12 : 1; // quick blink
  const eyeOpen = (x: number, big = 1) => [
    sh(x, ey, R * 0.26 * big, { type: "ellipse", h: R * 0.38 * big * blink, color: INK }),
    sh(x + R * 0.04, ey - R * 0.07 * big, R * 0.09 * big, { type: "circle", color: "#ffffff", opacity: blink > 0.5 ? 1 : 0 }),
  ];
  const arcEye = (x: number, up: boolean) => sh(x, ey + R * 0.08, R * 0.34, { type: "ring", color: INK, thick: R * 0.085, clip: up ? "top" : "bottom" });
  const brow = (x: number, rot: number, dy = -R * 0.34) => sh(x, ey + dy, R * 0.4, { type: "line", h: R * 0.09, color: INK, thick: R * 0.1, rotate: rot });
  const mouthY = cy + R * 0.3;
  switch (face) {
    case "neutral":
      out.push(...eyeOpen(cx - ex), ...eyeOpen(cx + ex));
      out.push(sh(cx, mouthY + R * 0.1, R * 0.5, { type: "line", color: INK, thick: R * 0.085 }));
      break;
    case "happy":
    case "proud":
      out.push(arcEye(cx - ex, true), arcEye(cx + ex, true));
      out.push(sh(cx, mouthY - R * 0.12, R * 0.78, { type: "ring", color: INK, thick: R * 0.095, clip: "bottom" }));
      out.push(sh(cx - R * 0.62, cy + R * 0.18, R * 0.3, { type: "ellipse", h: R * 0.18, color: "#ff7a7a", opacity: 0.55 }), sh(cx + R * 0.62, cy + R * 0.18, R * 0.3, { type: "ellipse", h: R * 0.18, color: "#ff7a7a", opacity: 0.55 }));
      break;
    case "laugh": {
      const shake = Math.sin(t * 22) * R * 0.015;
      out.push(arcEye(cx - ex + shake, true), arcEye(cx + ex + shake, true));
      out.push(sh(cx + shake, mouthY - R * 0.1, R * 0.86, { type: "circle", color: "#7a1f1f", clip: "bottom" }));
      out.push(sh(cx + shake, mouthY - R * 0.03, R * 0.74, { type: "rect", h: R * 0.16, color: "#ffffff" }));
      out.push(sh(cx + shake, mouthY + R * 0.3, R * 0.42, { type: "ellipse", h: R * 0.22, color: "#ff6f7f" }));
      // tears of joy
      for (const s of [-1, 1]) out.push(sh(cx + s * (ex + R * 0.28), ey + R * 0.28 + ((t * 0.9) % 1) * R * 0.3, R * 0.14, { type: "ellipse", h: R * 0.22, color: "#6fd0ff", opacity: 0.9 }));
      break;
    }
    case "sad":
      out.push(...eyeOpen(cx - ex), ...eyeOpen(cx + ex));
      out.push(brow(cx - ex, -18, -R * 0.36), brow(cx + ex, 18, -R * 0.36));
      out.push(sh(cx, mouthY + R * 0.28, R * 0.55, { type: "ring", color: INK, thick: R * 0.085, clip: "top" }));
      for (const s of [-1, 1]) {
        const f = (t * 0.8 + (s > 0 ? 0.4 : 0)) % 1;
        out.push(sh(cx + s * ex, ey + R * 0.25 + f * R * 0.8, R * 0.15, { type: "ellipse", h: R * 0.26, color: "#5ec8ff", opacity: 1 - f * 0.7 }));
      }
      break;
    case "angry":
      out.push(...eyeOpen(cx - ex, 0.85), ...eyeOpen(cx + ex, 0.85));
      out.push(brow(cx - ex, 24, -R * 0.3), brow(cx + ex, -24, -R * 0.3));
      out.push(sh(cx, mouthY + R * 0.2, R * 0.6, { type: "ring", color: INK, thick: R * 0.09, clip: "top" }));
      break;
    case "shock":
      for (const s of [-1, 1]) {
        out.push(sh(cx + s * ex, ey, R * 0.46, { type: "circle", color: "#ffffff" }), sh(cx + s * ex, ey, R * 0.46, { type: "ring", color: INK, thick: R * 0.05 }), sh(cx + s * ex, ey, R * 0.16, { type: "circle", color: INK }));
      }
      out.push(brow(cx - ex, -10, -R * 0.5), brow(cx + ex, 10, -R * 0.5));
      out.push(sh(cx, mouthY + R * 0.15, R * 0.32, { type: "ellipse", h: R * 0.46 + Math.sin(t * 8) * R * 0.02, color: "#6b1a1a" }));
      break;
    case "scared": {
      const tr = Math.sin(t * 40) * R * 0.012;
      for (const s of [-1, 1]) out.push(sh(cx + s * ex + tr, ey, R * 0.4, { type: "circle", color: "#ffffff" }), sh(cx + s * ex + tr, ey, R * 0.4, { type: "ring", color: INK, thick: R * 0.045 }), sh(cx + s * ex + tr, ey, R * 0.1, { type: "circle", color: INK }));
      out.push(brow(cx - ex, 14, -R * 0.45), brow(cx + ex, -14, -R * 0.45));
      out.push(sh(cx + tr, mouthY + R * 0.2, R * 0.6, { type: "ellipse", h: R * 0.2, color: "#6b1a1a" }));
      out.push(sh(cx + R * 0.78, cy - R * 0.3 + ((t * 0.7) % 1) * R * 0.4, R * 0.16, { type: "ellipse", h: R * 0.26, color: "#6fd0ff" }));
      break;
    }
    case "nervous":
      out.push(...eyeOpen(cx - ex), ...eyeOpen(cx + ex));
      out.push(brow(cx - ex, -12, -R * 0.4), brow(cx + ex, 12, -R * 0.4));
      out.push(sh(cx, mouthY + R * 0.08, R * 0.5, { type: "line", color: INK, thick: R * 0.085, rotate: -8 }));
      out.push(sh(cx + R * 0.72, cy - R * 0.2 + ((t * 0.6) % 1) * R * 0.5, R * 0.18, { type: "ellipse", h: R * 0.3, color: "#6fd0ff" }));
      break;
    case "confused":
    case "think":
      out.push(...eyeOpen(cx - ex), ...eyeOpen(cx + ex));
      out.push(brow(cx - ex, 0, -R * 0.34), brow(cx + ex, -22, -R * 0.46));
      out.push(sh(cx + R * 0.05, mouthY + R * 0.12, R * 0.42, { type: "line", color: INK, thick: R * 0.085, rotate: face === "think" ? 0 : 14 }));
      break;
    case "love":
      for (const s of [-1, 1]) out.push(sh(cx + s * ex, ey, R * 0.44 * (1 + 0.1 * Math.sin(t * 7)), { type: "star", points: 5, color: "#ff4d6d", glow: R * 0.2, glowColor: "#ff9eb5", spin: 0 }));
      out.push(sh(cx, mouthY - R * 0.1, R * 0.7, { type: "ring", color: INK, thick: R * 0.09, clip: "bottom" }));
      out.push(sh(cx - R * 0.62, cy + R * 0.18, R * 0.3, { type: "ellipse", h: R * 0.18, color: "#ff5f8f", opacity: 0.6 }), sh(cx + R * 0.62, cy + R * 0.18, R * 0.3, { type: "ellipse", h: R * 0.18, color: "#ff5f8f", opacity: 0.6 }));
      break;
    case "cool":
      out.push(sh(cx - ex, ey, R * 0.56, { type: "rect", h: R * 0.36, color: "#111118", color2: "#3a3a48", grad: "v", radius: R * 0.1 }), sh(cx + ex, ey, R * 0.56, { type: "rect", h: R * 0.36, color: "#111118", color2: "#3a3a48", grad: "v", radius: R * 0.1 }));
      out.push(sh(cx, ey - R * 0.04, R * 0.3, { type: "line", color: "#111118", thick: R * 0.07 }));
      out.push(sh(cx - ex - R * 0.1, ey - R * 0.08, R * 0.16, { type: "ellipse", h: R * 0.07, color: "#ffffff", opacity: 0.5, rotate: -20 }));
      out.push(sh(cx + R * 0.05, mouthY - R * 0.1, R * 0.66, { type: "ring", color: INK, thick: R * 0.09, clip: "bottom", rotate: -6 }));
      break;
    case "sleepy":
      out.push(sh(cx - ex, ey + R * 0.1, R * 0.34, { type: "ring", color: INK, thick: R * 0.085, clip: "bottom" }), sh(cx + ex, ey + R * 0.1, R * 0.34, { type: "ring", color: INK, thick: R * 0.085, clip: "bottom" }));
      out.push(sh(cx, mouthY + R * 0.12, R * 0.26 + Math.sin(t * 2) * R * 0.04, { type: "ellipse", h: R * 0.22, color: "#6b1a1a" }));
      out.push(sh(cx + R * 0.7, cy + R * 0.2, R * 0.3, { type: "circle", color: "#9fe3ff", opacity: 0.55 + 0.3 * Math.sin(t * 2) }));
      break;
  }
  return out;
}

// ------------------------------------------------------------------ bubble + effects around the head
export type Head = { x: number; top: number; w: number; dir: 1 | -1 }; // centre x and top y (percent of width units), width, side to put the bubble on

export function expressionShapes(emotion: string, t: number, head: Head, seed = 1): { back: Shape[]; front: Shape[] } {
  const face = FACE_FOR[emotion] ?? "neutral";
  const back: Shape[] = [], front: Shape[] = [];
  const u = clamp(head.w, 14, 40); // size unit
  const R = u * 0.3;
  const delay = 0.3;
  const p = clamp((t - delay) / 0.4, 0, 1);
  const out = t > delay ? ease(p) : 0;
  const bob = Math.sin(t * 2.6) * R * 0.08;
  const bx = head.x + head.dir * u * 0.85, by = head.top - R * 0.7 + bob;

  if (out > 0.02) {
    const s = out;
    // thought-bubble dots toward the head, then the bubble
    front.push(sh(head.x + head.dir * u * 0.36, head.top + R * 0.15, R * 0.2 * s, { type: "circle", color: "#ffffff", opacity: 0.95 }));
    front.push(sh(head.x + head.dir * u * 0.58, head.top - R * 0.3, R * 0.32 * s, { type: "circle", color: "#ffffff", opacity: 0.95 }));
    front.push(sh(bx, by, R * 2.7 * s, { type: "circle", color: "#ffffff", color2: "#eef3ff", grad: "v", glow: R * 0.5, glowColor: "#000000", opacity: 0.97 }));
    front.push(...faceShapes(face, bx, by, R * s * 1.05, t).map((x) => ({ ...x })));
  }

  // effects: each emotion has its own drawn extras, centred on the head
  const hx = head.x, hy = head.top + u * 0.35;
  const burst = (n: number, color: string, r0: number, r1: number, life = 1.4, w = u * 0.11, shape: P["type"] = "star") => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + seed + i * 0.4;
      const ph = (t * (0.6 + (i % 3) * 0.15) + i / n) % 1;
      const r = r0 + (r1 - r0) * ph;
      front.push(sh(hx + Math.cos(a) * r, hy + Math.sin(a) * r * 0.9, w * (1 - ph * 0.6), { type: shape, color, opacity: 1 - ph, glow: w * 0.8, glowColor: color, spin: 90, points: 4 }));
    }
    void life;
  };
  const rise = (n: number, make: (x: number, y: number, ph: number, i: number) => Shape) => {
    for (let i = 0; i < n; i++) {
      const ph = (t * 0.45 + i / n) % 1;
      front.push(make(hx + Math.sin(i * 2.4 + t) * u * 0.55 + Math.sin(ph * 6 + i) * u * 0.06, hy + u * 0.4 - ph * u * 1.6, ph, i));
    }
  };
  switch (emotion) {
    case "happy": case "proud": burst(7, "#ffe066", u * 0.65, u * 1.15); break;
    case "excited": case "laughing":
      burst(10, "#ffd23f", u * 0.6, u * 1.35);
      burst(6, "#ff6fb5", u * 0.7, u * 1.3, 1.4, u * 0.06, "circle");
      break;
    case "love":
      rise(6, (x, y, ph) => ({ type: "star", points: 5, x, y, w: u * 0.18 * (1 - ph * 0.4), h: u * 0.18 * (1 - ph * 0.4), color: "#ff4d6d", glow: u * 0.1, glowColor: "#ff9eb5", opacity: 1 - ph * ph, spin: 0 }));
      break;
    case "sad": {
      // a little rain cloud over the head
      const cx = hx, cy = head.top - u * 0.15;
      for (const [dx, dy, w] of [[-0.22, 0.02, 0.34], [0, -0.06, 0.42], [0.22, 0.02, 0.34]] as number[][]) front.push(sh(cx + dx * u, cy + dy * u, w * u, { type: "circle", color: "#9aa3b5", color2: "#6c7488", grad: "v" }));
      for (let i = 0; i < 5; i++) { const ph = (t * 1.3 + i * 0.2) % 1; front.push(sh(cx + (i - 2) * u * 0.14, cy + u * 0.12 + ph * u * 0.7, u * 0.04, { type: "ellipse", h: u * 0.12, color: "#6fc3ff", opacity: 1 - ph })); }
      break;
    }
    case "angry":
      for (let i = 0; i < 4; i++) {
        const a = -Math.PI / 2 + (i - 1.5) * 0.55, r = u * (0.62 + 0.06 * Math.sin(t * 14 + i));
        front.push(sh(hx + Math.cos(a) * r, hy + Math.sin(a) * r * 0.9 - u * 0.15, u * 0.2, { type: "tri", h: u * 0.34, color: "#ff5a1f", color2: "#ffd23f", grad: "v", rotate: (a * 180) / Math.PI + 90, glow: u * 0.12, glowColor: "#ff3b1f" }));
      }
      break;
    case "shocked":
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2, ph = clamp(t / 0.5, 0, 1);
        back.push(sh(hx + Math.cos(a) * u * (0.8 + 0.25 * ph), hy + Math.sin(a) * u * (0.8 + 0.25 * ph) * 0.9, u * 0.3, { type: "line", h: u * 0.05, color: "#ffffff", thick: u * 0.045, rotate: (a * 180) / Math.PI, opacity: 0.8 * (1 - ph * 0.6) }));
      }
      break;
    case "scared":
      back.push(sh(hx, hy, u * 2.2, { type: "circle", color: "#7a4bd6", opacity: 0.22 + 0.1 * Math.sin(t * 6), glow: u * 0.5, glowColor: "#4b2a9b", fill: 0.4 }));
      break;
    case "nervous":
      for (let i = 0; i < 3; i++) { const ph = (t * 0.9 + i / 3) % 1; front.push(sh(hx + (i - 1) * u * 0.4, head.top + u * 0.05 + ph * u * 0.3, u * 0.07, { type: "ellipse", h: u * 0.12, color: "#6fd0ff", opacity: 1 - ph })); }
      break;
    case "sleepy":
      rise(3, (x, y, ph, i) => ({ type: "rect", x: head.x + head.dir * u * 0.3 + i * u * 0.18, y: y - u * 0.3, w: u * (0.12 + i * 0.04), h: u * (0.12 + i * 0.04), color: "#cfe3ff", opacity: 1 - ph, rotate: 12 + ph * 20, radius: u * 0.02, glow: u * 0.05, glowColor: "#9fc5ff" }));
      break;
    case "thinking": case "confused":
      for (let i = 0; i < 3; i++) front.push(sh(head.x - head.dir * u * 0.55 + i * u * 0.0, head.top - u * 0.1 - i * u * 0.12 + Math.sin(t * 3 + i) * u * 0.02, u * (0.07 + i * 0.03), { type: "circle", color: "#ffffff", opacity: 0.9 }));
      break;
    case "cool":
      for (let i = 0; i < 2; i++) { const ph = (t * 0.7 + i * 0.5) % 1; front.push(sh(hx + (i ? 0.6 : -0.6) * u, hy - u * 0.1, u * 0.2 * (0.4 + ph), { type: "star", points: 4, color: "#9fe6ff", opacity: 1 - ph, glow: u * 0.1, glowColor: "#6fd0ff", spin: 120 })); }
      break;
  }
  return { back, front };
}
