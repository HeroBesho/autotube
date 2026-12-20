// Living scenes: a painted backdrop is a still picture, so the program adds real motion drawn by code: bubbles rising, stars twinkling,
// leaves falling, birds, fish and planets drifting across, rain, snow, embers. What fits the scene is chosen from the words of the line
// (no AI call, no quota). The result is a short looping clip, which the animated scene uses as its backdrop like an AI video clip.
import { spawn } from "node:child_process";
import { join } from "node:path";
import { existsSync } from "node:fs";

export type FxKind = "bubbles" | "stars" | "leaves" | "rain" | "snow" | "embers" | "hearts" | "coins" | "pixels" | "sparkles" | "clouds" | "speed";
export type Drifter = "fish" | "bird" | "cloud" | "planet" | "rocket" | "star" | "balloon" | "ufo";
export type FxDesign = { fx: FxKind[]; drift: Drifter[]; tint: string };

const THEMES: { re: RegExp; fx: FxKind[]; drift: Drifter[]; tint: string }[] = [
  { re: /\b(ocean|sea|underwater|shrimp|fish|coral|reef|whale|shark|dolphin|octopus|jellyfish|crab|lagoon|tide|swim|diver|submarine|water)\b/i, fx: ["bubbles", "sparkles"], drift: ["fish", "fish"], tint: "#7fd8ff" },
  { re: /\b(space|planet|galaxy|star|stars|moon|orbit|iss|astronaut|rocket|telescope|cosmos|universe|mars|nasa|satellite|comet|asteroid|alien|ufo)\b/i, fx: ["stars", "sparkles"], drift: ["planet", "rocket", "ufo"], tint: "#b9a6ff" },
  { re: /\b(sky|fly|flies|flying|bird|birds|wind|cloud|clouds|plane|airplane|wing|wings|bat|eagle|feather|balloon)\b/i, fx: ["clouds", "sparkles"], drift: ["bird", "cloud", "balloon"], tint: "#bfe6ff" },
  { re: /\b(forest|jungle|tree|trees|leaf|leaves|frog|garden|plant|flower|rainforest|swamp|bee|insect|butterfly|mushroom)\b/i, fx: ["leaves", "sparkles"], drift: ["bird", "cloud"], tint: "#c9f5a8" },
  { re: /\b(rain|storm|thunder|lightning|flood|hurricane|monsoon|wet)\b/i, fx: ["rain"], drift: ["cloud"], tint: "#9fb3c8" },
  { re: /\b(snow|ice|cold|freez|frozen|winter|arctic|glacier|polar|penguin)\b/i, fx: ["snow", "sparkles"], drift: ["cloud"], tint: "#e6f4ff" },
  { re: /\b(fire|hot|lava|volcano|burn|burning|flame|explod|explosion|heat|desert|sun)\b/i, fx: ["embers", "sparkles"], drift: ["cloud"], tint: "#ffb86b" },
  { re: /\b(love|heart|hearts|kiss|friend|friendship|care|happy)\b/i, fx: ["hearts", "sparkles"], drift: ["balloon"], tint: "#ffc2d9" },
  { re: /\b(money|gold|coin|coins|rich|cash|dollar|treasure|price|cost|million|billion)\b/i, fx: ["coins", "sparkles"], drift: ["star"], tint: "#ffe28a" },
  { re: /\b(game|games|gaming|computer|code|coding|ai|robot|robots|digital|screen|pixel|software|internet|cyber|tech|engine|console|controller|data)\b/i, fx: ["pixels", "sparkles"], drift: ["rocket", "star", "ufo"], tint: "#8ef0c9" },
  { re: /\b(fast|speed|race|racing|run|runs|running|rush|zoom|quick|quickly|strike|strikes|hit|smash|crush)\b/i, fx: ["speed", "sparkles"], drift: ["star"], tint: "#fff2a8" },
];

export function designFx(text: string, salt = 0): FxDesign {
  const hit = THEMES.find((t) => t.re.test(text));
  if (hit) return { fx: hit.fx, drift: hit.drift.slice(0, 2), tint: hit.tint };
  const fx: FxKind[][] = [["sparkles", "stars"], ["sparkles", "clouds"], ["sparkles", "bubbles"]];
  return { fx: fx[salt % fx.length], drift: [["star", "balloon", "bird"][salt % 3] as Drifter], tint: "#fff6c7" };
}

