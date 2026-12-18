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
      return `<rect width="1080" height="1920" fill="#ffc933"/>${rays(540, 760, 28, "#ffe066", 1)}${star(150, 300, 38, "#fff")}${star(930, 520, 30, "#fff")}${floor(1500, "#f3cf94")}`;
    }
    case "numbers":
      return `<defs><radialGradient id="pk" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="#ffe3ea"/><stop offset="1" stop-color="#ffb3c7"/></radialGradient></defs><rect width="1080" height="1920" fill="url(#pk)"/>${rays(540, 700, 24, "#fff", 0.35)}${star(130, 300, 36, "#fff")}${star(960, 300, 30, "#ffd43b")}${star(900, 1150, 28, "#fff")}${floor(1500, "#f3cf94")}`;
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
      const card = (x: number, c: string) => `<rect x="${x}" y="420" width="440" height="560" rx="70" fill="${c}" stroke="${OUT}" stroke-width="14"/><rect x="${x + 28}" y="450" width="384" height="60" rx="30" fill="#fff" fill-opacity="0.35"/>`;
      return `<rect width="1080" height="1920" fill="#d8f4e6"/>${rays(540, 700, 24, "#fff", 0.5)}${card(60, "#ff9f1c")}${card(580, "#2fa8ff")}${floor(1500, "#f3cf94")}`;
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

// ---------------------------------------------------------------- motion graphics (drawn in the caption layer, so they stay sharp and in time with the voice)
// The picture of these scenes holds no camera move, so the moving parts line up with it. Coordinates are in the 1080x1920 design space and scaled to the video.
const t2 = (sec: number) => { const cs = Math.max(0, Math.round(sec * 100)); const h = Math.floor(cs / 360000), m = Math.floor((cs % 360000) / 6000), s2 = Math.floor((cs % 6000) / 100); return `${h}:${String(m).padStart(2, "0")}:${String(s2).padStart(2, "0")}.${String(cs % 100).padStart(2, "0")}`; };
const bgr = (hex: string) => `&H${hex.slice(5, 7)}${hex.slice(3, 5)}${hex.slice(1, 3)}&`;
export const MOTION_STYLE = "Style: Mot,DejaVu Sans,60,&H00FFFFFF&,&H00FFFFFF&,&H00402B2B&,&H00000000&,1,0,0,0,100,100,0,0,1,10,0,5,0,0,0,1";
export const STILL_TYPES = new Set<VectorType>(["numbers", "questions", "vs"]);

