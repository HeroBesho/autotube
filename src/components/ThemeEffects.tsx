"use client";

import { useEffect, useRef } from "react";
import { useThemePrefs } from "@/lib/theme";
import { playSound, unlockAudio } from "@/lib/sound";

// Christmas look:
//  - a curved garland of glowing 3D lights along the top that swing when the mouse gets near,
//  - snow caps on panels and buttons that grow thicker the longer you stay (CSS reads --snow-amt),
//  - falling snow that piles up along the bottom. With a mouse you can drag the pile to roll a snowball, pick balls up,
//    throw them, and stack a smaller ball on a bigger one to build a snowman.
// Nothing here blocks a button: the canvases ignore pointer events, and a snowball only takes a click when you press on the ball itself
// (or on bare background right on the snow at the very bottom).

const START_KEY = "autotube-snow-start";
function snowStart(): number {
  let start = Date.now();
  try {
    const s = Number(sessionStorage.getItem(START_KEY));
    if (s > 0) start = s;
    else sessionStorage.setItem(START_KEY, String(start));
  } catch {
    /* storage can be blocked; the snow simply restarts */
  }
  return start;
}

export default function ThemeEffects() {
  const prefs = useThemePrefs();
  const xmas = prefs.theme === "christmas";
  const snowOn = xmas && prefs.snow;

  useEffect(() => {
    const el = document.documentElement;
    el.dataset.theme = prefs.theme;
    el.dataset.snow = snowOn ? "on" : "off";
    el.dataset.calm = prefs.calm ? "on" : "off";
  }, [prefs.theme, prefs.calm, snowOn]);

  // Snow on the buttons and panels builds up over about ten minutes of using the site.
  useEffect(() => {
    const el = document.documentElement;
    if (!snowOn) {
      el.style.removeProperty("--snow-amt");
      el.style.removeProperty("--snowc");
      return;
    }
    const start = snowStart();
    const tick = () => {
      const minutes = (Date.now() - start) / 60000;
      const amt = Math.min(1, 0.12 + (minutes / 10) * 0.88).toFixed(3);
      el.style.setProperty("--snow-amt", amt);
      el.style.setProperty("--snowc", amt); // the caps animate towards this value, so the snow visibly creeps up
    };
    tick();
    const id = window.setInterval(tick, 4000);
    return () => window.clearInterval(id);
  }, [snowOn]);

  return (
    <>
      {xmas && <Garland calm={prefs.calm} />}
      {snowOn && <Snow calm={prefs.calm} />}
    </>
  );
}

/* ------------------------------------------------------------------ garland */

type RGB = [number, number, number];
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const shade = (c: RGB, k: number) => `rgb(${Math.round(clamp(c[0] * k, 0, 255))},${Math.round(clamp(c[1] * k, 0, 255))},${Math.round(clamp(c[2] * k, 0, 255))})`;
const tint = (c: RGB, k: number) => `rgb(${Math.round(c[0] + (255 - c[0]) * k)},${Math.round(c[1] + (255 - c[1]) * k)},${Math.round(c[2] + (255 - c[2]) * k)})`;

// 0 teardrop light, 1 round light, 2 star light, 3 shiny ball, 4 gold bell
type Bulb = { x: number; wy: number; ang: number; vel: number; ph: number; col: RGB; hot: number; kind: number; lv: number; glint: number };
type Needle = { x: number; y: number; a: number; l: number; c: number };
type Spark = { x: number; y: number; vx: number; vy: number; life: number; col: RGB };

const KINDS = [0, 1, 0, 2, 0, 1, 3, 0, 1, 0, 2, 4];

