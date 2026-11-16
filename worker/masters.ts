// Hand-finished illustrations of the things people ask for most. They use the same curve engine as the AI drawings,
// so they look like the AI's best work: the Training tab uses them for these subjects, and videos use them by name.
type S = Record<string, unknown>;
const f = (n: number) => Math.round(n * 10) / 10;
const polar = (cx: number, cy: number, r: number, deg: number): [number, number] => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];
const shadow = (w = 60): S => ({ type: "ellipse", x: 50, y: 93, w, h: 7, color: "#000000", opacity: 0.22, feather: 4 });

function sun(): S[] {
  const out: S[] = [{ type: "circle", x: 50, y: 50, w: 100, color: "#ffd54a", opacity: 0.22, feather: 12 }, { type: "circle", x: 50, y: 50, w: 82, color: "#ffe27a", opacity: 0.25, feather: 8 }];
  for (let i = 0; i < 16; i++) {
    const a = i * 22.5, long = i % 2 === 0;
    const tip = polar(50, 50, long ? 49 : 41, a), b1 = polar(50, 50, 29, a - (long ? 8 : 7)), b2 = polar(50, 50, 29, a + (long ? 8 : 7));
    const m1 = polar(50, 50, 40, a - 5), m2 = polar(50, 50, 40, a + 5);
    out.push({ type: "path", d: `M${f(b1[0])} ${f(b1[1])} Q${f(m1[0])} ${f(m1[1])} ${f(tip[0])} ${f(tip[1])} Q${f(m2[0])} ${f(m2[1])} ${f(b2[0])} ${f(b2[1])} Z`, color: long ? "#ffd23f" : "#ffe27a", color2: long ? "#ff9f1c" : "#ffc233", grad: "radial", stroke: long ? "#e8890c" : "#f0a82a", strokeW: 0.8 });
  }
  out.push({ type: "circle", x: 50, y: 50, w: 56, color: "#fff3a0", color2: "#ffb300", grad: "radial", glow: 10, glowColor: "#ffd54a", polish: false });
  out.push({ type: "path", d: "M50 22 A28 28 0 1 1 49.9 22 Z", color: "none", fill: "none", stroke: "#e8890c", strokeW: 1.2 });
  out.push({ type: "path", d: "M30 60 A24 24 0 0 0 60 76 A28 28 0 0 1 30 60 Z", color: "#ff8f1f", opacity: 0.3, feather: 3 });
  out.push({ type: "ellipse", x: 38, y: 38, w: 16, h: 9, rotate: -35, color: "#ffffff", opacity: 0.75, feather: 2 });
  out.push({ type: "sparkle", x: 86, y: 18, size: 5 }, { type: "sparkle", x: 12, y: 84, size: 4 });
  return out;
}

function star(): S[] {
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) pts.push(polar(50, 54, i % 2 === 0 ? 44 : 22, -90 + i * 36));
  const inner: [number, number][] = pts.map((p, i) => polar(50, 54, i % 2 === 0 ? 30 : 15, -90 + i * 36));
  return [shadow(50), { type: "circle", x: 50, y: 52, w: 90, color: "#ffd54a", opacity: 0.1, feather: 16 },
    { type: "blob", pts, color: "#ffd84a", color2: "#ff9f1c", grad: "radial", glow: 6, glowColor: "#ffe27a" },
    { type: "blob", pts: inner, color: "#ffee9a", opacity: 0.55, feather: 3 },
    { type: "ellipse", x: 38, y: 36, w: 13, h: 7, rotate: -40, color: "#ffffff", opacity: 0.8, feather: 1.5 },
    { type: "sparkle", x: 86, y: 16, size: 5 }, { type: "sparkle", x: 12, y: 30, size: 3.5 }, { type: "sparkle", x: 84, y: 82, size: 3 }];
}

function heart(): S[] {
  return [shadow(46), { type: "circle", x: 50, y: 48, w: 90, color: "#ff7a9c", opacity: 0.1, feather: 16 },
    { type: "path", d: "M50 90 C18 66 6 46 12 30 C18 12 42 12 50 30 C58 12 82 12 88 30 C94 46 82 66 50 90 Z", color: "#ff6b8e", color2: "#d81b5b", grad: "radial", stroke: "#9c1245", strokeW: 1.3, glow: 5, glowColor: "#ff9ab3" },
    { type: "path", d: "M62 30 C74 24 84 34 82 46 C80 58 70 70 56 80 C74 66 76 44 62 30 Z", color: "#9c1245", opacity: 0.28, feather: 4 },
    { type: "ellipse", x: 28, y: 33, w: 14, h: 8, rotate: -38, color: "#ffffff", opacity: 0.85, feather: 1.5 },
    { type: "ellipse", x: 20, y: 44, w: 4, h: 3, rotate: -38, color: "#ffffff", opacity: 0.7, feather: 0.8 },
    { type: "sparkle", x: 88, y: 14, size: 5 }, { type: "sparkle", x: 10, y: 80, size: 3.5 }];
}

