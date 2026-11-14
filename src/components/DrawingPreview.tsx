"use client";

import { useEffect, useRef } from "react";
import { SKY_STOPS, drawShapes, fillSky, group } from "../../worker/vector";

// Draws a saved or new drawing with the same engine the videos use, so what you see here is what ends up in the video.
export default function DrawingPreview({ shapes, size = 360, animate = true, label }: { shapes: Record<string, unknown>[]; size?: number; animate?: boolean; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const W = size, H = Math.round(size * 0.75), ar = H / W;
    cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    // drawings made of curves are painted once (a hundred curves per frame would stutter); they float with a CSS animation instead
    const still = shapes.some((q) => q.type === "path");
    let raf = 0;
    const t0 = performance.now();
    const frame = (now: number) => {
      const t = animate && !still ? (now - t0) / 1000 : 0.6;
      const buf = new Uint8ClampedArray(W * H * 4);
      fillSky(buf, W, H, SKY_STOPS.day);
      drawShapes(buf, W, H, group({ type: "group", x: 50, y: 52, size: 72, move: animate && !still ? "bob" : "none", shapes }, ar, t), t);
      ctx.putImageData(new ImageData(buf, W, H), 0, 0);
      if (animate && !still) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [shapes, size, animate]);

  return (
    <>
      <style>{"@keyframes drawfloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}"}</style>
      <canvas ref={ref} role="img" aria-label={label ?? "Drawing preview"} className="w-full rounded-xl border border-ink-line" style={{ maxWidth: size, aspectRatio: "4 / 3", animation: animate ? "drawfloat 2.8s ease-in-out infinite" : undefined }} />
    </>
  );
}
