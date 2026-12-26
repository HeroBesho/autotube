"use client";

import { useEffect, useRef } from "react";
import { useThemePrefs } from "@/lib/theme";

// Christmas look: a string of lights, a soft festive glow, small snow caps on panels and buttons (all in CSS), and a snowfall that
// piles up along the bottom and is pushed around by the mouse or a finger. Nothing here can be clicked: it never blocks a button.
export default function ThemeEffects() {
  const prefs = useThemePrefs();
  const xmas = prefs.theme === "christmas";

  useEffect(() => {
    const el = document.documentElement;
    el.dataset.theme = prefs.theme;
    el.dataset.snow = xmas && prefs.snow ? "on" : "off";
    el.dataset.calm = prefs.calm ? "on" : "off";
  }, [prefs.theme, prefs.snow, prefs.calm, xmas]);

  return (
    <>
      {xmas && <div className="xmas-lights" aria-hidden="true" />}
      {xmas && prefs.snow && <Snow calm={prefs.calm} />}
    </>
  );
}

type Flake = { x: number; y: number; r: number; vy: number; ph: number; sw: number };

function Snow({ calm }: { calm: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const calmRef = useRef(calm);
  calmRef.current = calm;

  useEffect(() => {
    const cv = ref.current;
    if (!cv || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const g = cv.getContext("2d");
    if (!g) return;

    const COL = 6; // width of one pile column
    let W = 0, H = 0, dpr = 1, cols = 0, floor = 0, maxPile = 24;
    let pile = new Float32Array(0);
    let flakes: Flake[] = [];
    const mouse = { x: -999, y: -999, vx: 0, vy: 0, t: 0 };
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
      maxPile = W < 640 ? 14 : 26;
      // On a phone the bottom menu covers the screen edge, so the snow lies on top of it.
      const nav = document.getElementById("mobile-nav");
      floor = H - (nav && nav.offsetParent !== null ? nav.getBoundingClientRect().height : 0);
    };
    resize();
    flakes = Array.from({ length: target() }, () => spawn(true));

    const move = (e: PointerEvent) => {
      const now = performance.now();
      const dt = Math.max(8, now - mouse.t);
      mouse.vx = ((e.clientX - mouse.x) / dt) * 16;
      mouse.vy = ((e.clientY - mouse.y) / dt) * 16;
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.t = now;
    };
    const leave = () => { mouse.x = mouse.y = -999; };
    const boost = () => { burst = 2.2; };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", move, { passive: true });
    window.addEventListener("pointerup", leave, { passive: true });
    document.addEventListener("mouseleave", leave);
    window.addEventListener("resize", resize);
    window.addEventListener("autotube-theme", boost);
    boost();

    let raf = 0;
    let last = performance.now();
    let t = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      burst = Math.max(0, burst - dt);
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
        const c = Math.max(0, Math.min(cols - 1, Math.floor(f.x / COL)));
        if (f.y >= floor - pile[c] || f.y > H + 20) {
          if (f.y >= floor - pile[c] && f.x > 0 && f.x < W && pile[c] < maxPile) {
            const add = f.r * 0.55;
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

      // the mouse near the pile pushes snow sideways
      if (mouse.y > floor - maxPile - 60 && mouse.y < H + 10 && mv > 1.5) {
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

      // draw the pile as one soft white shape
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
        g.fillStyle = "rgba(255,255,255,0.9)";
      }
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", move);
      window.removeEventListener("pointerup", leave);
      document.removeEventListener("mouseleave", leave);
      window.removeEventListener("resize", resize);
      window.removeEventListener("autotube-theme", boost);
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-30 h-full w-full" />;
}