function cloud(): S[] {
  return [shadow(56),
    { type: "path", d: "M20 78 C4 78 2 52 22 50 C20 30 44 22 56 34 C66 20 92 28 88 50 C102 54 98 78 82 78 Z", color: "#ffffff", color2: "#cfe3ff", grad: "v", stroke: "#8fb0dd", strokeW: 1.3 },
    { type: "path", d: "M14 66 C24 76 70 80 92 66 C94 74 90 78 80 78 L20 78 C14 78 12 72 14 66 Z", color: "#9db9e6", opacity: 0.4, feather: 3 },
    { type: "ellipse", x: 38, y: 36, w: 16, h: 7, rotate: -20, color: "#ffffff", opacity: 0.95, feather: 1.5 },
    { type: "ellipse", x: 74, y: 40, w: 9, h: 5, rotate: -20, color: "#ffffff", opacity: 0.9, feather: 1.2 },
    { type: "sparkle", x: 90, y: 16, size: 4 }];
}

function moon(): S[] {
  return [{ type: "circle", x: 50, y: 50, w: 90, color: "#ffe9a8", opacity: 0.12, feather: 16 },
    { type: "path", d: "M60 8 A42 42 0 1 0 90 66 A34 34 0 1 1 60 8 Z", color: "#fff1b8", color2: "#f2c75c", grad: "d", stroke: "#c99a2e", strokeW: 1.3, glow: 8, glowColor: "#ffe9a8" },
    { type: "path", d: "M60 8 A42 42 0 0 0 20 40 A34 34 0 0 1 60 8 Z", color: "#ffffff", opacity: 0.45, feather: 3 },
    { type: "ellipse", x: 30, y: 62, w: 9, h: 7, color: "#d9a93c", opacity: 0.4, feather: 0.8 },
    { type: "ellipse", x: 40, y: 78, w: 6, h: 5, color: "#d9a93c", opacity: 0.4, feather: 0.8 },
    { type: "ellipse", x: 24, y: 44, w: 5, h: 4, color: "#d9a93c", opacity: 0.4, feather: 0.8 },
    { type: "sparkle", x: 80, y: 28, size: 6 }, { type: "sparkle", x: 66, y: 52, size: 3.5 }, { type: "sparkle", x: 88, y: 56, size: 3 }];
}

function fire(): S[] {
  return [shadow(50), { type: "circle", x: 50, y: 58, w: 86, color: "#ff8a3d", opacity: 0.12, feather: 16 },
    { type: "path", d: "M50 4 C58 22 82 36 80 62 C78 82 64 94 50 94 C36 94 20 82 20 62 C20 46 32 38 36 24 C40 32 44 34 47 36 C46 26 46 14 50 4 Z", color: "#ff6a2b", color2: "#d62718", grad: "v", stroke: "#a31a10", strokeW: 1.2, glow: 8, glowColor: "#ff9a4d" },
    { type: "path", d: "M50 34 C56 48 70 56 68 70 C66 82 58 88 50 88 C42 88 34 82 32 70 C30 60 38 54 42 46 C44 52 47 54 48 56 C48 48 48 40 50 34 Z", color: "#ffb02e", color2: "#ff7a1f", grad: "v", polish: false },
    { type: "path", d: "M50 58 C55 66 62 70 60 78 C59 85 55 88 50 88 C45 88 41 85 40 78 C38 72 45 68 47 64 C48 62 49 60 50 58 Z", color: "#fff2a0", color2: "#ffd54a", grad: "v", polish: false },
    { type: "ellipse", x: 34, y: 56, w: 5, h: 12, rotate: 12, color: "#ffffff", opacity: 0.55, feather: 1.5 },
    { type: "sparkle", x: 84, y: 22, size: 4, color: "#ffd89a" }, { type: "sparkle", x: 14, y: 40, size: 3, color: "#ffd89a" }];
}

