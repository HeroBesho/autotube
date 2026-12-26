"use client";

// A padlock wrapped in steel chains. Drawn as SVG so it stays sharp at any size.
// open=false: chains hang on and the lock is closed. open=true: the chains fall away and the shackle lifts.
// play=true runs the "chains rattle on and the lock clicks shut" animation once.
const LINKS = 7;

function Chain({ from, to, flip, open, play }: { from: [number, number]; to: [number, number]; flip?: boolean; open: boolean; play: boolean }) {
  const [x1, y1] = from;
  const [x2, y2] = to;
  const ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
  return (
    <g className={`chain-run ${open ? "chain-open" : ""}`} style={{ ["--fall" as string]: flip ? "-1" : "1" }}>
      {Array.from({ length: LINKS }, (_, i) => {
        const t = i / (LINKS - 1);
        const x = x1 + (x2 - x1) * t;
        const y = y1 + (y2 - y1) * t;
        const edge = i % 2 === 1; // every second link is turned sideways, like a real chain
        return (
          <g key={i} transform={`translate(${x} ${y}) rotate(${ang})`}>
            <g className={play ? "chain-link-in" : undefined} style={{ ["--i" as string]: i + (flip ? 0.5 : 0) }}>
              <rect x={edge ? -4 : -13} y={-6.5} width={edge ? 8 : 26} height={13} rx={edge ? 3 : 6.5} fill="none" stroke="url(#steel)" strokeWidth={edge ? 4.5 : 3.6} />
              {!edge && <rect x={-11} y={-4.8} width={22} height={9.6} rx={4.8} fill="none" stroke="rgba(255,255,255,.35)" strokeWidth={0.8} />}
            </g>
          </g>
        );
      })}
    </g>
  );
}

export default function ChainLock({ size = 120, open = false, play = false, className = "" }: { size?: number; open?: boolean; play?: boolean; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 200 200" role="img" aria-label={open ? "Unlocked" : "Locked"} className={`chain-lock ${className}`}>
      <defs>
        <linearGradient id="steel" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e7edf3" />
          <stop offset=".45" stopColor="#8c97a4" />
          <stop offset="1" stopColor="#4a5360" />
        </linearGradient>
        <linearGradient id="goldbody" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffd966" />
          <stop offset="1" stopColor="#d99a12" />
        </linearGradient>
        <filter id="lockglow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="5" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <circle cx="100" cy="108" r="62" fill="rgba(255,201,51,.10)" className={open ? undefined : "chain-glow"} />
      <Chain from={[14, 40]} to={[186, 168]} open={open} play={play} />
      <Chain from={[186, 40]} to={[14, 168]} open={open} play={play} flip />
      <g filter="url(#lockglow)">
        <path
          d="M78 98 V76 a22 22 0 0 1 44 0 V98"
          fill="none"
          stroke="url(#steel)"
          strokeWidth="9"
          strokeLinecap="round"
          className={`lock-shackle ${open ? "lock-shackle-open" : ""} ${play ? "lock-shackle-play" : ""}`}
        />
        <rect x="62" y="96" width="76" height="62" rx="11" fill="url(#goldbody)" stroke="#8a5a00" strokeWidth="2" />
        <rect x="68" y="101" width="64" height="8" rx="4" fill="rgba(255,255,255,.28)" />
        <circle cx="100" cy="123" r="7.5" fill="#3a2600" />
        <rect x="97" y="126" width="6" height="16" rx="3" fill="#3a2600" />
      </g>
    </svg>
  );
}
