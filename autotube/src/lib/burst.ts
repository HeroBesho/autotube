// A short burst of confetti squares from the middle of a button. Browser only.
export function burst(from: HTMLElement) {
  if (typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (!from.animate) return;
  try {
    if (JSON.parse(localStorage.getItem("autotube-settings") ?? "{}").confetti === false) return;
  } catch {
    /* ignore */
  }

  const r = from.getBoundingClientRect();
  const colors = ["#ffc933", "#fff4e8", "#ff5a36", "#ff4545"];

  for (let i = 0; i < 18; i++) {
    const d = document.createElement("span");
    d.className = "spark";
    d.style.left = `${r.left + r.width / 2}px`;
    d.style.top = `${r.top + r.height / 2}px`;
    d.style.background = colors[i % colors.length];
    document.body.appendChild(d);

    const a = Math.random() * Math.PI * 2;
    const dist = 50 + Math.random() * 80;
    const anim = d.animate(
      [
        { transform: "translate(-50%,-50%) scale(1)", opacity: 1 },
        {
          transform: `translate(calc(-50% + ${Math.cos(a) * dist}px), calc(-50% + ${Math.sin(a) * dist}px)) scale(.2)`,
          opacity: 0,
        },
      ],
      { duration: 650 + Math.random() * 300, easing: "cubic-bezier(.2,.8,.2,1)" }
    );
    anim.onfinish = () => d.remove();
  }
}