function tree(): S[] {
  return [shadow(52), { type: "tube", pts: [[50, 92], [50, 74], [52, 58]], w: 11, color: "#a0662c" },
    { type: "tube", pts: [[51, 74], [62, 62]], w: 4, color: "#a0662c" },
    { type: "blob", pts: [[10, 52], [14, 36], [30, 28], [50, 26], [70, 28], [86, 36], [90, 52], [76, 64], [50, 68], [24, 64]], color: "#3fb55a", color2: "#1f7a3a", grad: "v" },
    { type: "blob", pts: [[22, 40], [34, 20], [50, 12], [66, 20], [78, 40], [64, 50], [50, 52], [36, 50]], color: "#59cf6e", color2: "#2e9a4b", grad: "v" },
    { type: "blob", pts: [[34, 24], [42, 12], [50, 8], [60, 14], [66, 26], [54, 32], [42, 32]], color: "#7fe08a", color2: "#43b25a", grad: "v" },
    { type: "ellipse", x: 38, y: 24, w: 14, h: 7, rotate: -30, color: "#d9ffd6", opacity: 0.6, feather: 2 },
    { type: "ellipse", x: 22, y: 46, w: 10, h: 5, rotate: -30, color: "#d9ffd6", opacity: 0.4, feather: 2 },
    { type: "circle", x: 30, y: 52, w: 7, color: "#ff5a5f" }, { type: "circle", x: 70, y: 44, w: 7, color: "#ff5a5f" }, { type: "circle", x: 56, y: 58, w: 7, color: "#ff5a5f" },
    { type: "sparkle", x: 88, y: 14, size: 4 }];
}

function rainbow(): S[] {
  const cols = ["#ff4d4d", "#ff9f1c", "#ffd93d", "#4cd964", "#4aa8ff", "#8e5bff"];
  const out: S[] = [{ type: "ellipse", x: 50, y: 88, w: 86, h: 6, color: "#000000", opacity: 0.15, feather: 3 }];
  cols.forEach((c, i) => {
    const r = 44 - i * 5.6;
    out.push({ type: "path", d: `M${f(50 - r)} 78 A${f(r)} ${f(r)} 0 0 1 ${f(50 + r)} 78`, fill: "none", stroke: c, strokeW: 6.2 });
  });
  out.push({ type: "path", d: "M16 78 A34 34 0 0 1 50 44", fill: "none", stroke: "#ffffff", strokeW: 1.2, opacity: 0.4, feather: 0.8 });
  out.push({ type: "path", d: "M2 80 C-2 66 14 62 18 70 C26 62 38 68 34 80 Z", color: "#ffffff", color2: "#cfe3ff", grad: "v", stroke: "#8fb0dd", strokeW: 1.1 });
  out.push({ type: "path", d: "M98 80 C102 66 86 62 82 70 C74 62 62 68 66 80 Z", color: "#ffffff", color2: "#cfe3ff", grad: "v", stroke: "#8fb0dd", strokeW: 1.1 });
  out.push({ type: "sparkle", x: 50, y: 20, size: 5 }, { type: "sparkle", x: 18, y: 30, size: 3.5 }, { type: "sparkle", x: 84, y: 28, size: 3 });
  return out;
}

export const MASTERS: Record<string, S[]> = { sun: sun(), star: star(), heart: heart(), cloud: cloud(), moon: moon(), fire: fire(), tree: tree(), rainbow: rainbow() };

const WORDS: Record<string, string> = { sun: "sun", sunshine: "sun", sunny: "sun", star: "star", stars: "star", heart: "heart", hearts: "heart", love: "heart", cloud: "cloud", clouds: "cloud", moon: "moon", crescent: "moon", fire: "fire", flame: "fire", flames: "fire", campfire: "fire", tree: "tree", trees: "tree", rainbow: "rainbow" };

// Any simple request for one of these things ("sun", "a big shining sun", "draw me a cute moon", "sun with rays") gets the hand-finished version.
// Only a request that adds a character, an action or a second subject ("sun wearing sunglasses", "sun and moon") goes to the AI.
const COMPLEX = new Set(["wearing", "holding", "riding", "playing", "next", "beside", "behind", "and", "plus", "eating", "sleeping", "dancing", "face", "character", "cartoon", "person", "girl", "boy", "cat", "dog", "house", "castle", "mountain", "sunglasses", "hat", "smiling", "smile", "happy", "sad"]);
export function masterFor(prompt: string): { name: string; shapes: S[] } | null {
  const w = prompt.toLowerCase().replace(/[^a-z ]/g, " ").split(/\s+/).filter(Boolean);
  if (w.length === 0 || w.length > 7 || w.some((x) => COMPLEX.has(x))) return null;
  const hit = [...new Set(w.map((x) => WORDS[x]).filter(Boolean))];
  if (hit.length !== 1) return null;
  return { name: hit[0], shapes: MASTERS[hit[0]] };
}