const OUT = "#2b2b40";
const sw = (w: number) => `stroke="${OUT}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
// every drifter is drawn in a 100x100 box, facing right, thick cartoon outline
const SHAPE: Record<Drifter, (flap: number) => string> = {
  fish: (f) => `<path d="M12 50 Q38 14 70 38 L92 22 L86 50 L92 78 L70 62 Q38 86 12 50Z" fill="#ff9f1c" ${sw(5)}/><path d="M42 32 Q50 50 42 68" fill="none" ${sw(4)}/><circle cx="27" cy="46" r="5" fill="#fff" ${sw(3)}/><circle cx="28" cy="46" r="2" fill="${OUT}"/>`,
  bird: (f) => `<path d="M10 56 Q34 ${34 - 26 * f} 50 52 Q66 ${34 - 26 * f} 90 56 Q66 ${62 - 8 * f} 50 66 Q34 ${62 - 8 * f} 10 56Z" fill="#4cc9f0" ${sw(5)}/><circle cx="50" cy="54" r="4" fill="${OUT}"/>`,
  cloud: () => `<path d="M24 70 Q4 70 8 52 Q10 36 28 38 Q34 18 56 24 Q72 12 82 34 Q98 36 94 54 Q94 70 78 70Z" fill="#fff" ${sw(5)}/>`,
  planet: () => `<circle cx="50" cy="50" r="26" fill="#ff6b9d" ${sw(5)}/><ellipse cx="50" cy="52" rx="46" ry="11" fill="none" ${sw(5)} transform="rotate(-18 50 50)"/><circle cx="41" cy="42" r="6" fill="#ffb3cc"/>`,
  rocket: (f) => `<path d="M50 6 Q72 28 68 66 L32 66 Q28 28 50 6Z" fill="#f4f5ff" ${sw(5)}/><circle cx="50" cy="38" r="9" fill="#4cc9f0" ${sw(4)}/><path d="M32 52 L14 76 L34 70Z M68 52 L86 76 L66 70Z" fill="#ff4d4d" ${sw(4)}/><path d="M40 70 Q50 ${96 + 6 * f} 60 70Z" fill="#ffc933" ${sw(4)}/>`,
  star: () => `<path d="M50 8 L61 38 L94 40 L68 60 L77 92 L50 74 L23 92 L32 60 L6 40 L39 38Z" fill="#ffd43b" ${sw(5)}/>`,
  balloon: () => `<ellipse cx="50" cy="40" rx="26" ry="32" fill="#ff4d6d" ${sw(5)}/><path d="M50 72 L44 82 L56 82Z" fill="#ff4d6d" ${sw(4)}/><path d="M50 82 Q40 92 50 100" fill="none" ${sw(3)}/><ellipse cx="40" cy="30" rx="6" ry="10" fill="#fff" fill-opacity="0.5"/>`,
  ufo: () => `<ellipse cx="50" cy="56" rx="42" ry="14" fill="#9aa3d6" ${sw(5)}/><path d="M28 52 Q50 8 72 52Z" fill="#8ef0c9" ${sw(5)}/><circle cx="26" cy="60" r="4" fill="#ffd43b"/><circle cx="50" cy="64" r="4" fill="#ffd43b"/><circle cx="74" cy="60" r="4" fill="#ffd43b"/>`,
};

function rnd(seed: number) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** One frame of the overlay (transparent SVG). t = seconds, loop = loop length in seconds (every motion repeats exactly in this time). */
export function fxFrameSvg(d: FxDesign, t: number, W: number, H: number, loop: number): string {
  const ph = (t / loop) * Math.PI * 2;
  const k = W / 540;
  const parts: string[] = [];
  const P = (n: number, f: (i: number) => string) => { for (let i = 0; i < n; i++) parts.push(f(i)); };
  const frac = (v: number) => v - Math.floor(v);
  for (const kind of d.fx) {
    if (kind === "bubbles")
      P(16, (i) => {
        const x = rnd(i + 1) * W, r = (6 + rnd(i + 9) * 16) * k, y = H + r - frac(t / loop * (1 + (i % 3)) + rnd(i + 3)) * (H + 2 * r);
        return `<circle cx="${(x + Math.sin(ph * (1 + (i % 2)) + i) * 14 * k).toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="#fff" fill-opacity="0.18" stroke="#fff" stroke-opacity="0.8" stroke-width="${2.5 * k}"/><circle cx="${(x - r * 0.3).toFixed(1)}" cy="${(y - r * 0.3).toFixed(1)}" r="${(r * 0.22).toFixed(1)}" fill="#fff" fill-opacity="0.9"/>`;
      });
    else if (kind === "stars")
      P(26, (i) => {
        const x = rnd(i + 20) * W, y = rnd(i + 50) * H * 0.85, tw = 0.5 + 0.5 * Math.sin(ph * (1 + (i % 3)) + i * 2.1), s = (4 + rnd(i + 5) * 8) * k * (0.4 + tw);
        return `<path d="M${x} ${y - s * 2} L${x + s * 0.5} ${y - s * 0.5} L${x + s * 2} ${y} L${x + s * 0.5} ${y + s * 0.5} L${x} ${y + s * 2} L${x - s * 0.5} ${y + s * 0.5} L${x - s * 2} ${y} L${x - s * 0.5} ${y - s * 0.5}Z" fill="#fff" fill-opacity="${(0.55 + 0.45 * tw).toFixed(2)}"/>`;
      });
    else if (kind === "leaves")
      P(12, (i) => {
        const x0 = rnd(i + 1) * W, y = -30 + frac(t / loop + rnd(i + 7)) * (H + 60), x = x0 + Math.sin(ph * 2 + i * 1.7) * 40 * k, rot = Math.sin(ph * 2 + i) * 60 + i * 30;
        return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(0)}) scale(${(k * (0.7 + rnd(i + 2) * 0.6)).toFixed(2)})"><path d="M0 -16 Q14 0 0 18 Q-14 0 0 -16Z" fill="${["#59c96b", "#9bdc4d", "#ffb347"][i % 3]}" ${sw(2.5)}/></g>`;
      });
    else if (kind === "rain")
      P(40, (i) => {
        const x = rnd(i + 1) * W, y = -60 + frac(t / loop * 5 + rnd(i + 4)) * (H + 120);
        return `<line x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${(x - 10 * k).toFixed(1)}" y2="${(y + 38 * k).toFixed(1)}" stroke="#cfe8ff" stroke-width="${3 * k}" stroke-opacity="0.75" stroke-linecap="round"/>`;
      });
    else if (kind === "snow")
      P(34, (i) => {
        const x0 = rnd(i + 1) * W, y = -20 + frac(t / loop * (1 + (i % 2)) + rnd(i + 4)) * (H + 40), x = x0 + Math.sin(ph * 2 + i) * 22 * k;
        return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${((3 + rnd(i + 8) * 6) * k).toFixed(1)}" fill="#fff" fill-opacity="0.9"/>`;
      });
    else if (kind === "embers")
      P(22, (i) => {
        const x0 = rnd(i + 1) * W, y = H + 10 - frac(t / loop * (1 + (i % 2)) + rnd(i + 4)) * (H * 0.9), x = x0 + Math.sin(ph * 2 + i) * 26 * k, a = 1 - (H - y) / (H * 0.9);
        return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${((3 + rnd(i + 8) * 5) * k).toFixed(1)}" fill="${["#ff7a1a", "#ffc933", "#ff4d4d"][i % 3]}" fill-opacity="${Math.max(0.1, a).toFixed(2)}"/>`;
      });
    else if (kind === "hearts" || kind === "coins")
      P(10, (i) => {
        const x0 = rnd(i + 1) * W, y = H + 30 - frac(t / loop + rnd(i + 4)) * (H + 80), x = x0 + Math.sin(ph + i) * 30 * k, s = k * (0.7 + rnd(i + 3) * 0.7);
        return kind === "hearts"
          ? `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(2)})"><path d="M0 14 C-26 -6 -14 -26 0 -12 C14 -26 26 -6 0 14Z" fill="#ff4d6d" ${sw(3)}/></g>`
          : `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(s * Math.abs(Math.cos(ph * 2 + i)) + 0.15 * s).toFixed(2)} ${s.toFixed(2)})"><circle r="16" fill="#ffd43b" ${sw(3)}/><circle r="9" fill="none" stroke="#e0a800" stroke-width="3"/></g>`;
      });
    else if (kind === "pixels")
      P(18, (i) => {
        const x = Math.floor(rnd(i + 1) * 18) * (W / 18), y = -40 + frac(t / loop * (1 + (i % 3)) + rnd(i + 4)) * (H + 80), s = (10 + rnd(i + 8) * 14) * k;
        return `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${s.toFixed(0)}" height="${(s * 2.2).toFixed(0)}" fill="#8ef0c9" fill-opacity="${(0.2 + 0.5 * rnd(i + 9)).toFixed(2)}"/>`;
      });
    else if (kind === "speed")
      P(14, (i) => {
        const y = rnd(i + 3) * H, x = W - frac(t / loop * 3 + rnd(i + 6)) * (W * 1.6) + W * 0.3, l = (80 + rnd(i + 1) * 160) * k;
        return `<line x1="${x.toFixed(0)}" y1="${y.toFixed(0)}" x2="${(x + l).toFixed(0)}" y2="${y.toFixed(0)}" stroke="#fff" stroke-opacity="0.55" stroke-width="${4 * k}" stroke-linecap="round"/>`;
      });
    else if (kind === "sparkles")
      P(14, (i) => {
        const x = rnd(i + 30) * W, y = rnd(i + 60) * H, a = Math.max(0, Math.sin(ph + i * 1.9)), s = (6 + rnd(i + 2) * 10) * k * a;
        return `<path d="M${x} ${y - s} Q${x} ${y} ${x + s} ${y} Q${x} ${y} ${x} ${y + s} Q${x} ${y} ${x - s} ${y} Q${x} ${y} ${x} ${y - s}Z" fill="#fff" fill-opacity="${a.toFixed(2)}"/>`;
      });
  }
  // drifting things cross the picture slowly (one lap per loop), bobbing as they go
  d.drift.forEach((kind, n) => {
    const up = kind === "cloud" ? 0.12 : kind === "bird" ? 0.22 : kind === "balloon" ? 0.5 : 0.3 + 0.35 * rnd(n + 3);
    const size = (kind === "cloud" ? 150 : 110) * k * (0.8 + 0.4 * rnd(n + 11));
    const dir = n % 2 === 0 ? 1 : -1;
    const p = frac(t / loop + n * 0.5);
    const x = dir > 0 ? -size + p * (W + 2 * size) : W + size - p * (W + 2 * size);
    const y = H * (0.12 + 0.55 * rnd(n * 5 + 2 + Math.floor(up * 10))) + Math.sin(ph * 2 + n) * 14 * k;
    const flap = 0.5 + 0.5 * Math.sin(ph * 8 + n);
    parts.push(`<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(dir * size / 100).toFixed(3)} ${(size / 100).toFixed(3)}) translate(${dir > 0 ? 0 : -100} 0)">${SHAPE[kind](flap)}</g>`);
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${parts.join("")}</svg>`;
}

/**
 * A looping clip: the picture with a slow camera move, the tint glow and the animated effects on top.
 * Returns the mp4 path, or null when something is missing (sharp / ffmpeg), in which case the scene keeps the normal animation.
 */
export async function makeFxClip(pic: string, d: FxDesign, W: number, H: number, sec: number, dir: string, tag: string, i = 0): Promise<string | null> {
  try {
    if (!existsSync(pic)) return null;
    const sharp = (await import("sharp")).default;
    const fps = 24, loop = 4, n = Math.max(2, Math.round(sec * fps));
    const fw = 540, fh = Math.round((fw * H) / W / 2) * 2;
    const out = join(dir, `${tag}.fx.mp4`);
    const N = Math.round(sec * 30);
    const zoom = i % 2 ? "1.12-0.12*on/" + N : "1+0.12*on/" + N;
    const ff = spawn("ffmpeg", [
      "-y", "-loglevel", "error",
      "-loop", "1", "-framerate", "30", "-t", sec.toFixed(2), "-i", pic,
      "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${fw}x${fh}`, "-framerate", String(fps), "-i", "-",
      "-filter_complex",
      `[0:v]format=rgb24,scale=${W * 2}:${H * 2},zoompan=z='${zoom}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=${N}:s=${W}x${H}:fps=30[bg];` +
        `[1:v]fps=30,scale=${W}:${H}:flags=bilinear,format=rgba[fx];[bg][fx]overlay=0:0:shortest=1,format=yuv420p`,
      "-t", sec.toFixed(2), "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", out,
    ], { stdio: ["pipe", "ignore", "pipe"] });
    let err = "";
    ff.stderr.on("data", (b) => (err += String(b)));
    const done = new Promise<number>((res) => ff.on("close", (c) => res(c ?? 1)));
    ff.stdin.on("error", () => {});
    for (let f = 0; f < n; f++) {
      const raw = await sharp(Buffer.from(fxFrameSvg(d, f / fps, fw, fh, loop))).ensureAlpha().raw().toBuffer();
      if (!ff.stdin.write(raw)) await new Promise((r) => ff.stdin.once("drain", r));
    }
    ff.stdin.end();
    if ((await done) !== 0) { console.log(`Motion effects skipped: ${err.slice(0, 140)}`); return null; }
    return out;
  } catch (e) {
    console.log(`Motion effects skipped: ${e instanceof Error ? e.message.slice(0, 120) : "error"}`);
    return null;
  }
}
