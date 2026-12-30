"use client";

import { useThemePrefs } from "@/lib/theme";

// A little Christmas scene that sits on top of the tabs: a drift of snow with gifts, a snowman and Santa waving.
// Only shown with the Christmas theme, only on wide screens (the phone has a bottom menu instead), and it ignores the mouse.

function Gift({ body, ribbon, w = 22, h = 18, bow = true }: { body: string; ribbon: string; w?: number; h?: number; bow?: boolean }) {
  return (
    <svg width={w} height={h + 8} viewBox={`0 0 ${w} ${h + 8}`} aria-hidden="true" className="block">
      <rect x="1" y="8" width={w - 2} height={h} rx="2" fill={body} />
      <rect x="1" y="8" width={w - 2} height="4" rx="2" fill="rgba(255,255,255,0.22)" />
      <rect x={w / 2 - 2.2} y="8" width="4.4" height={h} fill={ribbon} />
      <rect x="1" y={8 + h / 2 - 2} width={w - 2} height="4" fill={ribbon} opacity="0.9" />
      {bow && (
        <>
          <path d={`M${w / 2} 8 C ${w / 2 - 9} -1, ${w / 2 - 9} 9, ${w / 2} 8 Z`} fill={ribbon} />
          <path d={`M${w / 2} 8 C ${w / 2 + 9} -1, ${w / 2 + 9} 9, ${w / 2} 8 Z`} fill={ribbon} />
          <circle cx={w / 2} cy="7.5" r="2.2" fill={ribbon} stroke="rgba(0,0,0,0.18)" strokeWidth="0.6" />
        </>
      )}
    </svg>
  );
}

function Snowman() {
  return (
    <svg width="38" height="50" viewBox="0 0 38 50" aria-hidden="true" className="block">
      <defs>
        <radialGradient id="tds" cx="35%" cy="30%" r="80%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.6" stopColor="#eef4fb" />
          <stop offset="1" stopColor="#b4c8de" />
        </radialGradient>
      </defs>
      {/* stick arms */}
      <path d="M9 32 L1 25 M4 27.5 L3 23 M29 32 L37 26 M34 28 L36 23.5" stroke="#6b4423" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      <circle cx="19" cy="37" r="12" fill="url(#tds)" />
      <circle cx="19" cy="21" r="8.6" fill="url(#tds)" />
      <circle cx="19" cy="34" r="1.3" fill="#1d2430" />
      <circle cx="19" cy="39.5" r="1.3" fill="#1d2430" />
      <circle cx="19" cy="45" r="1.3" fill="#1d2430" />
      <circle cx="15.7" cy="19.5" r="1.2" fill="#1d2430" />
      <circle cx="22.3" cy="19.5" r="1.2" fill="#1d2430" />
      <path d="M19 21.5 L27 23 L19 24.2 Z" fill="#ff8a1f" />
      <path d="M14.5 24.5 Q19 28 23.5 24.5" stroke="#1d2430" strokeWidth="1" fill="none" strokeLinecap="round" strokeDasharray="1 1.6" />
      {/* scarf */}
      <ellipse cx="19" cy="29.2" rx="9" ry="2.6" fill="#d91e2b" />
      <rect x="21.5" y="29.5" width="4" height="9" rx="1.4" fill="#d91e2b" />
      <rect x="21.5" y="35" width="4" height="1.2" fill="#a8121e" />
      {/* hat */}
      <ellipse cx="19" cy="14" rx="10" ry="2.2" fill="#1d2430" />
      <rect x="13" y="4.5" width="12" height="10" rx="1" fill="#1d2430" />
      <rect x="13" y="10" width="12" height="2.4" fill="#d91e2b" />
    </svg>
  );
}