function Garland({ calm }: { calm: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const calmRef = useRef(calm);
  calmRef.current = calm;

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const g = cv.getContext("2d");
    if (!g) return;
    const reduce = !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const PALETTE: RGB[] = [[255, 64, 64], [255, 206, 70], [70, 226, 130], [86, 172, 255], [255, 132, 60], [232, 112, 255]];
    const GOLD: RGB = [255, 205, 80];
    const NEEDLE = ["#0f4a28", "#1c6b38", "#2a8a4a", "#14582f"];
    const ANCH = -3;

    let W = 0, HC = 110, dpr = 1, sag = 26, S = 340, size = 1, swags = 3;
    let bulbs: Bulb[] = [];
    let needles: Needle[] = [];
    let berries: { x: number; y: number }[] = [];
    let sparks: Spark[] = [];
    const m = { x: -999, y: -999, vx: 0, t: 0 };

    const ropeY = (x: number) => {
      const k = Math.min(swags - 1, Math.max(0, Math.floor(x / S)));
      const u = (x - k * S) / S;
      return ANCH + sag * 4 * u * (1 - u);
    };
    const ropeSlope = (x: number) => {
      const k = Math.min(swags - 1, Math.max(0, Math.floor(x / S)));
      const u = (x - k * S) / S;
      return (sag * 4 * (1 - 2 * u)) / S;
    };

    const build = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth;
      const small = W < 640;
      sag = small ? 15 : 26;
      size = small ? 0.88 : 1.12;
      HC = Math.round(sag + 52 * size + 40);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(HC * dpr);
      cv.style.height = HC + "px";
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      swags = Math.max(2, Math.round(W / (small ? 240 : 340)));
      S = W / swags;
      const n = Math.max(6, Math.floor(W / (small ? 32 : 40)));
      bulbs = [];
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5) * (W / n);
        const kind = KINDS[i % KINDS.length];
        const col = kind === 2 || kind === 4 ? GOLD : kind === 3 ? ([[220, 40, 50], [40, 110, 220], [235, 190, 60]] as RGB[])[i % 3] : PALETTE[i % PALETTE.length];
        bulbs.push({ x, wy: ropeY(x), ang: 0, vel: 0, ph: i * 1.37, col, hot: 0, kind, lv: 0.8, glint: 0 });
      }
      // pine needles and red berries along the rope
      needles = [];
      berries = [];
      const count = Math.round(W / 2.4);
      for (let i = 0; i < count; i++) {
        const x = (i + Math.random()) * (W / count);
        const a = Math.atan(ropeSlope(x)) + (Math.random() < 0.5 ? 1 : -1) * (0.55 + Math.random() * 0.9);
        needles.push({ x, y: ropeY(x), a, l: (6 + Math.random() * 6) * size, c: Math.floor(Math.random() * NEEDLE.length) });
      }
      for (let x = 26; x < W - 10; x += 58 + Math.random() * 30) berries.push({ x, y: ropeY(x) });
    };

    const bow = (x: number, y: number) => {
      g.save();
      g.translate(x, y + 2);
      g.scale(size, size);
      const loop = (dir: number) => {
        g.beginPath();
        g.moveTo(0, 0);
        g.bezierCurveTo(dir * 20, -16, dir * 30, 6, dir * 4, 5);
        g.closePath();
        const gr = g.createLinearGradient(0, -8, dir * 22, 6);
        gr.addColorStop(0, "#ff5a5a");
        gr.addColorStop(1, "#a81420");
        g.fillStyle = gr;
        g.fill();
        g.strokeStyle = "rgba(60,0,0,0.5)";
        g.lineWidth = 0.8;
        g.stroke();
      };
      // tails
      g.fillStyle = "#c4202c";
      g.beginPath();
      g.moveTo(-2, 3); g.lineTo(-11, 22); g.lineTo(-5, 19); g.lineTo(-1, 24); g.lineTo(2, 4); g.closePath(); g.fill();
      g.beginPath();
      g.moveTo(2, 3); g.lineTo(11, 22); g.lineTo(5, 19); g.lineTo(1, 24); g.lineTo(-2, 4); g.closePath(); g.fill();
      loop(1);
      loop(-1);
      const kn = g.createRadialGradient(-1, 0, 0.5, 0, 2, 5);
      kn.addColorStop(0, "#ff8a8a");
      kn.addColorStop(1, "#a01020");
      g.fillStyle = kn;
      g.beginPath();
      g.ellipse(0, 2, 4.6, 4, 0, 0, 6.2832);
      g.fill();
      g.restore();
    };

    const star = (r1: number, r2: number) => {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? r2 : r1, a = -Math.PI / 2 + (i * Math.PI) / 5;
        i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath();
    };

    const draw = (t: number, dt: number) => {
      g.clearRect(0, 0, W, HC);

      // the rope: dark core, then needles on both sides, then berries
      g.lineCap = "round";
      g.beginPath();
      for (let k = 0; k < swags; k++) {
        g.moveTo(k * S, ANCH);
        g.quadraticCurveTo(k * S + S / 2, ANCH + 2 * sag, (k + 1) * S, ANCH);
      }
      g.strokeStyle = "#08281a";
      g.lineWidth = 6 * size;
      g.stroke();
      for (let ci = 0; ci < NEEDLE.length; ci++) {
        g.beginPath();
        for (const n of needles) if (n.c === ci) { g.moveTo(n.x, n.y); g.lineTo(n.x + Math.cos(n.a) * n.l, n.y + Math.sin(n.a) * n.l); }
        g.strokeStyle = NEEDLE[ci];
        g.lineWidth = 1.7;
        g.stroke();
      }
      for (const b of berries) {
        for (let i = 0; i < 3; i++) {
          const bx = b.x + (i - 1) * 4.2, by = b.y + 3 + (i === 1 ? 2.6 : 0);
          const gr = g.createRadialGradient(bx - 0.8, by - 0.8, 0.2, bx, by, 3);
          gr.addColorStop(0, "#ff8c8c");
          gr.addColorStop(1, "#b0121f");
          g.fillStyle = gr;
          g.beginPath();
          g.arc(bx, by, 2.7, 0, 6.2832);
          g.fill();
        }
      }
      for (let k = 0; k <= swags; k++) bow(k * S, ANCH);

      // light patterns change every few seconds
      const strength = calmRef.current ? 0.5 : 1;
      const mode = calmRef.current ? 0 : Math.floor(t / 9) % 4;
      m.vx *= 0.88;
      for (let i = 0; i < bulbs.length; i++) {
        const b = bulbs[i];
        if (!reduce) {
          const tipx = b.x + Math.sin(b.ang) * 20 * size;
          const tipy = b.wy + Math.cos(b.ang) * 20 * size;
          const d = Math.hypot(m.x - tipx, m.y - tipy);
          const p = Math.max(0, 1 - d / 100);
          b.hot += (p - b.hot) * Math.min(1, dt * 8);
          if (p > 0) b.vel += p * clamp(m.vx, -50, 50) * 0.055 * strength;
          const wind = Math.sin(t * 0.8 + b.x * 0.012) * 0.045 * strength;
          b.vel += (-40 * (b.ang - wind) - 2.1 * b.vel) * dt;
          b.ang = clamp(b.ang + b.vel * dt, -1.3, 1.3);
          if (Math.abs(b.vel) > 2.4 && Math.random() < 0.35 && sparks.length < 90 && b.kind < 3) {
            sparks.push({ x: tipx, y: tipy, vx: (Math.random() - 0.5) * 50, vy: 10 + Math.random() * 30, life: 1, col: b.col });
          }
          if (b.glint <= 0 && Math.random() < 0.0018) b.glint = 0.45;
          b.glint = Math.max(0, b.glint - dt);
        }
        let target = 0.82;
        if (!reduce) {
          if (mode === 0) target = 0.76 + (calmRef.current ? 0.1 : 0.26) * Math.sin(t * 2.2 + b.ph) + 0.1 * Math.sin(t * 0.7 - b.x * 0.01);
          else if (mode === 1) target = 0.4 + 0.65 * Math.max(0, Math.sin(t * 4 - i * 0.7));
          else if (mode === 2) target = 0.5 + 0.5 * Math.sin(t * 3.2 + (i % 2) * Math.PI);
          else target = 0.62 + 0.38 * Math.sin(t * 1.3 + i * 0.1);
        }
        b.lv += (target + b.hot * 0.35 - b.lv) * Math.min(1, dt * 9);
      }

      // pass 1: light spilling on the rope and into the air
      g.globalCompositeOperation = "lighter";
      for (const b of bulbs) {
        if (b.kind > 2) continue;
        const lv = clamp(b.lv, 0.25, 1.25);
        g.save();
        g.translate(b.x, b.wy);
        g.rotate(-b.ang);
        g.scale(size, size);
        const a = lv * 0.7 * (1 + b.hot * 0.5);
        const rope = g.createRadialGradient(0, 0, 1, 0, 0, 24);
        rope.addColorStop(0, `rgba(${b.col[0]},${b.col[1]},${b.col[2]},${(a * 0.45).toFixed(3)})`);
        rope.addColorStop(1, `rgba(${b.col[0]},${b.col[1]},${b.col[2]},0)`);
        g.fillStyle = rope;
        g.fillRect(-26, -26, 52, 52);
        const gl = g.createRadialGradient(0, 16, 1, 0, 16, 36);
        gl.addColorStop(0, `rgba(${b.col[0]},${b.col[1]},${b.col[2]},${a.toFixed(3)})`);
        gl.addColorStop(0.35, `rgba(${b.col[0]},${b.col[1]},${b.col[2]},${(a * 0.34).toFixed(3)})`);
        gl.addColorStop(1, `rgba(${b.col[0]},${b.col[1]},${b.col[2]},0)`);
        g.fillStyle = gl;
        g.fillRect(-38, -20, 76, 76);
        g.restore();
      }
      g.globalCompositeOperation = "source-over";

      // pass 2: the bulbs, shaded to look like glass, metal or gold
      for (const b of bulbs) {
        const lit = clamp(b.lv, 0.3, 1);
        g.save();
        g.translate(b.x, b.wy);
        g.rotate(-b.ang);
        g.scale(size, size);
        g.fillStyle = "#08281a";
        g.beginPath();
        g.arc(0, 0, 1.8, 0, 6.2832);
        g.fill();
        if (b.kind === 3) {
          // shiny ball ornament on a thin hook
          g.strokeStyle = "rgba(230,230,230,0.8)";
          g.lineWidth = 0.8;
          g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 7); g.stroke();
          g.fillStyle = "#d6b34a";
          g.fillRect(-2.6, 6, 5.2, 3);
          const gr = g.createRadialGradient(-3, 14, 0.8, 0, 17, 11);
          gr.addColorStop(0, "#ffffff");
          gr.addColorStop(0.2, tint(b.col, 0.45));
          gr.addColorStop(0.7, shade(b.col, 0.85));
          gr.addColorStop(1, shade(b.col, 0.4));
          g.fillStyle = gr;
          g.beginPath(); g.arc(0, 17.5, 9, 0, 6.2832); g.fill();
          g.strokeStyle = "rgba(255,255,255,0.4)";
          g.lineWidth = 1;
          g.beginPath(); g.ellipse(0, 17.5, 9, 3, 0, 0.1, Math.PI - 0.1); g.stroke();
          g.fillStyle = "rgba(255,255,255,0.8)";
          g.beginPath(); g.ellipse(-3.2, 13.5, 2.2, 1.3, -0.6, 0, 6.2832); g.fill();
        } else if (b.kind === 4) {
          // gold bell
          g.fillStyle = "#c79a2a";
          g.fillRect(-1, 0, 2, 5);
          const gr = g.createLinearGradient(-8, 0, 8, 0);
          gr.addColorStop(0, "#9a6e14");
          gr.addColorStop(0.35, "#ffe58a");
          gr.addColorStop(1, "#8a5f10");
          g.fillStyle = gr;
          g.beginPath();
          g.moveTo(-3.5, 6); g.bezierCurveTo(-4, 12, -9, 15, -9.5, 20); g.lineTo(9.5, 20); g.bezierCurveTo(9, 15, 4, 12, 3.5, 6); g.closePath(); g.fill();
          g.fillStyle = "#7a520c";
          g.fillRect(-9.8, 19.5, 19.6, 2.2);
          g.fillStyle = "#4a3208";
          g.beginPath(); g.arc(0, 23, 2.3, 0, 6.2832); g.fill();
        } else {
          const cap = g.createLinearGradient(-2.8, 0, 2.8, 0);
          cap.addColorStop(0, "#4a584d");
          cap.addColorStop(0.45, "#dfe7dd");
          cap.addColorStop(1, "#3f4d42");
          g.fillStyle = cap;
          g.fillRect(-2.8, 1.6, 5.6, 5);
          g.fillStyle = "rgba(0,0,0,0.28)";
          g.fillRect(-2.8, 4, 5.6, 0.8);
          const path = () => {
            g.beginPath();
            if (b.kind === 0) {
              g.moveTo(-2.7, 6.4);
              g.bezierCurveTo(-8.6, 10, -7, 23, 0, 23.6);
              g.bezierCurveTo(7, 23, 8.6, 10, 2.7, 6.4);
              g.closePath();
            } else if (b.kind === 1) {
              g.arc(0, 15.5, 8.6, 0, 6.2832);
            } else {
              g.save();
              g.translate(0, 16);
              star(11, 5);
              g.restore();
            }
          };
          const gr = g.createRadialGradient(-2.4, 12.5, 0.5, 0, 14.5, 12);
          gr.addColorStop(0, tint(b.col, 0.8));
          gr.addColorStop(0.28, tint(b.col, 0.3 * lit));
          gr.addColorStop(0.65, shade(b.col, 0.32 + 0.68 * lit));
          gr.addColorStop(1, shade(b.col, 0.16 + 0.3 * lit));
          path();
          g.fillStyle = gr;
          g.fill();
          g.strokeStyle = "rgba(0,0,0,0.3)";
          g.lineWidth = 0.7;
          g.stroke();
          g.fillStyle = `rgba(255,255,255,${(0.12 + 0.18 * lit).toFixed(2)})`;
          g.beginPath();
          g.ellipse(2.8, 19, 2.2, 1.3, -0.5, 0, 6.2832);
          g.fill();
          g.fillStyle = `rgba(255,255,255,${(0.35 + 0.5 * lit).toFixed(2)})`;
          g.beginPath();
          g.ellipse(-2.8, 11.5, 1.5, 3.1, 0.28, 0, 6.2832);
          g.fill();
          // the glowing filament inside
          if (b.kind !== 2) {
            g.fillStyle = `rgba(255,250,220,${(0.25 + 0.6 * lit).toFixed(2)})`;
            g.beginPath();
            g.ellipse(0, 15, 1.6, 4.5, 0, 0, 6.2832);
            g.fill();
          }
        }
        // a little cross-shaped flash now and then
        if (b.glint > 0 && b.kind < 3) {
          const k = Math.sin((1 - b.glint / 0.45) * Math.PI);
          g.globalCompositeOperation = "lighter";
          g.strokeStyle = `rgba(255,255,255,${(0.9 * k).toFixed(2)})`;
          g.lineWidth = 1.3;
          g.beginPath();
          g.moveTo(-14 * k, 12); g.lineTo(14 * k, 12);
          g.moveTo(0, 12 - 14 * k); g.lineTo(0, 12 + 14 * k);
          g.stroke();
          g.globalCompositeOperation = "source-over";
        }
        g.restore();
      }

      // sparks shaken off the lights when you swipe through them
      if (sparks.length) {
        g.globalCompositeOperation = "lighter";
        for (let i = sparks.length - 1; i >= 0; i--) {
          const p = sparks[i];
          p.life -= dt * 1.4;
          if (p.life <= 0 || p.y > HC) { sparks.splice(i, 1); continue; }
          p.vy += 140 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          const r = 1.6 + p.life * 1.8;
          g.strokeStyle = `rgba(${p.col[0]},${p.col[1]},${p.col[2]},${p.life.toFixed(2)})`;
          g.lineWidth = 1;
          g.beginPath();
          g.moveTo(p.x - r, p.y); g.lineTo(p.x + r, p.y); g.moveTo(p.x, p.y - r); g.lineTo(p.x, p.y + r);
          g.stroke();
        }
        g.globalCompositeOperation = "source-over";
      }
    };

    build();
    const onMove = (e: PointerEvent) => {
      const now = performance.now();
      const dt = Math.max(8, now - m.t);
      m.vx = ((e.clientX - m.x) / dt) * 16;
      m.x = e.clientX;
      m.y = e.clientY;
      m.t = now;
    };
    const onLeave = () => { m.x = m.y = -999; };
    const onResize = () => { build(); if (reduce) draw(0, 0); };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("mouseleave", onLeave);
    window.addEventListener("resize", onResize);

    let raf = 0;
    if (reduce) {
      draw(0, 0);
    } else {
      let last = performance.now();
      let t = 0;
      const frame = (now: number) => {
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        t += dt;
        draw(t, dt);
      };
      raf = requestAnimationFrame(frame);
    }
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("mouseleave", onLeave);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed left-0 top-0 z-[70] w-full" style={{ height: 110 }} />;
}

