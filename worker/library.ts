import { MASTERS } from "./masters";
// Ready-drawn things, made of shapes in a 100x100 box. The writer can use them by name ({"type":"car","x":30,"y":75,"size":28})
// and the person's saved drawings from the Training tab are added to the same list.
type S = Record<string, unknown>;
const c = (x: number, y: number, w: number, color: string, o: S = {}): S => ({ type: "circle", x, y, w, color, ...o });
const r = (x: number, y: number, w: number, h: number, color: string, o: S = {}): S => ({ type: "rect", x, y, w, h, color, ...o });
const e = (x: number, y: number, w: number, h: number, color: string, o: S = {}): S => ({ type: "ellipse", x, y, w, h, color, ...o });
const p = (pts: number[][], color: string, o: S = {}): S => ({ type: "poly", pts, color, ...o });

export const KITS: Record<string, S[]> = {
  car: [e(50, 88, 90, 8, "#000000", { opacity: 0.25 }), r(50, 62, 96, 26, "#e53935", { color2: "#a02020", grad: "v", radius: 10 }), p([[20, 50], [33, 28], [67, 28], [82, 50]], "#e53935", { color2: "#b82a28", grad: "v" }), p([[28, 48], [37, 32], [48, 32], [48, 48]], "#bfe8ff"), p([[52, 48], [52, 32], [64, 32], [74, 48]], "#bfe8ff"), c(24, 78, 22, "#15151a"), c(24, 78, 10, "#c8c8d0"), c(76, 78, 22, "#15151a"), c(76, 78, 10, "#c8c8d0"), c(94, 62, 7, "#fff6a0", { glow: 14, glowColor: "#ffe066" }), r(8, 66, 6, 6, "#ff5a5a")],
  rocket: [p([[50, 4], [64, 30], [64, 70], [36, 70], [36, 30]], "#f4f6fb", { color2: "#c9d2e6", grad: "v" }), c(50, 36, 18, "#5ec8ff", { glow: 6, glowColor: "#9fe6ff" }), c(50, 36, 18, "#2b3a55", { opacity: 0.0 }), p([[36, 56], [18, 82], [36, 74]], "#e53935"), p([[64, 56], [82, 82], [64, 74]], "#e53935"), p([[38, 70], [62, 70], [50, 100]], "#ffb300", { color2: "#ff5a1f", grad: "v", glow: 10, glowColor: "#ff7a00", flicker: 0.4 }), r(50, 70, 28, 5, "#c9d2e6")],
  coin: [c(50, 50, 90, "#ffc300", { color2: "#ff9d00", grad: "radial", glow: 12, glowColor: "#ffd84a" }), { type: "ring", x: 50, y: 50, w: 72, color: "#b86e00", thick: 4 }, p([[50, 22], [58, 42], [78, 44], [62, 57], [68, 77], [50, 66], [32, 77], [38, 57], [22, 44], [42, 42]], "#ffe27a")],
  trophy: [p([[24, 14], [76, 14], [70, 50], [30, 50]], "#ffc300", { color2: "#ff9d00", grad: "v", glow: 8, glowColor: "#ffd84a" }), { type: "ring", x: 20, y: 28, w: 22, color: "#ffc300", thick: 4 }, { type: "ring", x: 80, y: 28, w: 22, color: "#ffc300", thick: 4 }, r(50, 60, 12, 16, "#e0a000"), r(50, 80, 40, 10, "#7a4b1f", { radius: 3 }), r(50, 90, 52, 8, "#5b3512", { radius: 3 }), { type: "star", x: 50, y: 32, w: 18, color: "#fff2b0", points: 5 }],
  crown: [p([[10, 78], [10, 30], [30, 54], [50, 20], [70, 54], [90, 30], [90, 78]], "#ffc300", { color2: "#ff9d00", grad: "v", glow: 10, glowColor: "#ffd84a" }), r(50, 82, 80, 10, "#e0a000", { radius: 3 }), c(10, 28, 10, "#ff4d6d"), c(50, 18, 10, "#5ec8ff"), c(90, 28, 10, "#6bd66b"), c(30, 82, 6, "#ff4d6d"), c(70, 82, 6, "#5ec8ff")],
  controller: [r(50, 55, 88, 40, "#3a3f55", { color2: "#1f2335", grad: "v", radius: 18 }), c(18, 75, 26, "#2b2f45"), c(82, 75, 26, "#2b2f45"), r(28, 50, 18, 6, "#c9d2e6", { radius: 2 }), r(28, 50, 6, 18, "#c9d2e6", { radius: 2 }), c(68, 56, 9, "#ff5a5a", { glow: 4, glowColor: "#ff5a5a" }), c(80, 46, 9, "#5ec8ff", { glow: 4, glowColor: "#5ec8ff" }), c(80, 66, 9, "#6bd66b", { glow: 4, glowColor: "#6bd66b" }), c(92, 56, 9, "#ffd84a", { glow: 4, glowColor: "#ffd84a" }), c(40, 70, 12, "#14151f"), c(60, 70, 12, "#14151f")],
  castle: [r(50, 66, 70, 52, "#b9b1c9", { color2: "#8d86a3", grad: "v" }), r(18, 52, 22, 74, "#a79fbb", { color2: "#7f7897", grad: "v" }), r(82, 52, 22, 74, "#a79fbb", { color2: "#7f7897", grad: "v" }), p([[4, 18], [18, 0], [32, 18]], "#e53935"), p([[68, 18], [82, 0], [96, 18]], "#e53935"), p([[38, 36], [50, 20], [62, 36]], "#e53935"), e(50, 80, 18, 30, "#3a2a1a", { clip: undefined }), r(50, 40, 8, 12, "#ffe27a", { glow: 5, glowColor: "#ffd84a" }), r(18, 40, 6, 10, "#ffe27a"), r(82, 40, 6, 10, "#ffe27a")],
  sword: [p([[46, 4], [54, 4], [56, 62], [44, 62]], "#e8eef7", { color2: "#aab6c9", grad: "v", glow: 6, glowColor: "#bfe8ff" }), r(50, 64, 40, 7, "#ffc300", { radius: 2 }), r(50, 80, 9, 22, "#7a4b1f", { radius: 2 }), c(50, 94, 12, "#ffc300")],
  gem: [p([[50, 90], [8, 38], [26, 12], [74, 12], [92, 38]], "#38d9ff", { color2: "#1a7fd6", grad: "v", glow: 12, glowColor: "#7aeaff" }), p([[26, 12], [50, 38], [74, 12]], "#b8f3ff", { opacity: 0.8 }), p([[8, 38], [50, 38], [50, 90]], "#ffffff", { opacity: 0.18 })],
  key: [{ type: "ring", x: 24, y: 50, w: 34, color: "#ffc300", thick: 9, glow: 5, glowColor: "#ffd84a" }, r(60, 50, 56, 9, "#ffc300"), r(80, 62, 8, 14, "#ffc300"), r(92, 62, 8, 10, "#ffc300")],
  flower: [r(50, 70, 6, 56, "#3fa34d"), e(36, 78, 22, 10, "#3fa34d", { rotate: -25 }), e(64, 66, 22, 10, "#3fa34d", { rotate: 25 }), ...[0, 72, 144, 216, 288].map((a) => e(50 + 20 * Math.sin((a * Math.PI) / 180), 30 - 20 * Math.cos((a * Math.PI) / 180), 22, 22, "#ff7aa8", { color2: "#ff4d8a", grad: "radial" })), c(50, 30, 18, "#ffd84a", { color2: "#ff9d00", grad: "radial" })],
  robot: [r(50, 20, 40, 34, "#c9d2e6", { color2: "#8d99b3", grad: "v", radius: 10 }), r(50, 6, 4, 10, "#8d99b3"), c(50, 3, 8, "#ff5a5a", { glow: 6, glowColor: "#ff5a5a", pulse: 0.5 }), c(40, 20, 10, "#38d9ff", { glow: 5, glowColor: "#9fe6ff" }), c(60, 20, 10, "#38d9ff", { glow: 5, glowColor: "#9fe6ff" }), r(50, 31, 22, 4, "#3a3f55", { radius: 2 }), r(50, 60, 52, 40, "#aab6c9", { color2: "#7f8aa3", grad: "v", radius: 8 }), c(50, 60, 14, "#38d9ff", { opacity: 0.8, glow: 6, glowColor: "#9fe6ff" }), r(16, 60, 12, 34, "#8d99b3", { radius: 5 }), r(84, 60, 12, 34, "#8d99b3", { radius: 5 }), r(38, 90, 14, 18, "#7f8aa3", { radius: 4 }), r(62, 90, 14, 18, "#7f8aa3", { radius: 4 })],
  laptop: [r(50, 38, 74, 46, "#2b2f45", { radius: 5 }), r(50, 38, 66, 38, "#38d9ff", { color2: "#1a7fd6", grad: "v", radius: 3, glow: 6, glowColor: "#7aeaff" }), p([[8, 64], [92, 64], [100, 80], [0, 80]], "#c9d2e6", { color2: "#8d99b3", grad: "v" }), r(50, 72, 20, 3, "#8d99b3", { radius: 1 })],
  phone: [r(50, 50, 44, 92, "#1b1e2e", { radius: 10 }), r(50, 50, 38, 80, "#38d9ff", { color2: "#8b5cf6", grad: "v", radius: 6, glow: 6, glowColor: "#9fe6ff" }), r(50, 12, 12, 3, "#1b1e2e", { radius: 2 })],
  bulb: [c(50, 36, 56, "#ffe27a", { color2: "#ffb300", grad: "radial", glow: 24, glowColor: "#ffd84a", pulse: 0.1 }), r(50, 70, 22, 10, "#aab6c9", { radius: 3 }), r(50, 80, 18, 8, "#8d99b3", { radius: 3 }), { type: "line", x: 44, y: 34, w: 8, color: "#ffffff", thick: 2, rotate: 60, opacity: 0.6 }],
  book: [p([[6, 24], [48, 30], [48, 88], [6, 82]], "#3b82f6", { color2: "#1d4ed8", grad: "v" }), p([[94, 24], [52, 30], [52, 88], [94, 82]], "#60a5fa", { color2: "#2563eb", grad: "v" }), r(50, 60, 3, 58, "#1e3a8a"), r(26, 50, 30, 3, "#ffffff", { opacity: 0.6, rotate: 6 }), r(74, 50, 30, 3, "#ffffff", { opacity: 0.6, rotate: -6 })],
  camera: [r(50, 56, 84, 52, "#2b2f45", { radius: 10 }), r(30, 28, 24, 10, "#3a3f55", { radius: 3 }), c(50, 56, 34, "#14151f"), c(50, 56, 26, "#38d9ff", { color2: "#1a4fa0", grad: "radial", glow: 6, glowColor: "#7aeaff" }), c(44, 50, 8, "#ffffff", { opacity: 0.5 }), c(82, 40, 6, "#ff5a5a")],
  headphones: [{ type: "ring", x: 50, y: 50, w: 70, color: "#3a3f55", thick: 7, clip: "top" }, r(16, 56, 18, 32, "#ff5a8a", { radius: 8 }), r(84, 56, 18, 32, "#ff5a8a", { radius: 8 })],
  pizza: [p([[50, 94], [6, 22], [94, 22]], "#ffc66b", { color2: "#f0a030", grad: "v" }), r(50, 25, 88, 9, "#c77a1f", { radius: 4 }), c(38, 44, 12, "#e53935"), c(60, 40, 12, "#e53935"), c(50, 62, 11, "#e53935"), c(46, 30, 6, "#3fa34d"), c(66, 54, 6, "#3fa34d")],
};

export const KIT_NAMES = [...new Set([...Object.keys(MASTERS), ...Object.keys(KITS)])];
let userKits: Record<string, S[]> = {};
export function setUserKits(k: Record<string, S[]>): void { userKits = k; }
export const allKitNames = (): string[] => [...KIT_NAMES, ...Object.keys(userKits)];
export const kitShapes = (name: string): S[] | undefined => userKits[name] ?? MASTERS[name] ?? KITS[name];
// The person's painted drawings (Training tab, "Paint real art"): a stored picture instead of shapes.
export type ImageKit = { name: string; path: string; w: number; h: number };
export const imageKits = (): ImageKit[] =>
  Object.entries(userKits).flatMap(([name, shapes]) => {
    const f = shapes[0] as { type?: unknown; path?: unknown; w?: unknown; h?: unknown } | undefined;
    if (!f || f.type !== "image" || typeof f.path !== "string") return [];
    return [{ name, path: f.path, w: Math.max(8, Math.min(2048, Math.round(Number(f.w)) || 512)), h: Math.max(8, Math.min(2048, Math.round(Number(f.h)) || 512)) }];
  });