function Santa() {
  return (
    <svg width="54" height="52" viewBox="0 0 64 62" aria-hidden="true" className="block overflow-visible">
      {/* sack of gifts */}
      <path d="M44 57 C 36 52, 38 36, 48 31 C 58 36, 60 52, 54 57 Z" fill="#9a6a3a" />
      <path d="M44 57 C 36 52, 38 36, 48 31" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="1.2" />
      <path d="M45.5 33 C 47 30, 50 30, 51.5 33" fill="none" stroke="#6b4423" strokeWidth="2" strokeLinecap="round" />
      <rect x="44.5" y="27" width="5" height="5" fill="#2fa86a" />
      <rect x="49" y="29" width="4" height="4" fill="#ffc933" />
      {/* legs and boots */}
      <rect x="21" y="45" width="8" height="11" rx="2" fill="#c3121f" />
      <rect x="31" y="45" width="8" height="11" rx="2" fill="#c3121f" />
      <path d="M19 56 h11 v4 h-13 z M30 56 h11 v4 h-11 z" fill="#1d2430" />
      {/* body */}
      <path d="M17 49 C 15 36, 20 27, 30 26 C 40 27, 45 36, 43 49 Z" fill="#d91e2b" />
      <rect x="16" y="45" width="28" height="4.5" rx="2.2" fill="#fff" />
      <rect x="16" y="38" width="28" height="4" fill="#1d2430" />
      <rect x="27" y="37.5" width="6" height="5" rx="1" fill="#ffc933" />
      <rect x="28.4" y="39" width="3.2" height="2" fill="#1d2430" />
      <path d="M29.4 26 L30.6 26 L30.6 45 L29.4 45 Z" fill="#fff" opacity="0.9" />
      {/* waving arm */}
      <g className="tds-wave">
        <path d="M40 31 C 47 28, 50 22, 49 15" stroke="#d91e2b" strokeWidth="6" strokeLinecap="round" fill="none" />
        <circle cx="49" cy="13" r="3.4" fill="#fff" />
      </g>
      {/* other arm */}
      <path d="M20 32 C 15 36, 15 42, 19 44" stroke="#d91e2b" strokeWidth="6" strokeLinecap="round" fill="none" />
      <circle cx="19.5" cy="44.5" r="3" fill="#fff" />
      {/* head */}
      <circle cx="30" cy="18" r="8.5" fill="#f6c9a6" />
      <circle cx="25.5" cy="19.8" r="1.7" fill="rgba(240,120,120,0.35)" />
      <circle cx="34.5" cy="19.8" r="1.7" fill="rgba(240,120,120,0.35)" />
      <circle cx="26.7" cy="16" r="1.1" fill="#1d2430" />
      <circle cx="33.3" cy="16" r="1.1" fill="#1d2430" />
      <circle cx="30" cy="19" r="1.7" fill="#ec9b8a" />
      {/* beard and moustache */}
      <path d="M21.5 18 C 20 28, 26 34, 30 34 C 34 34, 40 28, 38.5 18 C 36 22, 33 22.5, 30 21.2 C 27 22.5, 24 22, 21.5 18 Z" fill="#fff" />
      <path d="M26 21 C 28 19.6, 29.6 20.8, 30 21.4 C 30.4 20.8, 32 19.6, 34 21 C 32 23.4, 28 23.4, 26 21 Z" fill="#f4f7fb" stroke="#d3deea" strokeWidth="0.5" />
      <ellipse cx="30" cy="25.5" rx="1.8" ry="1.1" fill="#b2423c" opacity="0.75" />
      {/* hat */}
      <path d="M21 12 C 21 3, 31 -1, 41 5 C 44 8, 44 12, 44 12 Z" fill="#d91e2b" />
      <rect x="20" y="10.2" width="25" height="4.6" rx="2.3" fill="#fff" />
      <circle cx="43.5" cy="5.2" r="3.1" fill="#fff" />
    </svg>
  );
}