export function motionEvents(v: VectorSpec, W: number, sec: number): string[] {
  const k = W / 1080, ev: string[] = [];
  const P = (x: number) => Math.round(x * k);
  const end = t2(Math.max(1, sec));
  const line = (a: number, layer: number, text: string) => ev.push(`Dialogue: ${layer},${t2(a)},${end},Mot,,0,0,0,,${text}`);
  const pulse = (from: number) => { let o = ""; for (let t = from; t < sec * 1000 - 800; t += 900) o += `\\t(${t},${t + 450},\\fscx106\\fscy106)\\t(${t + 450},${t + 900},\\fscx100\\fscy100)`; return o.replace(/\\\\/g, "\\"); };
  if (v.type === "numbers") {
    const txt = esc(v.text || "?").slice(0, 8);
    const fs = P(txt.length <= 2 ? 560 : txt.length <= 4 ? 400 : 280);
    const pct = /%$/.test(txt) ? Number.parseFloat(txt) : NaN;
    const year = /^(1[0-9]{3}|20[0-9]{2})$/.test(txt);
    // the figure shoots in with overshoot, wobbles once, then pulses
    line(0.12, 3, `{\\an5\\pos(${P(540)},${P(760)})\\fs${fs}\\bord${P(26)}\\1c&HFFFFFF&\\3c&H402B2B&\\fscx0\\fscy0\\frz-8\\t(0,260,\\fscx128\\fscy128\\frz4)\\t(260,420,\\fscx100\\fscy100\\frz0)${pulse(700)}}${txt}`);
    // colour echo behind the figure, a little lower and to the side, for a cartoon sticker look
    line(0.12, 2, `{\\an5\\pos(${P(552)},${P(776)})\\fs${fs}\\bord${P(26)}\\1c&HFFA82F&\\3c&HFFA82F&\\fscx0\\fscy0\\t(0,260,\\fscx128\\fscy128)\\t(260,420,\\fscx100\\fscy100)${pulse(700)}}${txt}`);
    if (!Number.isNaN(pct)) {
      // a bar that fills up to the percentage
      const w = 760, h = 70, x0 = 160, y0 = 1180, fill = Math.max(2, Math.min(100, pct)) / 100;
      const rr = (ww: number) => `m 0 0 l ${ww} 0 ${ww} ${h} 0 ${h}`;
      line(0.3, 2, `{\\an7\\pos(${P(x0)},${P(y0)})\\p1\\bord${P(8)}\\3c&H402B2B&\\1c&HFFFFFF&\\fscx${P(1) ? Math.round(k * 100) : 100}\\fscy${Math.round(k * 100)}}${rr(w)}{\\p0}`);
      line(0.45, 3, `{\\an7\\pos(${P(x0)},${P(y0)})\\p1\\bord0\\1c&H2FA8FF&\\fscx0\\fscy${Math.round(k * 100)}\\t(0,900,\\fscx${Math.round(k * 100 * fill)})}${rr(w)}{\\p0}`);
    } else if (year) {
      // a timeline that draws itself and ends in a dot that pops
      line(0.3, 2, `{\\an4\\pos(${P(140)},${P(1230)})\\p1\\bord0\\1c&H402B2B&\\fscx0\\fscy${Math.round(k * 100)}\\t(0,800,\\fscx${Math.round(k * 100)})}m 0 0 l 800 0 800 18 0 18{\\p0}`);
      line(1.1, 3, `{\\an5\\pos(${P(940)},${P(1239)})\\p1\\bord${P(6)}\\3c&H402B2B&\\1c&H4D4DFF&\\fscx0\\fscy0\\t(0,200,\\fscx${Math.round(k * 140)}\\fscy${Math.round(k * 140)})\\t(200,320,\\fscx${Math.round(k * 100)}\\fscy${Math.round(k * 100)})}m 0 -34 b 19 -34 34 -19 34 0 b 34 19 19 34 0 34 b -19 34 -34 19 -34 0 b -34 -19 -19 -34 0 -34{\\p0}`);
    }
  } else if (v.type === "questions") {
    const marks: [number, number, string, number][] = [[230, 900, "&HFFA82F&", -8], [540, 800, "&H4D4DFF&", 0], [850, 900, "&H8AD12E&", 8]];
    marks.forEach(([x, y, c, r], n) => {
      const a = 0.15 + n * 0.22;
      // each question mark drops in from above, squashes on landing, then bobs
      line(a, 3, `{\\an5\\move(${P(x)},${P(-200)},${P(x)},${P(y)},0,380)\\fs${P(560)}\\bord${P(28)}\\1c${c}\\3c&H402B2B&\\frz${r}\\fscx90\\fscy120\\t(380,480,\\fscx125\\fscy80)\\t(480,640,\\fscx100\\fscy100)${pulse(900 + n * 300)}}?`);
    });
  } else if (v.type === "vs") {
    const a = esc(v.text || "A").slice(0, 10), b = esc(v.text2 || "B").slice(0, 10);
    const fs = (t: string) => P(t.length <= 2 ? 250 : t.length <= 5 ? 140 : 90);
    line(0.1, 3, `{\\an5\\move(${P(-300)},${P(780)},${P(280)},${P(780)},0,380)\\fs${fs(a)}\\bord${P(20)}\\1c&HFFFFFF&\\3c&H402B2B&\\fscx110\\t(380,520,\\fscx100)}${a}`);
    line(0.3, 3, `{\\an5\\move(${P(1380)},${P(780)},${P(800)},${P(780)},0,380)\\fs${fs(b)}\\bord${P(20)}\\1c&HFFFFFF&\\3c&H402B2B&\\fscx110\\t(380,520,\\fscx100)}${b}`);
    line(0.7, 4, `{\\an5\\pos(${P(540)},${P(700)})\\fs${P(90)}\\bord${P(12)}\\1c&HFFFFFF&\\3c&H402B2B&\\fscx0\\fscy0\\frz-30\\t(0,240,\\fscx140\\fscy140\\frz8)\\t(240,380,\\fscx100\\fscy100\\frz0)}VS`);
  }
  void bgr;
  return ev;
}
