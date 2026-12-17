// Scenes drawn by code (no painting AI): flat, thick-outlined cartoon backgrounds and big symbols like the reference videos.
// They cost no free quota, never come out wrong, and always look the same in every video.
export type VectorType = "landscape" | "stage" | "sunburst" | "questions" | "numbers" | "globe" | "vs";
export type VectorSpec = { type: VectorType; text?: string; text2?: string };
export const VECTOR_TYPES: VectorType[] = ["landscape", "stage", "sunburst", "questions", "numbers", "globe", "vs"];
// these already show the thing the line is about, so no painted object is added on top
export const VECTOR_IS_SUBJECT = new Set<VectorType>(["questions", "numbers", "globe", "vs"]);

const OUT = "#2b2b3d";
const esc = (s: string) => s.replace(/[<>&"']/g, "");
const rnd = (k: number) => Math.abs(Math.sin(k * 12.9898 + 4.1) * 43758.5453) % 1;
const FONT = "font-family=\"'Fredoka','Baloo 2','DejaVu Sans','Arial Rounded MT Bold',Arial,sans-serif\" font-weight=\"900\"";

const rays = (cx: number, cy: number, n: number, c: string, op: number) => {
  const R = 2600, out: string[] = [];
  for (let k = 0; k < n; k += 2) {
    const a0 = (k / n) * Math.PI * 2, a1 = ((k + 1) / n) * Math.PI * 2;
    out.push(`<polygon points="${cx},${cy} ${cx + R * Math.cos(a0)},${cy + R * Math.sin(a0)} ${cx + R * Math.cos(a1)},${cy + R * Math.sin(a1)}" fill="${c}" fill-opacity="${op}"/>`);
  }
  return out.join("");
};
const cloud = (x: number, y: number, s: number) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#fff" stroke="${OUT}" stroke-width="${8 / s}" stroke-linejoin="round"><path d="M0,60 a40,40 0 0 1 20,-72 a60,60 0 0 1 112,-10 a46,46 0 0 1 36,82 z"/></g>`;
const tree = (x: number, y: number, s: number) => `<g transform="translate(${x} ${y}) scale(${s})" stroke="${OUT}" stroke-width="${9 / s}" stroke-linejoin="round"><rect x="-16" y="0" width="32" height="130" rx="10" fill="#c98a4b"/><circle cx="0" cy="-30" r="90" fill="#35c98b"/></g>`;
const star = (x: number, y: number, r: number, c: string) => `<path d="M${x},${y - r} L${x + r * 0.3},${y - r * 0.3} L${x + r},${y} L${x + r * 0.3},${y + r * 0.3} L${x},${y + r} L${x - r * 0.3},${y + r * 0.3} L${x - r},${y} L${x - r * 0.3},${y - r * 0.3} Z" fill="${c}"/>`;
const bigText = (t: string, x: number, y: number, size: number, fill: string, stroke = OUT, sw = 22) =>
  `<text x="${x}" y="${y}" text-anchor="middle" ${FONT} font-size="${size}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" paint-order="stroke">${esc(t)}</text>`;
const floor = (y: number, c = "#f3cf94") => `<rect x="0" y="${y}" width="1080" height="${1920 - y}" fill="${c}"/><line x1="0" y1="${y}" x2="1080" y2="${y}" stroke="${OUT}" stroke-width="9"/><ellipse cx="540" cy="${y + 150}" rx="360" ry="70" fill="#fff" fill-opacity="0.35"/>`;

function body(v: VectorSpec): string {
  switch (v.type) {
    case "landscape":
      return `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fd3ff"/><stop offset="1" stop-color="#d8f1ff"/></linearGradient></defs>
<rect width="1080" height="1920" fill="url(#sky)"/>
<circle cx="840" cy="250" r="95" fill="#ffd43b" stroke="${OUT}" stroke-width="9"/>
${cloud(110, 230, 1.5)}${cloud(520, 120, 1)}${cloud(300, 560, 1.1)}
<path d="M0,1150 Q270,980 540,1100 T1080,1060 L1080,1500 L0,1500 Z" fill="#6edb9a" stroke="${OUT}" stroke-width="9"/>
<path d="M0,1280 Q300,1190 600,1270 T1080,1230 L1080,1500 L0,1500 Z" fill="#35c98b" stroke="${OUT}" stroke-width="9"/>
${tree(120, 1010, 1.1)}${tree(960, 1000, 0.95)}${floor(1450)}`;
    case "stage":
      return `<rect width="1080" height="1920" fill="#5b6bd6"/>
${Array.from({ length: 9 }, (_, k) => `<rect x="${k * 120}" y="0" width="60" height="1450" fill="#4a59c4"/>`).join("")}
<path d="M0,0 H1080 V190 Q540,260 0,190 Z" fill="#3d4bb0" stroke="${OUT}" stroke-width="9"/>
<ellipse cx="540" cy="1560" rx="420" ry="95" fill="#ffe9a8"/>${floor(1450)}
<ellipse cx="540" cy="1560" rx="400" ry="80" fill="#ffe9a8" fill-opacity="0.8"/>`;
    case "sunburst":
      return `<rect width="1080" height="1920" fill="#ffc933"/>${rays(540, 820, 28, "#ffe066", 1)}${star(150, 300, 38, "#fff")}${star(930, 520, 30, "#fff")}${star(200, 1100, 26, "#fff")}${floor(1500, "#f3cf94")}`;
    case "questions": {
      const q = (x: number, y: number, c: string, rot: number) => `<g transform="rotate(${rot} ${x} ${y})">${bigText("?", x, y, 520, c, OUT, 26)}</g>`;
      return `<rect width="1080" height="1920" fill="#ffc933"/>${rays(540, 760, 28, "#ffe066", 1)}${q(230, 900, "#2fa8ff", -8)}${q(540, 800, "#ff4d4d", 0)}${q(850, 900, "#2ed18a", 8)}${floor(1500, "#f3cf94")}`;
    }
    case "numbers": {
      const t = esc(v.text || "?").slice(0, 8);
      const size = t.length <= 2 ? 440 : t.length <= 4 ? 280 : 200;
      return `<defs><radialGradient id="pk" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="#ffe3ea"/><stop offset="1" stop-color="#ffb3c7"/></radialGradient></defs><rect width="1080" height="1920" fill="url(#pk)"/>${rays(540, 700, 24, "#fff", 0.35)}
<rect x="110" y="380" width="860" height="${size * 0.95}" rx="90" fill="#2fa8ff" stroke="${OUT}" stroke-width="16" transform="rotate(-3 540 700)"/>
<g transform="rotate(-3 540 700)">${bigText(t, 540, 380 + size * 0.75, size, "#fff", OUT, 24)}</g>${star(130, 300, 36, "#fff")}${star(960, 300, 30, "#ffd43b")}${star(900, 1150, 28, "#fff")}${floor(1500, "#f3cf94")}`;
    }
    case "globe": {
      let s = "";
      for (let k = 0; k < 40; k++) s += `<circle cx="${(rnd(k) * 1080).toFixed(0)}" cy="${(rnd(k + 50) * 1600).toFixed(0)}" r="${(3 + rnd(k + 9) * 5).toFixed(0)}" fill="#fff" fill-opacity="0.85"/>`;
      return `<rect width="1080" height="1920" fill="#343b82"/>${s}
<circle cx="540" cy="760" r="400" fill="#38a3ff" stroke="${OUT}" stroke-width="16"/>
<path d="M330,560 q90,-120 220,-60 q60,60 -20,120 q-90,40 -150,100 q-90,-30 -50,-160z" fill="#35c98b" stroke="${OUT}" stroke-width="12" stroke-linejoin="round"/>
<path d="M620,760 q150,-80 230,40 q20,120 -90,180 q-90,60 -130,-40 q-40,-100 -10,-180z" fill="#35c98b" stroke="${OUT}" stroke-width="12" stroke-linejoin="round"/>
<path d="M360,990 q80,-40 140,20 q-20,80 -100,60 q-50,-20 -40,-80z" fill="#35c98b" stroke="${OUT}" stroke-width="12" stroke-linejoin="round"/>
<ellipse cx="400" cy="560" rx="60" ry="30" fill="#fff" fill-opacity="0.35" transform="rotate(-30 400 560)"/>`;
    }
    case "vs": {
      const a = esc(v.text || "A").slice(0, 10), b = esc(v.text2 || "B").slice(0, 10);
      const fs = (t: string) => (t.length <= 2 ? 230 : t.length <= 5 ? 130 : 84);
      const card = (x: number, c: string, t: string) => `<rect x="${x}" y="420" width="440" height="560" rx="70" fill="${c}" stroke="${OUT}" stroke-width="14"/><rect x="${x + 28}" y="450" width="384" height="60" rx="30" fill="#fff" fill-opacity="0.35"/>${bigText(t, x + 220, 780, fs(t), "#fff", OUT, 20)}`;
      return `<rect width="1080" height="1920" fill="#d8f4e6"/>${rays(540, 700, 24, "#fff", 0.5)}${card(60, "#ff9f1c", a)}${card(580, "#2fa8ff", b)}
<circle cx="540" cy="700" r="76" fill="#ff4d6d" stroke="${OUT}" stroke-width="12"/>${bigText("VS", 540, 735, 84, "#fff", OUT, 10)}${floor(1500, "#f3cf94")}`;
    }
  }
}

export async function makeVectorScene(v: VectorSpec, W: number, H: number): Promise<Buffer | null> {
  try {
    const sharp = (await import("sharp")).default;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 1080 1920" preserveAspectRatio="xMidYMid slice">${body(v)}</svg>`;
    return await sharp(Buffer.from(svg)).png().toBuffer();
  } catch {
    return null;
  }
}
export const vectorSvg = (v: VectorSpec) => `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">${body(v)}</svg>`;

// The writer AI almost never chooses a vector scene on its own, so the program picks them from the narration (at most 4 per video, never next to each other,
// never the first scene, the like-and-subscribe scene or the loop-closing last scene, and never a scene that already has a mark such as the red X).
type PickScene = { narration: string; outro?: boolean; vector?: VectorSpec; mark?: unknown; action?: string };
export function pickVectors(scenes: PickScene[]): number {
  let n = scenes.filter((s) => s.vector).length, q = 0, gl = 0, count = 0;
  for (let i = 1; i < scenes.length - 1 && n < 4; i++) {
    const s = scenes[i];
    if (s.outro || s.vector || s.mark || s.action === "no" || scenes[i - 1]?.vector) continue;
    const t = s.narration;
    const year = /\b(1[0-9]{3}|20[0-9]{2})\b/.exec(t)?.[0];
    const num = year ?? /\b\d[\d,.]*\s?(%|x|km|miles|years|million|billion|percent)?/i.exec(t)?.[0]?.trim();
    if (num && num.length <= 8) { s.vector = { type: "numbers", text: num }; n++; count++; continue; }
    if (q < 1 && /\?|\b(mystery|unknown|nobody knows|no one knows|secret|why|how)\b/i.test(t)) { s.vector = { type: "questions" }; q++; n++; count++; continue; }
    if (gl < 1 && /\b(world|worldwide|global|planet|earth|countries|everywhere)\b/i.test(t)) { s.vector = { type: "globe" }; gl++; n++; count++; }
  }
  return count;
}