export default function ChristmasTabsDecor() {
  const prefs = useThemePrefs();
  if (prefs.theme !== "christmas") return null;
  return (
    <div aria-hidden="true" className="tds pointer-events-none relative hidden h-[56px] select-none md:block">
      <style>{`
        @keyframes tds-wave { 0%,100% { transform: rotate(0deg) } 50% { transform: rotate(-22deg) } }
        @keyframes tds-tw { 0%,100% { opacity: .2; transform: scale(.6) } 50% { opacity: 1; transform: scale(1.1) } }
        @keyframes tds-bob { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-1.5px) } }
        .tds .tds-wave { transform-origin: 40px 31px; animation: tds-wave 1.6s ease-in-out infinite }
        .tds .tds-tw { animation: tds-tw 2.4s ease-in-out infinite }
        .tds .tds-bob { animation: tds-bob 3.2s ease-in-out infinite }
        @media (prefers-reduced-motion: reduce) { .tds .tds-wave, .tds .tds-tw, .tds .tds-bob { animation: none } }
      `}</style>
      {/* the drift: a bumpy bar of snow along the top of the tabs */}
      <svg className="absolute inset-x-0 bottom-0 h-[16px] w-full" viewBox="0 0 1000 16" preserveAspectRatio="none">
        <defs>
          <linearGradient id="tdd" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.7" stopColor="#e6eff9" />
            <stop offset="1" stopColor="#c7d8ea" />
          </linearGradient>
        </defs>
        <path
          d="M0 16 L0 8 C 30 2, 50 2, 90 7 C 130 12, 150 3, 200 4 C 250 5, 270 11, 320 8 C 370 5, 400 1, 450 5 C 500 9, 520 11, 570 7 C 620 3, 660 2, 710 6 C 760 10, 790 12, 840 7 C 890 2, 930 3, 970 6 C 985 7, 995 8, 1000 8 L1000 16 Z"
          fill="url(#tdd)"
        />
        <path d="M0 8 C 30 2, 50 2, 90 7 C 130 12, 150 3, 200 4 C 250 5, 270 11, 320 8 C 370 5, 400 1, 450 5 C 500 9, 520 11, 570 7 C 620 3, 660 2, 710 6 C 760 10, 790 12, 840 7 C 890 2, 930 3, 970 6 L1000 8" fill="none" stroke="#fff" strokeWidth="1.4" />
      </svg>
      {/* things standing in the snow */}
      <div className="absolute bottom-[7px] left-[3%] flex items-end gap-0.5">
        <Gift body="#d91e2b" ribbon="#ffc933" w={24} h={19} />
        <div className="-ml-0.5">
          <Gift body="#2fa86a" ribbon="#fff" w={18} h={13} />
        </div>
      </div>
      <div className="absolute bottom-[9px] left-[11%]">
        <Gift body="#2d7be0" ribbon="#ffc933" w={20} h={15} />
      </div>
      <div className="tds-bob absolute bottom-[6px] left-[24%]">
        <Snowman />
      </div>
      <div className="absolute bottom-[8px] left-[36%]">
        <Gift body="#8e44d6" ribbon="#ffd86a" w={19} h={16} />
      </div>
      <div className="absolute bottom-[5px] right-[17%]">
        <Gift body="#ffc933" ribbon="#d91e2b" w={22} h={14} />
      </div>
      <div className="absolute bottom-[6px] right-[3%]">
        <Santa />
      </div>
      {/* twinkles */}
      {[
        ["9%", "28px", "0s"],
        ["30%", "36px", "0.8s"],
        ["46%", "24px", "1.5s"],
        ["62%", "34px", "0.4s"],
        ["78%", "26px", "1.1s"],
        ["91%", "40px", "1.9s"],
      ].map(([l, b, d]) => (
        <svg key={l} className="tds-tw absolute" style={{ left: l, bottom: b, animationDelay: d }} width="9" height="9" viewBox="0 0 9 9">
          <path d="M4.5 0 L5.4 3.6 L9 4.5 L5.4 5.4 L4.5 9 L3.6 5.4 L0 4.5 L3.6 3.6 Z" fill="#fff6c9" />
        </svg>
      ))}
    </div>
  );
}