/* --------------------------------------------------------------------- snow */

// kind: 0 tiny dot, 1 crystal with six arms, 2 big soft out-of-focus flake
type Flake = { x: number; y: number; vx: number; vy: number; r: number; fall: number; ph: number; sw: number; kind: number; rot: number; spin: number };
// k: 0 chunk of snow, 1 dust puff, 2 sparkle
type Part = { x: number; y: number; vx: number; vy: number; r: number; life: number; max: number; k: number; landed: boolean };
type Ball = {
  x: number; y: number; r: number; vx: number; vy: number; rot: number; on: Ball | null; ox: number; held: boolean; last: number;
  sq: number; dieIn: number; done: boolean;
};
type Sim = {
  roll: Ball | null;
  drag: { b: Ball; gx: number; gy: number } | null;
  hover: boolean;
  suppress: boolean;
  used: boolean;
};
type Gust = { x: number; y: number; vx: number; vy: number; life: number };

const CRUMBLE_V = 480; // px/s: a ball that hits the ground faster than this (dropped from more than ~100px) falls apart

function Snow({ calm }: { calm: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const calmRef = useRef(calm);
  calmRef.current = calm;

  useEffect(() => {
    const cv = ref.current;
    if (!cv || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const g = cv.getContext("2d");
    if (!g) return;
    const html = document.documentElement;

    const COL = 6; // width of one pile column
    let W = 0, H = 0, dpr = 1, cols = 0, floor = 0, maxPile = 28;
    let pile = new Float32Array(0);
    let flakes: Flake[] = [];
    let balls: Ball[] = [];
    let parts: Part[] = [];
    const gusts: Gust[] = [];
    const mouse = { x: -999, y: -999, vx: 0, vy: 0, t: 0 };
    const ptr = { x: 0, y: 0 };
    const S: Sim = { roll: null, drag: null, hover: false, suppress: false, used: false };
    let burst = 0;
    let rollSound = 0;

    // a soft round sprite for the out-of-focus flakes
    const bokeh = document.createElement("canvas");
    bokeh.width = bokeh.height = 32;
    {
      const bg = bokeh.getContext("2d");
      if (bg) {
        const gr = bg.createRadialGradient(16, 16, 1, 16, 16, 16);
        gr.addColorStop(0, "rgba(255,255,255,0.9)");
        gr.addColorStop(0.55, "rgba(255,255,255,0.4)");
        gr.addColorStop(1, "rgba(255,255,255,0)");
        bg.fillStyle = gr;
        bg.fillRect(0, 0, 32, 32);
      }
    }

    const target = () => Math.round(Math.min(W < 640 ? 70 : 170, Math.max(40, W / 9)) * (calmRef.current ? 0.4 : 1));
    const spawn = (anywhere: boolean): Flake => {
      const q = Math.random();
      const kind = q < 0.16 ? 1 : q < 0.23 ? 2 : 0;
      const r = kind === 0 ? 0.6 + Math.random() * 1.1 : kind === 1 ? 2.4 + Math.random() * 1.6 : 3.5 + Math.random() * 2.5;
      return {
        x: Math.random() * W, y: anywhere ? Math.random() * H : -10 - Math.random() * 40, vx: 0, vy: 0, r, kind,
        fall: (kind === 2 ? 14 : 18) + Math.random() * (kind === 1 ? 22 : 32) + (kind === 0 ? r * 8 : 0),
        ph: Math.random() * 6.28, sw: 8 + Math.random() * 26, rot: Math.random() * 6.28, spin: (Math.random() - 0.5) * 1.6,
      };
    };
    const colOf = (x: number) => clamp(Math.floor(x / COL), 0, Math.max(0, cols - 1));
    const deposit = (x: number, amount: number) => {
      const c = colOf(x);
      for (let k = -2; k <= 2; k++) {
        const cc = c + k;
        if (cc >= 0 && cc < cols) pile[cc] = Math.min(maxPile, pile[cc] + amount * (k === 0 ? 0.4 : Math.abs(k) === 1 ? 0.22 : 0.08));
      }
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      W = window.innerWidth;
      H = window.innerHeight;
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const nc = Math.ceil(W / COL) + 1;
      if (nc !== cols) {
        const next = new Float32Array(nc);
        next.set(pile.subarray(0, Math.min(pile.length, nc)));
        pile = next;
        cols = nc;
      }
      maxPile = W < 640 ? 14 : 30;
      // On a phone the bottom menu covers the screen edge, so the snow lies on top of it.
      const nav = document.getElementById("mobile-nav");
      floor = H - (nav && nav.offsetParent !== null ? nav.getBoundingClientRect().height : 0);
    };
    resize();
    flakes = Array.from({ length: target() }, () => spawn(true));
    {
      // snow has already settled if you have been here a while
      const el = Math.min(1, (Date.now() - snowStart()) / 360000);
      for (let c = 0; c < cols; c++) {
        pile[c] = maxPile * (0.2 + 0.5 * el) * (0.8 + 0.2 * Math.sin(c * 0.21) + 0.1 * Math.sin(c * 0.057));
      }
    }

    /* ---------- particles ---------- */
    const addPart = (p: Part) => { if (parts.length < 500) parts.push(p); };
    const chunks = (x: number, y: number, n: number, speed: number, up = 1, spread = 6.28, dir = -1.57) => {
      for (let i = 0; i < n; i++) {
        const a = dir + (Math.random() - 0.5) * spread, sp = speed * (0.35 + Math.random() * 0.8);
        addPart({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * up - Math.random() * speed * 0.2, r: 0.9 + Math.random() * 2.6, life: 0, max: 1.4 + Math.random() * 0.8, k: 0, landed: false });
      }
    };
    const dust = (x: number, y: number, n: number, size: number) => {
      for (let i = 0; i < n; i++) addPart({ x: x + (Math.random() - 0.5) * size, y: y + (Math.random() - 0.5) * size * 0.5, vx: (Math.random() - 0.5) * 70, vy: -Math.random() * 45, r: size * (0.25 + Math.random() * 0.35), life: 0, max: 0.55 + Math.random() * 0.4, k: 1, landed: false });
    };
    const glitter = (x: number, y: number, n: number) => {
      for (let i = 0; i < n; i++) addPart({ x: x + (Math.random() - 0.5) * 60, y: y + (Math.random() - 0.5) * 50, vx: (Math.random() - 0.5) * 40, vy: -20 - Math.random() * 50, r: 2 + Math.random() * 3, life: 0, max: 0.9 + Math.random() * 0.8, k: 2, landed: false });
    };

    /* ---------- snowballs ---------- */
    const depthOf = (b: Ball) => {
      let d = 0;
      let p = b.on;
      while (p && d < 12) { d++; p = p.on; }
      return d;
    };
    const isUnder = (b: Ball, anc: Ball) => {
      let p = b.on;
      let n = 0;
      while (p && n < 12) { if (p === anc) return true; p = p.on; n++; }
      return false;
    };
    const ballAt = (x: number, y: number) => {
      let best: Ball | null = null;
      for (const b of balls) if (b.dieIn < 0 && Math.hypot(x - b.x, y - b.y) <= b.r + 3 && (!best || b.r < best.r)) best = b;
      return best;
    };
    // a ball and everything stacked on it start to shake, then fall apart one after another from the top
    const crumbleAll = (base: Ball, delay = 0) => {
      const list = balls.filter((x) => x === base || isUnder(x, base)).sort((a, b) => depthOf(b) - depthOf(a));
      list.forEach((x, i) => {
        if (x.dieIn < 0) x.dieIn = delay + i * 0.13;
        x.held = false;
        if (S.drag && S.drag.b === x) S.drag = null;
        if (S.roll === x) S.roll = null;
      });
    };
    const burstBall = (b: Ball) => {
      const n = Math.round(12 + b.r * 1.7);
      chunks(b.x, b.y, n, 150 + b.r * 6, 1, 6.28, -1.57);
      chunks(b.x, b.y, Math.round(n * 0.4), 110, 0.5, 3.2, 0);
      dust(b.x, b.y, 6 + Math.round(b.r / 6), b.r * 1.5);
      balls = balls.filter((x) => x !== b);
      for (const x of balls) if (x.on === b) x.on = null;
      playSound("crumble", 0.45 + b.r / 70);
    };
    const interactive = (t: EventTarget | null) =>
      t instanceof Element && !!t.closest("a,button,input,select,textarea,label,summary,video,audio,[role=button],[role=tab],[role=menuitem],[role=switch],[contenteditable=true]");
    const onPile = (x: number, y: number) => {
      const c = colOf(x);
      return pile[c] > 2.5 && y >= floor - pile[c] - 6 && y <= floor + 30;
    };
    const setHover = (h: boolean) => {
      if (h !== S.hover) { S.hover = h; html.classList.toggle("snowball-hover", h); }
    };

    const move = (e: PointerEvent) => {
      const now = performance.now();
      const dt = Math.max(8, now - mouse.t);
      mouse.vx = ((e.clientX - mouse.x) / dt) * 16;
      mouse.vy = ((e.clientY - mouse.y) / dt) * 16;
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.t = now;
      ptr.x = e.clientX;
      ptr.y = e.clientY;
      // moving the pointer makes a gust of wind that carries the flakes along and swirls them
      const sp = Math.hypot(mouse.vx, mouse.vy);
      if (sp > 1.2 && sp < 400 && e.pointerType !== "touch" && !S.roll && !S.drag) {
        gusts.push({ x: e.clientX, y: e.clientY, vx: clamp(mouse.vx * 60, -1100, 1100), vy: clamp(mouse.vy * 60, -1100, 1100), life: 1 });
        if (gusts.length > 22) gusts.shift();
      }
      if (e.pointerType === "mouse" && !S.roll && !S.drag) {
        setHover(!!ballAt(e.clientX, e.clientY) || (onPile(e.clientX, e.clientY) && !interactive(e.target)));
      }
    };
    const leave = () => { mouse.x = mouse.y = -999; };
    const boost = () => { burst = 2.2; };

    const down = (e: PointerEvent) => {
      move(e);
      if (e.button !== 0 || e.pointerType === "touch") return;
      unlockAudio();
      const b = ballAt(e.clientX, e.clientY);
      if (b) {
        S.suppress = true;
        S.used = true;
        const now = performance.now();
        if (now - b.last < 380) {
          // double click: the ball (and anything stacked on it) falls apart
          crumbleAll(b, 0);
          return;
        }
        b.last = now;
        b.on = null;
        b.held = true;
        b.vx = b.vy = 0;
        S.drag = { b, gx: b.x - e.clientX, gy: b.y - e.clientY };
        dust(b.x, b.y + b.r * 0.6, 4, b.r);
        playSound("snowpop", 0.8);
        html.classList.add("snowball-drag");
        window.getSelection()?.removeAllRanges();
        e.preventDefault();
      } else if (onPile(e.clientX, e.clientY) && !interactive(e.target)) {
        S.suppress = true;
        S.used = true;
        if (balls.length >= 8) crumbleAll(balls[0], 0);
        const nb: Ball = { x: clamp(e.clientX, 8, W - 8), y: floor - 10, r: 8, vx: 0, vy: 0, rot: 0, on: null, ox: 0, held: true, last: 0, sq: 0, dieIn: -1, done: false };
        balls.push(nb);
        S.roll = nb;
        dust(nb.x, floor - 6, 5, 16);
        playSound("snowpop", 0.7);
        html.classList.add("snowball-drag");
        window.getSelection()?.removeAllRanges();
        e.preventDefault();
      }
    };
    const up = () => {
      const rb = S.roll;
      const dr = S.drag;
      if (rb) {
        rb.held = false;
        rb.vx = clamp(mouse.vx * 50, -260, 260);
        rb.vy = 0;
        if (rb.r < 11) { balls = balls.filter((x) => x !== rb); dust(rb.x, rb.y, 4, 14); } // barely rolled: just a crumb
        else { dust(rb.x, floor - 4, 5, rb.r); rb.sq = 0.5; playSound("snowpat", 0.5); }
        S.roll = null;
      }
      if (dr) {
        dr.b.held = false;
        // only a real flick throws the ball; letting go while the pointer is still just drops it
        const flick = Math.hypot(mouse.vx, mouse.vy) > 4;
        dr.b.vx = flick ? clamp(mouse.vx * 22, -420, 420) : 0;
        dr.b.vy = flick ? clamp(mouse.vy * 22, -420, 420) : 0;
        S.drag = null;
      }
      if (rb || dr) {
        html.classList.remove("snowball-drag");
        window.setTimeout(() => { S.suppress = false; }, 80);
      }
      leave();
    };
    // a click that started on a ball or on the snow must not also press whatever lies underneath
    const click = (e: MouseEvent) => {
      if (S.suppress) { e.preventDefault(); e.stopPropagation(); }
    };

    /* ---------- snow on buttons shakes off when you point at it ---------- */
    const CAPS = ".btn-tally, .btn-ghost, nav[aria-label='Main'] a, #mobile-nav a";
    const shaken = new WeakMap<Element, number>();
    const shake = (el: HTMLElement) => {
      const now = Date.now();
      if (now - (shaken.get(el) ?? 0) < 9000) return;
      const amt = parseFloat(getComputedStyle(html).getPropertyValue("--snow-amt")) || 0.12;
      if (amt < 0.2) return; // not much snow there yet
      shaken.set(el, now);
      const r = el.getBoundingClientRect();
      const n = Math.round(6 + (Math.min(r.width, 160) / 9) * amt * 2);
      for (let i = 0; i < n; i++) {
        const x = r.left + r.width * (0.1 + Math.random() * 0.8);
        addPart({ x, y: r.top + 2, vx: (Math.random() - 0.5) * 70, vy: -10 - Math.random() * 50, r: 0.9 + Math.random() * 2.2, life: 0, max: 1.6, k: 0, landed: false });
      }
      dust(r.left + r.width / 2, r.top + 2, 3, Math.min(60, r.width * 0.5));
      playSound("snowpop", 0.35);
      el.dataset.snowshake = "off";
      el.style.setProperty("--snowc", "0.03");
      window.setTimeout(() => {
        el.dataset.snowshake = "grow";
        el.style.setProperty("--snowc", String(amt));
        window.setTimeout(() => { delete el.dataset.snowshake; el.style.removeProperty("--snowc"); }, 42000);
      }, 600);
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType === "touch" || !(e.target instanceof Element)) return;
      const el = e.target.closest(CAPS);
      if (el instanceof HTMLElement) shake(el);
    };

    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", down, { capture: true });
    window.addEventListener("pointerup", up, { passive: true });
    window.addEventListener("pointercancel", up, { passive: true });
    window.addEventListener("click", click, { capture: true });
    window.addEventListener("pointerover", over, { passive: true });
    document.addEventListener("mouseleave", leave);
    window.addEventListener("resize", resize);
    window.addEventListener("autotube-theme", boost);
    boost();

    /* ---------- drawing ---------- */
    const drawBall = (b: Ball) => {
      const dying = b.dieIn >= 0;
      const jx = dying ? (Math.random() - 0.5) * 3.2 : 0;
      const jy = dying ? (Math.random() - 0.5) * 2 : 0;
      g.save();
      g.translate(b.x + jx, b.y + jy);
      if (b.sq > 0.01) {
        const k = b.sq * Math.cos((1 - b.sq) * 9);
        g.translate(0, b.r);
        g.scale(1 + k * 0.2, 1 - k * 0.2);
        g.translate(0, -b.r);
      }
      if (b.held && !S.roll) {
        g.fillStyle = "rgba(20,40,70,0.18)";
        g.beginPath();
        g.ellipse(0, floor - 1 - b.y, b.r * 0.9, b.r * 0.16, 0, 0, 6.2832);
        g.fill();
      }
      const gr = g.createRadialGradient(-b.r * 0.36, -b.r * 0.42, b.r * 0.08, 0, 0, b.r);
      gr.addColorStop(0, "#ffffff");
      gr.addColorStop(0.55, "#eef4fb");
      gr.addColorStop(1, "#b4c8de");
      g.fillStyle = gr;
      g.beginPath();
      g.arc(0, 0, b.r, 0, 6.2832);
      g.fill();
      // lumps and sparkles that turn as it rolls
      for (let i = 0; i < 6; i++) {
        const a = b.rot + i * 1.05 + i * 0.3;
        const k = 0.25 + 0.11 * i;
        const px = Math.cos(a) * b.r * k, py = Math.sin(a) * b.r * k * 0.92;
        g.fillStyle = "rgba(160,184,212,0.42)";
        g.beginPath();
        g.arc(px, py, Math.max(1.1, b.r * 0.09), 0, 6.2832);
        g.fill();
        if (i % 2 === 0) { g.fillStyle = "rgba(255,255,255,0.9)"; g.fillRect(px + b.r * 0.06, py - b.r * 0.1, 1.2, 1.2); }
      }
      // cracks show a ball is about to break (held high above the floor, or shaking)
      if (dying || (b.held && !S.roll && floor - b.y - b.r > 100)) {
        g.strokeStyle = "rgba(110,140,175,0.75)";
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(-b.r * 0.1, -b.r * 0.8); g.lineTo(b.r * 0.05, -b.r * 0.35); g.lineTo(-b.r * 0.2, -b.r * 0.1); g.lineTo(b.r * 0.1, b.r * 0.3);
        g.moveTo(b.r * 0.05, -b.r * 0.35); g.lineTo(b.r * 0.4, -b.r * 0.25);
        g.stroke();
      }
      g.restore();
    };
    const dot = (x: number, y: number, r: number, col: string) => {
      g.fillStyle = col;
      g.beginPath();
      g.arc(x, y, r, 0, 6.2832);
      g.fill();
    };
    const drawSnowman = (chain: Ball[]) => {
      const n = chain.length;
      const head = chain[n - 1];
      const body = chain[n - 2];
      const hr = head.r;
      if (n >= 3) {
        // stick arms behind the scarf
        g.strokeStyle = "#6b4423";
        g.lineCap = "round";
        g.lineWidth = Math.max(2, body.r * 0.07);
        for (const s of [-1, 1]) {
          g.beginPath();
          g.moveTo(body.x + s * body.r * 0.82, body.y - body.r * 0.1);
          g.lineTo(body.x + s * body.r * 1.65, body.y - body.r * 0.62 + Math.sin(performance.now() / 500 + s) * 2);
          g.moveTo(body.x + s * body.r * 1.38, body.y - body.r * 0.46);
          g.lineTo(body.x + s * body.r * 1.5, body.y - body.r * 0.9);
          g.stroke();
        }
      }
      for (let k = -1; k <= 1; k++) dot(body.x, body.y + k * body.r * 0.34, Math.max(1.5, body.r * 0.075), "#1d2430");
      if (n >= 3) {
        g.fillStyle = "#d91e2b";
        g.beginPath();
        g.ellipse(head.x, head.y + hr * 0.8, hr * 0.74, hr * 0.17, 0, 0, 6.2832);
        g.fill();
        g.fillRect(head.x + hr * 0.25, head.y + hr * 0.82, hr * 0.26, hr * 0.62);
        g.fillStyle = "#b21622";
        g.fillRect(head.x + hr * 0.25, head.y + hr * 1.2, hr * 0.26, hr * 0.08);
      }
      dot(head.x - hr * 0.3, head.y - hr * 0.16, Math.max(1.6, hr * 0.09), "#1d2430");
      dot(head.x + hr * 0.3, head.y - hr * 0.16, Math.max(1.6, hr * 0.09), "#1d2430");
      g.fillStyle = "#ff8a1f";
      g.beginPath();
      g.moveTo(head.x, head.y - hr * 0.02);
      g.lineTo(head.x + hr * 0.7, head.y + hr * 0.12);
      g.lineTo(head.x, head.y + hr * 0.2);
      g.closePath();
      g.fill();
      for (let i = 0; i < 5; i++) {
        const a = Math.PI * (0.2 + 0.15 * i);
        dot(head.x + Math.cos(a) * hr * 0.46, head.y + hr * 0.12 + Math.sin(a) * hr * 0.3, Math.max(1.2, hr * 0.055), "#1d2430");
      }
      if (n >= 3) {
        g.fillStyle = "#1d2430";
        g.beginPath();
        g.ellipse(head.x, head.y - hr * 0.8, hr * 0.88, hr * 0.15, 0, 0, 6.2832);
        g.fill();
        g.fillRect(head.x - hr * 0.5, head.y - hr * 1.62, hr, hr * 0.84);
        g.beginPath();
        g.ellipse(head.x, head.y - hr * 1.62, hr * 0.5, hr * 0.12, 0, 0, 6.2832);
        g.fill();
        g.fillStyle = "#d91e2b";
        g.fillRect(head.x - hr * 0.5, head.y - hr * 0.98, hr, hr * 0.16);
      }
    };
    const crystal = (f: Flake) => {
      const arms = 6;
      for (let i = 0; i < arms; i++) {
        const a = f.rot + (i * Math.PI * 2) / arms, c = Math.cos(a), s = Math.sin(a), r = f.r;
        g.moveTo(f.x, f.y);
        g.lineTo(f.x + c * r, f.y + s * r);
        const bx = f.x + c * r * 0.6, by = f.y + s * r * 0.6;
        for (const sg of [-1, 1]) {
          const a2 = a + sg * 0.9;
          g.moveTo(bx, by);
          g.lineTo(bx + Math.cos(a2) * r * 0.38, by + Math.sin(a2) * r * 0.38);
        }
      }
    };

    let raf = 0;
    let last = performance.now();
    let t = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      burst = Math.max(0, burst - dt);
      mouse.vx *= 0.8;
      mouse.vy *= 0.8;
      rollSound -= dt;
      for (let i = gusts.length - 1; i >= 0; i--) { gusts[i].life -= dt * 1.1; if (gusts[i].life <= 0) gusts.splice(i, 1); }
      const want = target() + (burst > 0 ? 70 : 0);
      while (flakes.length < want) flakes.push(spawn(false));
      if (flakes.length > want && burst <= 0) flakes.length = want;

      g.clearRect(0, 0, W, H);
      const mv = Math.min(60, Math.hypot(mouse.vx, mouse.vy));
      // motion: drift and sway, then wind from the pointer; out-of-focus flakes are drawn first, sharp ones on top
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.vx += (Math.sin(t * 0.8 + f.ph) * f.sw * 0.55 - f.vx) * Math.min(1, dt * 1.4);
        f.vy += (f.fall - f.vy) * Math.min(1, dt * 1.1);
        for (const gu of gusts) {
          const dx = f.x - gu.x, dy = f.y - gu.y, d2 = dx * dx + dy * dy;
          if (d2 > 22500) continue;
          const d = Math.sqrt(d2) || 1;
          const fall = Math.pow(1 - d / 150, 1.5) * gu.life;
          const sp = Math.hypot(gu.vx, gu.vy);
          f.vx += (gu.vx * fall * 4.2 + (-dy / d) * sp * fall * 1.6) * dt;
          f.vy += (gu.vy * fall * 4.2 + (dx / d) * sp * fall * 1.6) * dt;
        }
        f.vx = clamp(f.vx, -900, 900);
        f.vy = clamp(f.vy, -700, 900);
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.rot += (f.spin + f.vx * 0.004) * dt * 2;
        if (f.x < -20) f.x = W + 15;
        else if (f.x > W + 20) f.x = -15;
        const c = colOf(f.x);
        if (f.y >= floor - pile[c] || f.y > H + 20) {
          if (f.y >= floor - pile[c] && pile[c] < maxPile) deposit(f.x, 1.2 + f.r * 0.9);
          flakes[i] = spawn(false);
          continue;
        }
        if (f.kind === 2) {
          g.globalAlpha = 0.5;
          g.drawImage(bokeh, f.x - f.r * 1.6, f.y - f.r * 1.6, f.r * 3.2, f.r * 3.2);
          g.globalAlpha = 1;
        }
      }
      g.beginPath();
      for (const f of flakes) {
        if (f.kind === 0) { g.moveTo(f.x + f.r, f.y); g.arc(f.x, f.y, f.r, 0, 6.2832); }
      }
      g.fillStyle = "rgba(255,255,255,0.92)";
      g.fill();
      g.beginPath();
      for (const f of flakes) if (f.kind === 1) crystal(f);
      g.strokeStyle = "rgba(240,248,255,0.95)";
      g.lineWidth = 0.9;
      g.lineCap = "round";
      g.stroke();

      // the pointer pushes snow on the pile sideways (not while you are rolling or carrying a ball)
      if (!S.roll && !S.drag && mouse.y > floor - maxPile - 60 && mouse.y < H + 10 && mv > 1.5) {
        const mc = Math.floor(mouse.x / COL);
        for (let k = -8; k <= 8; k++) {
          const c = mc + k;
          if (c < 1 || c >= cols - 1) continue;
          const take = Math.min(pile[c], 0.5 * (1 - Math.abs(k) / 9));
          pile[c] -= take;
          pile[Math.max(0, Math.min(cols - 1, c + (mouse.vx >= 0 ? 4 : -4) + (k < 0 ? -1 : 1)))] += take * 0.7;
          if (Math.random() < 0.08 * take) addPart({ x: c * COL, y: floor - pile[c], vx: mouse.vx * 14 + (Math.random() - 0.5) * 40, vy: -30 - Math.random() * 50, r: 0.8 + Math.random(), life: 0, max: 1.1, k: 0, landed: false });
        }
      }
      // heaps settle: a column much taller than its neighbours slumps a little
      for (let c = 1; c < cols - 1; c++) {
        const l = pile[c] - pile[c - 1], r = pile[c] - pile[c + 1];
        if (l > 2.2) { pile[c] -= 0.04; pile[c - 1] += 0.04; }
        if (r > 2.2) { pile[c] -= 0.04; pile[c + 1] += 0.04; }
        if (pile[c] > maxPile) pile[c] = maxPile;
      }

      /* ---- snowballs ---- */
      const order = balls.slice().sort((a, b) => depthOf(a) - depthOf(b));
      const ground = floor - 2;
      for (const b of order) {
        b.sq = Math.max(0, b.sq - dt * 2.4);
        if (b.dieIn >= 0) {
          b.dieIn -= dt;
          if (b.on && balls.includes(b.on)) { b.x = b.on.x + b.ox; b.y = b.on.y - (b.on.r + b.r) * 0.86; }
          if (b.dieIn < 0) burstBall(b);
          continue;
        }
        if (b === S.roll) {
          // rolling: follows the pointer along the snow, scooping it up and growing
          const prev = b.x;
          b.x += (clamp(ptr.x, b.r, W - b.r) - b.x) * 0.5;
          const moved = Math.abs(b.x - prev);
          b.rot += (b.x - prev) / b.r;
          let took = 0;
          const cc = colOf(b.x);
          const span = Math.ceil((b.r * 0.7) / COL) + 1;
          for (let k = -span; k <= span; k++) {
            const c = cc + k;
            if (c < 0 || c >= cols) continue;
            const take = Math.min(pile[c], moved * 0.05);
            pile[c] -= take;
            took += take;
          }
          const r0 = b.r;
          b.r = Math.min(46, b.r + took * 0.08 + (took > 0 ? moved * 0.03 : 0));
          b.y = ground - b.r;
          if (moved > 0.8) {
            // spray of snow kicked up behind the ball, and a crunch you can hear
            const dir = Math.sign(b.x - prev) || 1;
            const nspray = Math.min(3, 1 + Math.floor(moved / 4));
            for (let i = 0; i < nspray; i++) addPart({ x: b.x - dir * b.r * 0.8, y: ground - 2, vx: -dir * (40 + Math.random() * 110), vy: -(50 + Math.random() * 170), r: 0.7 + Math.random() * 1.6, life: 0, max: 0.9, k: 0, landed: false });
            if (rollSound <= 0) { playSound("snowroll", Math.min(1, 0.3 + moved / 12)); rollSound = 0.09; }
            if (b.r - r0 > 0.05 && Math.random() < 0.25) dust(b.x - dir * b.r, ground - 4, 1, 10);
          }
          continue;
        }
        const dr = S.drag;
        if (b.held && dr && dr.b === b) {
          b.x = clamp(ptr.x + dr.gx, b.r, W - b.r);
          b.y = clamp(ptr.y + dr.gy, b.r, ground - b.r);
          continue;
        }
        if (b.on) {
          const p = b.on;
          if (!balls.includes(p)) {
            b.on = null;
          } else {
            b.x = p.x + b.ox;
            b.y = p.y - (p.r + b.r) * 0.86;
            b.vx = b.vy = 0;
            continue;
          }
        }
        b.vy += 1100 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        const gy = ground - b.r;
        if (b.y >= gy) {
          const hit = b.vy;
          b.y = gy;
          if (hit > CRUMBLE_V) {
            // dropped from too high: it falls apart (and whatever is stacked on it)
            crumbleAll(b, 0);
            b.vx = b.vy = 0;
            continue;
          }
          if (hit > 140) { b.sq = Math.min(1, hit / 480); dust(b.x, floor - 4, 3, b.r); playSound("snowpat", Math.min(1, hit / 420)); }
          b.vy = hit > 90 ? -hit * 0.22 : 0;
          b.vx *= Math.exp(-(balls.some((o) => o.on === b) ? 9 : 6) * dt);
          if (Math.abs(b.vx) < 3) b.vx = 0;
        }
        if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.3; }
        if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx) * 0.3; }
        b.rot += (b.vx / b.r) * dt;
        for (const o of balls) {
          if (o === b || o.dieIn >= 0 || o.held || isUnder(o, b) || o === b.on) continue; // a ball you are holding passes through, so you can place it on top
          const dx = b.x - o.x, dy = b.y - o.y;
          const d = Math.hypot(dx, dy) || 0.01;
          const min = b.r + o.r;
          if (d >= min) continue;
          const free = !o.on;
          const landing = b.vy > 0 && dy < 0 && Math.abs(dx) < o.r * 0.85 && !balls.some((x) => x.on === o);
          if (landing && depthOf(o) >= 2) {
            // a fourth ball is too much: the whole snowman crumbles
            b.on = o; b.ox = dx * 0.35; b.vx = b.vy = 0;
            let base = o;
            while (base.on) base = base.on;
            crumbleAll(base, 0.05);
            playSound("snowpat", 0.8);
            break;
          }
          if (landing && b.r <= o.r * 1.02) {
            // a smaller ball landing on top of a bigger one packs on
            b.on = o;
            b.ox = dx * 0.35;
            b.vx = b.vy = 0;
            dust(b.x, b.y + b.r * 0.7, 4, b.r);
            playSound("snowpat", 0.8);
            if (depthOf(b) === 2 && !b.done) { b.done = true; glitter(b.x, b.y - b.r * 2, 14); playSound("jingle", 0.5); }
            break;
          }
          const nx = dx / d, ny = dy / d, push = min - d;
          b.x += nx * push * (free ? 0.5 : 1);
          b.y += ny * push * (free ? 0.5 : 1);
          if (free) { o.x -= nx * push * 0.5; o.y -= ny * push * 0.5; }
          const vn = b.vx * nx + b.vy * ny;
          if (vn < 0) { b.vx -= 1.3 * vn * nx; b.vy -= 1.3 * vn * ny; }
        }
        b.y = Math.min(b.y, gy);
      }

      for (const b of order) drawBall(b);
      for (const b of order) {
        if (b.on || b.dieIn >= 0 || !order.some((o) => o.on === b)) continue;
        const chain: Ball[] = [b];
        let cur: Ball | undefined = order.find((o) => o.on === b);
        while (cur && chain.length < 5) {
          chain.push(cur);
          const from: Ball = cur;
          cur = order.find((o) => o.on === from);
        }
        if (chain.length >= 2) drawSnowman(chain);
      }

      // draw the pile as one soft white shape, over the bottoms of the balls
      let any = false;
      for (let c = 0; c < cols; c++) if (pile[c] > 0.4) { any = true; break; }
      if (any) {
        g.beginPath();
        g.moveTo(0, H);
        g.lineTo(0, floor);
        for (let c = 0; c < cols; c++) g.lineTo(c * COL, floor - pile[c]);
        g.lineTo(W, floor);
        g.lineTo(W, H);
        g.closePath();
        g.fillStyle = "rgba(246,250,255,0.96)";
        g.fill();
        g.strokeStyle = "rgba(255,255,255,0.9)";
        g.lineWidth = 1.5;
        g.beginPath();
        for (let c = 0; c < cols; c++) { const y = floor - pile[c] - 0.5; c ? g.lineTo(c * COL, y) : g.moveTo(0, y); }
        g.stroke();
      }

      /* ---- particles: chunks, dust and sparkles ---- */
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life += dt;
        if (p.k === 0) {
          p.vy += 1000 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          const c = colOf(p.x);
          const fl = floor - pile[c];
          if (p.y >= fl) {
            p.y = fl;
            if (!p.landed) { p.landed = true; deposit(p.x, 0.5 + p.r * 0.25); p.life = Math.max(p.life, p.max - 0.45); }
            p.vy = p.vy > 160 ? -p.vy * 0.25 : 0;
            p.vx *= 0.6;
          }
          if (p.life >= p.max) { parts.splice(i, 1); continue; }
          g.globalAlpha = Math.min(1, (p.max - p.life) * 2.2);
          g.fillStyle = "#f6faff";
          g.beginPath();
          g.arc(p.x, p.y, p.r, 0, 6.2832);
          g.fill();
          g.fillStyle = "rgba(150,176,208,0.5)";
          g.beginPath();
          g.arc(p.x + p.r * 0.25, p.y + p.r * 0.3, p.r * 0.55, 0, 6.2832);
          g.fill();
          g.globalAlpha = 1;
        } else if (p.k === 1) {
          if (p.life >= p.max) { parts.splice(i, 1); continue; }
          p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.r += 26 * dt;
          const a = 0.5 * (1 - p.life / p.max);
          g.fillStyle = `rgba(240,247,255,${a.toFixed(3)})`;
          g.beginPath();
          g.arc(p.x, p.y, p.r, 0, 6.2832);
          g.fill();
        } else {
          if (p.life >= p.max) { parts.splice(i, 1); continue; }
          p.x += p.vx * dt; p.y += p.vy * dt;
          const a = Math.sin((p.life / p.max) * Math.PI), r = p.r * (0.6 + a * 0.6);
          g.strokeStyle = `rgba(255,236,160,${a.toFixed(2)})`;
          g.lineWidth = 1.2;
          g.beginPath();
          g.moveTo(p.x - r, p.y); g.lineTo(p.x + r, p.y); g.moveTo(p.x, p.y - r); g.lineTo(p.x, p.y + r);
          g.moveTo(p.x - r * 0.5, p.y - r * 0.5); g.lineTo(p.x + r * 0.5, p.y + r * 0.5); g.moveTo(p.x + r * 0.5, p.y - r * 0.5); g.lineTo(p.x - r * 0.5, p.y + r * 0.5);
          g.stroke();
        }
      }

      // a short hint, once, for people with a mouse
      if (!S.used && W >= 640 && t > 3 && t < 20) {
        const a = Math.min(1, (t - 3) / 1.5, (20 - t) / 1.5);
        const msg = "Drag the snow at the bottom to roll a snowball. Stack 2 or 3 for a snowman. A 4th ball, or a drop from high up, makes it crumble!";
        g.font = "600 12.5px system-ui, sans-serif";
        const w = g.measureText(msg).width + 24;
        const x = (W - w) / 2, y = floor - maxPile - 44;
        g.globalAlpha = a * 0.9;
        g.fillStyle = "rgba(12,48,30,0.88)";
        g.beginPath();
        g.moveTo(x + 12, y);
        g.lineTo(x + w - 12, y);
        g.quadraticCurveTo(x + w, y, x + w, y + 12);
        g.lineTo(x + w, y + 14);
        g.quadraticCurveTo(x + w, y + 26, x + w - 12, y + 26);
        g.lineTo(x + 12, y + 26);
        g.quadraticCurveTo(x, y + 26, x, y + 14);
        g.lineTo(x, y + 12);
        g.quadraticCurveTo(x, y, x + 12, y);
        g.fill();
        g.fillStyle = "#fff";
        g.fillText(msg, x + 12, y + 17.5);
        g.globalAlpha = 1;
      }
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      html.classList.remove("snowball-hover", "snowball-drag");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", down, { capture: true });
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("click", click, { capture: true });
      window.removeEventListener("pointerover", over);
      document.removeEventListener("mouseleave", leave);
      window.removeEventListener("resize", resize);
      window.removeEventListener("autotube-theme", boost);
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-30 h-full w-full" />;
}
