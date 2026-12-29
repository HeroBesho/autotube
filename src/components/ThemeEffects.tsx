"use client";

import { useEffect, useRef } from "react";
import { useThemePrefs } from "@/lib/theme";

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
      return;
    }
    const start = snowStart();
    const tick = () => {
      const minutes = (Date.now() - start) / 60000;
      el.style.setProperty("--snow-amt", Math.min(1, 0.12 + (minutes / 10) * 0.88).toFixed(3));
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

type Bulb = { x: number; wy: number; ang: number; vel: number; ph: number; col: RGB; hot: number };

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
    const ANCH = -4;

    let W = 0, HC = 60, dpr = 1, sag = 26, S = 340, size = 1, swags = 3;
    let bulbs: Bulb[] = [];
    const m = { x: -999, y: -999, vx: 0, t: 0 };

    const build = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth;
      const small = W < 640;
      sag = small ? 15 : 26;
      size = small ? 0.85 : 1;
      HC = Math.round(sag + 50 * size);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(HC * dpr);
      cv.style.height = HC + "px";
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      swags = Math.max(2, Math.round(W / (small ? 240 : 340)));
      S = W / swags;
      const n = Math.max(6, Math.floor(W / (small ? 30 : 38)));
      bulbs = [];
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5) * (W / n);
        const k = Math.min(swags - 1, Math.floor(x / S));
        const u = (x - k * S) / S;
        bulbs.push({ x, wy: ANCH + sag * 4 * u * (1 - u), ang: 0, vel: 0, ph: i * 1.37, col: PALETTE[i % PALETTE.length], hot: 0 });
      }
    };

    const draw = (t: number, dt: number) => {
      g.clearRect(0, 0, W, HC);

      // the wire: one sagging curve between pegs
      g.lineCap = "round";
      g.beginPath();
      for (let k = 0; k < swags; k++) {
        g.moveTo(k * S, ANCH);
        g.quadraticCurveTo(k * S + S / 2, ANCH + 2 * sag, (k + 1) * S, ANCH);
      }
      g.strokeStyle = "#0e3320";
      g.lineWidth = 2.6;
      g.stroke();
      g.save();
      g.translate(0, -0.9);
      g.strokeStyle = "rgba(130,210,160,0.35)";
      g.lineWidth = 0.8;
      g.stroke();
      g.restore();

      // physics: each bulb is a little pendulum that the mouse can knock
      const strength = calmRef.current ? 0.5 : 1;
      m.vx *= 0.88;
      const bright: number[] = [];
      for (let i = 0; i < bulbs.length; i++) {
        const b = bulbs[i];
        if (!reduce) {
          const tipx = b.x + Math.sin(b.ang) * 18 * size;
          const tipy = b.wy + Math.cos(b.ang) * 18 * size;
          const d = Math.hypot(m.x - tipx, m.y - tipy);
          const p = Math.max(0, 1 - d / 90);
          b.hot += (p - b.hot) * Math.min(1, dt * 8);
          if (p > 0) b.vel += p * clamp(m.vx, -45, 45) * 0.045 * strength;
          const wind = Math.sin(t * 0.8 + b.x * 0.012) * 0.045 * strength;
          b.vel += (-42 * (b.ang - wind) - 2.4 * b.vel) * dt;
          b.ang = clamp(b.ang + b.vel * dt, -1.2, 1.2);
        }
        const tw = calmRef.current ? 0.1 : 0.26;
        const v = reduce ? 0.85 : 0.76 + tw * Math.sin(t * 2.2 + b.ph) + 0.1 * Math.sin(t * 0.7 - b.x * 0.01);
        bright.push(clamp(v + b.hot * 0.35, 0.3, 1.2));
      }

      // pass 1: the glow, added on top of whatever is behind
      g.globalCompositeOperation = "lighter";
      for (let i = 0; i < bulbs.length; i++) {
        const b = bulbs[i];
        const lv = bright[i];
        g.save();
        g.translate(b.x, b.wy);
        g.rotate(-b.ang);
        g.scale(size, size);
        const gl = g.createRadialGradient(0, 15, 1, 0, 15, 30);
        const a = clamp(lv, 0, 1.2) * 0.68 * (1 + b.hot * 0.5);
        gl.addColorStop(0, `rgba(${b.col[0]},${b.col[1]},${b.col[2]},${a.toFixed(3)})`);
        gl.addColorStop(0.4, `rgba(${b.col[0]},${b.col[1]},${b.col[2]},${(a * 0.32).toFixed(3)})`);
        gl.addColorStop(1, `rgba(${b.col[0]},${b.col[1]},${b.col[2]},0)`);
        g.fillStyle = gl;
        g.fillRect(-32, -16, 64, 64);
        g.restore();
      }
      g.globalCompositeOperation = "source-over";

      // pass 2: the bulbs themselves, shaded to look round
      for (let i = 0; i < bulbs.length; i++) {
        const b = bulbs[i];
        const lv = bright[i];
        g.save();
        g.translate(b.x, b.wy);
        g.rotate(-b.ang);
        g.scale(size, size);

        // little clip on the wire and the metal cap
        g.fillStyle = "#0e3320";
        g.beginPath();
        g.arc(0, 0, 1.8, 0, 6.2832);
        g.fill();
        const cap = g.createLinearGradient(-2.8, 0, 2.8, 0);
        cap.addColorStop(0, "#4a584d");
        cap.addColorStop(0.45, "#dfe7dd");
        cap.addColorStop(1, "#3f4d42");
        g.fillStyle = cap;
        g.fillRect(-2.8, 1.6, 5.6, 5);
        g.fillStyle = "rgba(0,0,0,0.28)";
        g.fillRect(-2.8, 4, 5.6, 0.8);

        // glass
        const body = () => {
          g.beginPath();
          g.moveTo(-2.7, 6.4);
          g.bezierCurveTo(-8.4, 10, -6.8, 22.5, 0, 23);
          g.bezierCurveTo(6.8, 22.5, 8.4, 10, 2.7, 6.4);
          g.closePath();
        };
        const lit = clamp(lv, 0.3, 1);
        const gr = g.createRadialGradient(-2.4, 12.5, 0.5, 0, 14.5, 11.5);
        gr.addColorStop(0, tint(b.col, 0.78));
        gr.addColorStop(0.28, tint(b.col, 0.28 * lit));
        gr.addColorStop(0.65, shade(b.col, 0.32 + 0.68 * lit));
        gr.addColorStop(1, shade(b.col, 0.16 + 0.3 * lit));
        body();
        g.fillStyle = gr;
        g.fill();
        g.strokeStyle = "rgba(0,0,0,0.3)";
        g.lineWidth = 0.7;
        g.stroke();
        // bounce light and shiny spot
        g.fillStyle = `rgba(255,255,255,${(0.12 + 0.18 * lit).toFixed(2)})`;
        g.beginPath();
        g.ellipse(2.8, 19, 2.2, 1.3, -0.5, 0, 6.2832);
        g.fill();
        g.fillStyle = `rgba(255,255,255,${(0.35 + 0.5 * lit).toFixed(2)})`;
        g.beginPath();
        g.ellipse(-2.8, 11.5, 1.5, 3.1, 0.28, 0, 6.2832);
        g.fill();
        g.restore();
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

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed left-0 top-0 z-[70] w-full" style={{ height: 70 }} />;
}

/* --------------------------------------------------------------------- snow */

type Flake = { x: number; y: number; r: number; vy: number; ph: number; sw: number };
type Ball = { x: number; y: number; r: number; vx: number; vy: number; rot: number; on: Ball | null; ox: number; held: boolean; last: number };
type Sim = {
  roll: Ball | null;
  drag: { b: Ball; gx: number; gy: number } | null;
  hover: boolean;
  suppress: boolean;
  used: boolean;
};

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
    const mouse = { x: -999, y: -999, vx: 0, vy: 0, t: 0 };
    const ptr = { x: 0, y: 0 };
    const S: Sim = { roll: null, drag: null, hover: false, suppress: false, used: false };
    let burst = 0;

    const target = () => Math.round(Math.min(W < 640 ? 55 : 130, Math.max(30, W / 14)) * (calmRef.current ? 0.4 : 1));
    const spawn = (anywhere: boolean): Flake => ({
      x: Math.random() * W,
      y: anywhere ? Math.random() * H : -10 - Math.random() * 40,
      r: 1 + Math.random() * 2.6,
      vy: 22 + Math.random() * 38,
      ph: Math.random() * 6.28,
      sw: 8 + Math.random() * 22,
    });
    const colOf = (x: number) => clamp(Math.floor(x / COL), 0, Math.max(0, cols - 1));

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
      for (const b of balls) if (Math.hypot(x - b.x, y - b.y) <= b.r + 3 && (!best || b.r < best.r)) best = b;
      return best;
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
      if (e.pointerType === "mouse" && !S.roll && !S.drag) {
        setHover(!!ballAt(e.clientX, e.clientY) || (onPile(e.clientX, e.clientY) && !interactive(e.target)));
      }
    };
    const leave = () => { mouse.x = mouse.y = -999; };
    const boost = () => { burst = 2.2; };

    const down = (e: PointerEvent) => {
      move(e);
      if (e.button !== 0 || e.pointerType === "touch") return;
      const b = ballAt(e.clientX, e.clientY);
      if (b) {
        S.suppress = true;
        S.used = true;
        const now = performance.now();
        if (now - b.last < 380) {
          // double click: the ball (and anything stacked on it) melts back into the pile
          balls = balls.filter((x) => x !== b && !isUnder(x, b));
          for (let k = -5; k <= 5; k++) { const c = colOf(b.x) + k; if (c >= 0 && c < cols) pile[c] = Math.min(maxPile, pile[c] + b.r * 0.12); }
          return;
        }
        b.last = now;
        b.on = null;
        b.held = true;
        b.vx = b.vy = 0;
        S.drag = { b, gx: b.x - e.clientX, gy: b.y - e.clientY };
        html.classList.add("snowball-drag");
        window.getSelection()?.removeAllRanges();
        e.preventDefault();
      } else if (onPile(e.clientX, e.clientY) && !interactive(e.target)) {
        S.suppress = true;
        S.used = true;
        if (balls.length >= 8) balls.shift();
        const nb: Ball = { x: clamp(e.clientX, 8, W - 8), y: floor - 10, r: 8, vx: 0, vy: 0, rot: 0, on: null, ox: 0, held: true, last: 0 };
        balls.push(nb);
        S.roll = nb;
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
        if (rb.r < 11) balls = balls.filter((x) => x !== rb); // barely rolled: just a crumb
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

    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", down, { capture: true });
    window.addEventListener("pointerup", up, { passive: true });
    window.addEventListener("pointercancel", up, { passive: true });
    window.addEventListener("click", click, { capture: true });
    document.addEventListener("mouseleave", leave);
    window.addEventListener("resize", resize);
    window.addEventListener("autotube-theme", boost);
    boost();

    const drawBall = (b: Ball) => {
      const lift = b.held ? 1 : 0;
      if (lift) {
        g.fillStyle = "rgba(20,40,70,0.18)";
        g.beginPath();
        g.ellipse(b.x, floor - 1, b.r * 0.9, b.r * 0.16, 0, 0, 6.2832);
        g.fill();
      }
      const gr = g.createRadialGradient(b.x - b.r * 0.36, b.y - b.r * 0.42, b.r * 0.08, b.x, b.y, b.r);
      gr.addColorStop(0, "#ffffff");
      gr.addColorStop(0.55, "#eef4fb");
      gr.addColorStop(1, "#b4c8de");
      g.fillStyle = gr;
      g.beginPath();
      g.arc(b.x, b.y, b.r, 0, 6.2832);
      g.fill();
      // lumps that turn as it rolls
      g.fillStyle = "rgba(160,184,212,0.45)";
      for (let i = 0; i < 4; i++) {
        const a = b.rot + i * 1.57 + i * 0.3;
        const k = 0.35 + 0.18 * i;
        g.beginPath();
        g.arc(b.x + Math.cos(a) * b.r * k, b.y + Math.sin(a) * b.r * k * 0.9, Math.max(1.2, b.r * 0.1), 0, 6.2832);
        g.fill();
      }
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
          g.lineTo(body.x + s * body.r * 1.65, body.y - body.r * 0.62);
          g.moveTo(body.x + s * body.r * 1.38, body.y - body.r * 0.46);
          g.lineTo(body.x + s * body.r * 1.5, body.y - body.r * 0.9);
          g.stroke();
        }
      }
      // buttons
      for (let k = -1; k <= 1; k++) dot(body.x, body.y + k * body.r * 0.34, Math.max(1.5, body.r * 0.075), "#1d2430");
      if (n >= 3) {
        // scarf
        g.fillStyle = "#d91e2b";
        g.beginPath();
        g.ellipse(head.x, head.y + hr * 0.8, hr * 0.74, hr * 0.17, 0, 0, 6.2832);
        g.fill();
        g.fillRect(head.x + hr * 0.25, head.y + hr * 0.82, hr * 0.26, hr * 0.62);
        g.fillStyle = "#b21622";
        g.fillRect(head.x + hr * 0.25, head.y + hr * 1.2, hr * 0.26, hr * 0.08);
      }
      // face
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
        // top hat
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
      const want = target() + (burst > 0 ? 60 : 0);
      while (flakes.length < want) flakes.push(spawn(false));
      if (flakes.length > want && burst <= 0) flakes.length = want;

      g.clearRect(0, 0, W, H);
      g.fillStyle = "rgba(255,255,255,0.9)";
      const mv = Math.min(60, Math.hypot(mouse.vx, mouse.vy));
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.vy * dt;
        f.x += Math.sin(t * 0.8 + f.ph) * f.sw * dt;
        // the mouse blows nearby flakes away, harder when it moves fast
        const dx = f.x - mouse.x, dy = f.y - mouse.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 11000) {
          const d = Math.sqrt(d2) || 1;
          const k = (1 - d / 105) * (40 + mv * 5) * dt;
          f.x += (dx / d) * k + mouse.vx * 0.25 * dt * 10;
          f.y += (dy / d) * k * 0.6 + mouse.vy * 0.15 * dt * 10;
        }
        const c = colOf(f.x);
        if (f.y >= floor - pile[c] || f.y > H + 20) {
          if (f.y >= floor - pile[c] && f.x > 0 && f.x < W && pile[c] < maxPile) {
            const add = f.r * 0.55 * 2.5;
            pile[c] += add;
            if (c > 0) pile[c - 1] += add * 0.45;
            if (c < cols - 1) pile[c + 1] += add * 0.45;
          }
          flakes[i] = spawn(false);
          continue;
        }
        g.beginPath();
        g.arc(f.x, f.y, f.r, 0, 6.2832);
        g.fill();
      }

      // the mouse near the pile pushes snow sideways (not while you are rolling or carrying a ball)
      if (!S.roll && !S.drag && mouse.y > floor - maxPile - 60 && mouse.y < H + 10 && mv > 1.5) {
        const mc = Math.floor(mouse.x / COL);
        for (let k = -8; k <= 8; k++) {
          const c = mc + k;
          if (c < 1 || c >= cols - 1) continue;
          const take = Math.min(pile[c], 0.5 * (1 - Math.abs(k) / 9));
          pile[c] -= take;
          pile[Math.max(0, Math.min(cols - 1, c + (mouse.vx >= 0 ? 4 : -4) + (k < 0 ? -1 : 1)))] += take * 0.7;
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
          b.r = Math.min(46, b.r + took * 0.08);
          b.y = ground - b.r;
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
          b.y = gy;
          b.vy = b.vy > 90 ? -b.vy * 0.22 : 0;
          b.vx *= Math.exp(-(balls.some((o) => o.on === b) ? 9 : 6) * dt);
          if (Math.abs(b.vx) < 3) b.vx = 0;
        }
        if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.3; }
        if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx) * 0.3; }
        b.rot += (b.vx / b.r) * dt;
        for (const o of balls) {
          if (o === b || isUnder(o, b) || o === b.on) continue;
          const dx = b.x - o.x, dy = b.y - o.y;
          const d = Math.hypot(dx, dy) || 0.01;
          const min = b.r + o.r;
          if (d >= min) continue;
          const free = !o.held && !o.on && o !== S.roll;
          if (b.vy > 0 && dy < 0 && Math.abs(dx) < o.r * 0.85 && b.r <= o.r * 1.02 && !balls.some((x) => x.on === o)) {
            // a smaller ball landing on top of a bigger one packs on
            b.on = o;
            b.ox = dx * 0.35;
            b.vx = b.vy = 0;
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
        if (b.on || !order.some((o) => o.on === b)) continue;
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

      // a short hint, once, for people with a mouse
      if (!S.used && W >= 640 && t > 3 && t < 18) {
        const a = Math.min(1, (t - 3) / 1.5, (18 - t) / 1.5);
        const msg = "Drag the snow at the bottom to roll a snowball. Stack a smaller ball on a bigger one for a snowman.";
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
      document.removeEventListener("mouseleave", leave);
      window.removeEventListener("resize", resize);
      window.removeEventListener("autotube-theme", boost);
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-30 h-full w-full" />;
}
