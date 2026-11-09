"use client";

import { useEffect, useRef } from "react";

// A soft ring that follows the mouse and grows over buttons and links. Mouse only.
export default function CursorRing() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!fine || reduce) return;

    let tx = -100, ty = -100, cx = -100, cy = -100, raf = 0;

    let big = false;
    const loop = () => {
      cx += (tx - cx) * 0.25;
      cy += (ty - cy) * 0.25;
      el.style.transform = `translate3d(${cx}px,${cy}px,0)`;
      // stop the loop once the ring has caught up, so an idle page does no work
      raf = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.5 ? requestAnimationFrame(loop) : 0;
    };
    const move = (e: MouseEvent) => {
      tx = e.clientX;
      ty = e.clientY;
      el.classList.add("on");
      const hot = Boolean((e.target as Element | null)?.closest?.("a,button,input,select,textarea,label,summary"));
      if (hot !== big) {
        big = hot;
        el.classList.toggle("big", hot);
      }
      if (!raf) raf = requestAnimationFrame(loop);
    };
    const leave = () => el.classList.remove("on");

    window.addEventListener("mousemove", move, { passive: true });
    document.addEventListener("mouseleave", leave);
    return () => {
      window.removeEventListener("mousemove", move);
      document.removeEventListener("mouseleave", leave);
      cancelAnimationFrame(raf);
    };
  }, []);

  return <div ref={ref} className="cursor-ring" aria-hidden="true" />;
}
