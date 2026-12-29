// A plain gold padlock (no chains). Drawn as SVG so it stays sharp at any size.
// open=true lifts the shackle; used by the locked-feature screen and the locked cards.
export default function Padlock({ size = 96, open = false, className = "" }: { size?: number; open?: boolean; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 200 200" role="img" aria-label={open ? "Unlocked" : "Locked"} className={`padlock ${className}`}>
      <defs>
        <linearGradient id="padSteel" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e7edf3" />
          <stop offset=".45" stopColor="#8c97a4" />
          <stop offset="1" stopColor="#4a5360" />
        </linearGradient>
        <linearGradient id="padGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffd966" />
          <stop offset="1" stopColor="#d99a12" />
        </linearGradient>
      </defs>
      <circle cx="100" cy="108" r="62" fill="rgba(255,201,51,.10)" />
      <path
        d="M78 98 V76 a22 22 0 0 1 44 0 V98"
        fill="none"
        stroke="url(#padSteel)"
        strokeWidth="9"
        strokeLinecap="round"
        style={open ? { transform: "translateY(-14px) rotate(-14deg)", transformOrigin: "78px 98px" } : undefined}
      />
      <rect x="62" y="96" width="76" height="62" rx="11" fill="url(#padGold)" stroke="#8a5a00" strokeWidth="2" />
      <rect x="68" y="101" width="64" height="8" rx="4" fill="rgba(255,255,255,.28)" />
      <circle cx="100" cy="123" r="7.5" fill="#3a2600" />
      <rect x="97" y="126" width="6" height="16" rx="3" fill="#3a2600" />
    </svg>
  );
}
