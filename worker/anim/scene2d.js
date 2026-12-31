// Draws one location of the library (locs.js) as layered SVG, with parallax layers, a sky for the time of day, lights and animation.
//   A.makeLocation(parent, id, tod) -> { g, layers: [{ el, f }], fg: [{ el, f }], tick(t) }
// Layers further away (small f) move less when the camera moves, so the scene has real depth. Everything is plain shapes, nothing is downloaded.
(function () {
  const A = window.AN, { rnd } = A;
  const NS = "http://www.w3.org/2000/svg";
  const LOCS = window.LOCS, LEGACY = window.LEGACY_LOC;
  const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs || {}) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
  const K = 'stroke="#1b1630" stroke-width="4" stroke-linejoin="round"';
  const rc = (x, y, w, h, f, x2) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" ${x2 || ""}/>`;
  const ci = (x, y, r, f, x2) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${x2 || ""}/>`;
  const pa = (d, f, x2) => `<path d="${d}" fill="${f}" ${x2 || ""}/>`;
  const el2 = (x, y, rx, ry, f, x2) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}" ${x2 || ""}/>`;
  const tx = (x, y, s, t, f, x2) => `<text x="${x}" y="${y}" font-size="${s}" font-weight="800" font-family="sans-serif" text-anchor="middle" fill="${f}" ${x2 || ""}>${t}</text>`;
  const SKY_TOD = { sunset: ["#33246e", "#ff7a59", "#ffd27a"], night: ["#070b25", "#141a4a", "#2b2a64"], storm: ["#2a3040", "#4a5568", "#7b8494"] };
  const POP = ["#ff9aa2", "#ffd166", "#7ad3c1", "#9ab6ff", "#ffb877", "#c9a7ff", "#8fe388"];
  const isDark = (tod) => tod === "night" || tod === "storm";

  A.locOf = (id, setting) => LOCS[id] ? id : LEGACY[setting] || "meadow";
  A.skyOf = (L, tod) => (tod !== "day" && SKY_TOD[tod] && !L.dark ? SKY_TOD[tod] : L.sky || SKY_TOD.night);
  // colour grade over the whole picture, the light direction for shadows, and how bright the lamps are
  A.lightFor = (L, tod) => {
    const dark = L.dark ? 1 : 0;
    // rim: the coloured edge light on the people. c1/k1 on the side the light comes from (the left of the picture), c2/k2 on the other side
    const light = L.light || "sun";
    let rim;
    if (light === "neon") rim = { c1: "#18f2ff", k1: 0.9, c2: "#ff3bd8", k2: 0.8 };
    else if (light === "screen") rim = { c1: "#8fd0ff", k1: 0.7, c2: "#6aa0ff", k2: 0.3 };
    else if (light === "fire") rim = { c1: "#ff9a4a", k1: 0.85, c2: "#ff6a2a", k2: 0.25 };
    else if (light === "magic") rim = { c1: "#d49bff", k1: 0.8, c2: "#58e6ff", k2: 0.5 };
    else if (light === "lamp") rim = { c1: "#ffd9a0", k1: 0.7, c2: "#ffb870", k2: 0.2 };
    else if (light === "window") rim = { c1: "#e6f2ff", k1: 0.6, c2: "#9fb4ff", k2: 0.15 };
    else rim = { c1: "#fff4c8", k1: 0.45, c2: "#9fc4ff", k2: 0.2 };
    if (L.o) {
      if (tod === "sunset") rim = { c1: "#ffb057", k1: 0.95, c2: "#8aa8ff", k2: 0.35 };
      else if (tod === "night") rim = light === "neon" ? rim : { c1: "#a9bcff", k1: 0.5, c2: "#ffd9a0", k2: 0.3 };
      else if (tod === "storm") rim = { c1: "#d6e0ff", k1: 0.4, c2: "#b5c2e0", k2: 0.15 };
    }
    const base = tod === "sunset" ? { mult: dark ? "#ffffff" : "#ffcf9f", warm: dark ? 0 : 0.3, dx: 0.9, len: 1.7, lamps: 0.6 }
      : tod === "night" ? { mult: dark ? "#ffffff" : "#8f9bdc", warm: 0, dx: 0.05, len: 0.9, lamps: 1 }
      : tod === "storm" ? { mult: dark ? "#ffffff" : "#b5bfce", warm: 0, dx: 0, len: 0.8, lamps: 0.8 }
      : { mult: "#ffffff", warm: 0.06, dx: 0.38, len: 1.1, lamps: dark ? 1 : 0.12 };
    return { ...base, rim };
  };

  // ------------------------------------------------------------------ small drawings (origin: bottom centre unless said)
  const D = {
    tree: (x, b, s = 1, c = "#3fbf58") => `<g transform="translate(${x} ${b}) scale(${s})">${rc(-12, -120, 24, 120, "#8a5a2b", K)}${ci(0, -170, 70, c, K)}${ci(-46, -130, 44, c, K)}${ci(46, -130, 44, c, K)}${ci(-18, -200, 14, "#ffffff", 'opacity=".22"')}</g>`,
    pine: (x, b, s = 1, c = "#2a8a52") => `<g transform="translate(${x} ${b}) scale(${s})">${rc(-9, -40, 18, 40, "#7a4b27", K)}${pa("M0 -300 L-66 -120 L66 -120Z", c, K)}${pa("M0 -240 L-86 -60 L86 -60Z", c, K)}${pa("M0 -170 L-104 -22 L104 -22Z", c, K)}</g>`,
    palm: (x, b, s = 1) => `<g transform="translate(${x} ${b}) scale(${s})"><path d="M-8 0 Q10 -120 -4 -250" stroke="#8a5a2b" stroke-width="22" fill="none" stroke-linecap="round"/><path d="M-8 0 Q10 -120 -4 -250" stroke="#1b1630" stroke-width="30" fill="none" stroke-linecap="round" opacity=".0"/>${[-60, -30, 0, 30, 60].map((a) => `<path d="M-4 -250 Q${a * 2} ${-300 - Math.abs(a)} ${a * 3.4} ${-230 + Math.abs(a)}" stroke="#2f9e44" stroke-width="22" fill="none" stroke-linecap="round"/>`).join("")}${ci(-10, -244, 9, "#7a4b27")}${ci(6, -240, 9, "#7a4b27")}</g>`,
    cactus: (x, b, s = 1) => `<g transform="translate(${x} ${b}) scale(${s})">${rc(-22, -170, 44, 170, "#3fae5a", K)}${rc(-62, -120, 18, 60, "#3fae5a", K)}${rc(-62, -70, 40, 18, "#3fae5a", K)}${rc(44, -150, 18, 60, "#3fae5a", K)}${rc(22, -100, 40, 18, "#3fae5a", K)}${rc(-6, -160, 4, 150, "#2c8a45")}</g>`,
    rock: (x, b, s = 1, c = "#9ba3ae") => `<g transform="translate(${x} ${b}) scale(${s})">${pa("M-60 0 Q-64 -50 -26 -62 Q10 -80 44 -52 Q70 -30 62 0Z", c, K)}${pa("M-20 -58 Q10 -70 30 -50 Q0 -50 -20 -58Z", "#ffffff", 'opacity=".25"')}</g>`,
    lamp: (x, b, t, lit, s = 1) => `<g transform="translate(${x} ${b}) scale(${s})">${rc(-5, -190, 10, 190, "#3a3a48", K)}${rc(-5, -190, 44, 9, "#3a3a48", K)}${rc(26, -186, 30, 14, "#3a3a48", K)}${ci(40, -170, 16, lit > 0.3 ? "#fff3c4" : "#d9d9e0", K)}${lit > 0.05 ? `<circle cx="40" cy="-150" r="${50 + lit * 70}" fill="url(#glw)" opacity="${lit}" style="mix-blend-mode:screen"/>` : ""}</g>`,
    bench: (x, b) => `<g transform="translate(${x} ${b})">${rc(-70, -62, 140, 14, "#b98a4d", K)}${rc(-70, -36, 140, 12, "#b98a4d", K)}${rc(-60, -24, 10, 24, "#3a3a48")}${rc(50, -24, 10, 24, "#3a3a48")}${rc(-70, -90, 140, 10, "#b98a4d", K)}</g>`,
    car: (x, b, c = "#e8531f", s = 1) => `<g transform="translate(${x} ${b}) scale(${s})">${pa("M-120 0 L-120 -44 Q-116 -62 -90 -64 L-60 -100 Q-52 -110 -30 -110 L40 -110 Q62 -110 72 -96 L96 -64 Q120 -60 120 -40 L120 0Z", c, K)}${pa("M-50 -96 L-70 -64 L-6 -64 L-6 -96Z M4 -96 L4 -64 L80 -64 L58 -96Z", "#bfe8ff", K)}${ci(-70, 0, 26, "#2b2b36", K)}${ci(-70, 0, 11, "#aeb6c4")}${ci(76, 0, 26, "#2b2b36", K)}${ci(76, 0, 11, "#aeb6c4")}${rc(98, -52, 20, 12, "#fff3c4", K)}</g>`,
    bin: (x, b) => `<g transform="translate(${x} ${b})">${pa("M-28 -70 L28 -70 L22 0 L-22 0Z", "#4a8a5c", K)}${rc(-32, -84, 64, 14, "#3a7049", K)}${rc(-8, -60, 4, 50, "#2d5a3a")}${rc(6, -60, 4, 50, "#2d5a3a")}</g>`,
    crate: (x, b, s = 1, c = "#c98f55") => `<g transform="translate(${x} ${b}) scale(${s})">${rc(-44, -88, 88, 88, c, K)}${pa("M-44 -88 L44 0 M44 -88 L-44 0", "none", 'stroke="#7a4b27" stroke-width="6"')}${rc(-44, -88, 88, 10, "#a96f38")}</g>`,
    cone: (x, b) => `<g transform="translate(${x} ${b})">${pa("M-20 0 L20 0 L8 -60 L-8 -60Z", "#ff7a1a", K)}${rc(-12, -36, 24, 10, "#fff")}${rc(-26, -6, 52, 8, "#ff7a1a", K)}</g>`,
    flower: (x, b, c) => `<g transform="translate(${x} ${b})">${rc(-2, -34, 4, 34, "#2f8a35")}${[0, 72, 144, 216, 288].map((a) => ci(Math.cos(a * Math.PI / 180) * 9, -38 + Math.sin(a * Math.PI / 180) * 9, 8, c)).join("")}${ci(0, -38, 6, "#ffd23f")}</g>`,
    fence: (x, b) => `<g transform="translate(${x} ${b})">${[0, 1, 2, 3, 4].map((i) => pa(`M${i * 34 - 6} 0 L${i * 34 - 6} -64 L${i * 34 + 4} -78 L${i * 34 + 14} -64 L${i * 34 + 14} 0Z`, "#f4efe4", K)).join("")}${rc(-10, -50, 170, 9, "#e6dfce", K)}</g>`,
    umbrella: (x, b) => `<g transform="translate(${x} ${b})">${rc(-3, -170, 6, 170, "#8a5a2b")}${pa("M-90 -150 Q0 -230 90 -150Z", "#ff5d73", K)}${pa("M-30 -165 Q0 -200 30 -165 L40 -152 L-40 -152Z", "#fff", 'opacity=".9"')}</g>`,
    table: (x, b) => `<g transform="translate(${x} ${b})">${rc(-60, -78, 120, 12, "#c98f55", K)}${rc(-8, -66, 16, 66, "#8a5a2b")}${rc(-30, -8, 60, 8, "#8a5a2b")}${pa("M-18 -78 L-14 -96 L14 -96 L18 -78Z", "#fff", K)}</g>`,
    stool: (x, b) => `<g transform="translate(${x} ${b})">${rc(-24, -60, 48, 10, "#d9574a", K)}${rc(-4, -50, 8, 50, "#555")}${rc(-22, -4, 44, 6, "#555")}</g>`,
    window: (x, y, w, h, sky, lit) => `<g>${rc(x, y, w, h, sky, 'stroke="#8a5a2b" stroke-width="10"')}${rc(x + w / 2 - 4, y, 8, h, "#8a5a2b")}${rc(x, y + h / 2 - 4, w, 8, "#8a5a2b")}${lit ? `<path d="M${x} ${y + h} L${x + w} ${y + h} L${x + w + 160} 920 L${x - 40} 920Z" fill="#fff2b8" opacity=".16" style="mix-blend-mode:screen"/>` : ""}</g>`,
    star5: (x, y, r, f) => pa(`M${x} ${y - r} L${x + r * 0.3} ${y - r * 0.3} L${x + r} ${y - r * 0.2} L${x + r * 0.45} ${y + r * 0.25} L${x + r * 0.6} ${y + r} L${x} ${y + r * 0.55} L${x - r * 0.6} ${y + r} L${x - r * 0.45} ${y + r * 0.25} L${x - r} ${y - r * 0.2} L${x - r * 0.3} ${y - r * 0.3}Z`, f),
  };
  const win = (x, y, w, h, i, tod, dark) => { const lit = isDark(tod) && rnd(i * 13 + x * 0.1) > 0.4; return rc(x, y, w, h, lit ? "#ffd86b" : dark ? "#3a4a6a" : "#e8f6ff", 'rx="3"'); };

  // ------------------------------------------------------------------ far layers (bottom at y = 880)
  const FAR = {
    city: (tod) => { let s = ""; for (let i = 0; i < 18; i++) { const w = 90 + rnd(i) * 70, hh = 240 + rnd(i + 3) * 300, x = -340 + i * 120 + rnd(i + 7) * 30; s += rc(x, 880 - hh, w, hh, isDark(tod) ? "#1b2150" : tod === "sunset" ? "#8e7aa8" : "#b8c9e6"); for (let r = 0; r < hh / 46; r++) for (let c = 0; c < w / 28; c++) if (rnd(i * 50 + r * 7 + c) > (isDark(tod) ? 0.35 : 0.8)) s += rc(x + 10 + c * 26, 880 - hh + 14 + r * 44, 14, 20, isDark(tod) ? "#ffd86b" : "#e6f1ff"); } return s; },
    skyline: (tod) => { let s = ""; for (let i = 0; i < 12; i++) { const w = 70 + rnd(i + 2) * 60, hh = 360 + rnd(i + 4) * 420, x = -300 + i * 130 + rnd(i) * 40; s += rc(x, 880 - hh, w, hh, isDark(tod) ? "#222a62" : "#9fb4d8") + rc(x + w * 0.1, 880 - hh, w * 0.12, hh, "#ffffff", 'opacity=".25"'); if (i % 3 === 0) s += rc(x + w / 2 - 3, 880 - hh - 60, 6, 60, "#6f7f9f"); } return s; },
    hills: () => pa("M-600 800 Q-200 620 150 760 T800 740 T1300 780 L1300 900 L-600 900Z", "#7cd37c") + pa("M-600 840 Q-100 700 300 830 T1200 810 L1300 900 L-600 900Z", "#62c264"),
    mountains: () => { let s = ""; [[-200, 520, 360, "#7d8fb5"], [140, 440, 420, "#6c80ab"], [520, 540, 380, "#8aa0c4"], [880, 470, 400, "#6c80ab"]].forEach(([x, hh, w, c]) => { s += pa(`M${x} 880 L${x + w / 2} ${880 - hh} L${x + w} 880Z`, c) + pa(`M${x + w / 2 - 70} ${880 - hh + 110} L${x + w / 2} ${880 - hh} L${x + w / 2 + 70} ${880 - hh + 110} L${x + w / 2 + 30} ${880 - hh + 90} L${x + w / 2} ${880 - hh + 120} L${x + w / 2 - 30} ${880 - hh + 90}Z`, "#fff"); }); return s; },
    dunes: () => pa("M-600 880 Q-200 700 160 820 Q420 720 760 830 Q1000 760 1300 860 L1300 900 L-600 900Z", "#f2cf8a") + pa("M-600 900 Q-100 780 300 870 Q700 790 1300 880 L1300 900Z", "#e8b95f"),
    pyramids: () => pa("M20 880 L220 600 L420 880Z", "#e9c06a", K) + pa("M220 600 L420 880 L300 880Z", "#c99a45") + pa("M380 880 L520 700 L660 880Z", "#e0b35c", K) + pa("M520 700 L660 880 L580 880Z", "#c99a45") + FAR.dunes(),
    forest: () => { let s = pa("M-600 880 L-600 760 L1300 760 L1300 880Z", "#2d6a4f"); for (let i = 0; i < 26; i++) s += pa(`M${-300 + i * 70} 880 L${-270 + i * 70} ${620 + rnd(i) * 90} L${-240 + i * 70} 880Z`, i % 2 ? "#2d6a4f" : "#357a58"); return s; },
    sea: (tod) => rc(-600, 740, 1900, 140, tod === "night" ? "#10306a" : tod === "sunset" ? "#d0668a" : "#3b9cff") + [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<path d="M${-200 + i * 160} ${770 + (i % 3) * 30} q20 -14 40 0 t40 0" stroke="#fff" stroke-width="5" fill="none" opacity=".6" stroke-linecap="round"/>`).join(""),
    space: () => { let s = ""; for (let i = 0; i < 90; i++) s += ci(-300 + rnd(i) * 1300, 200 + rnd(i + 5) * 680, 1 + rnd(i + 2) * 2.5, "#fff", `opacity="${0.4 + rnd(i + 8) * 0.6}"`); return s + ci(520, 300, 90, "#3b82f6") + pa("M470 260 q40 -20 70 10 q-10 40 -50 40 q-30 -20 -20 -50Z M540 330 q30 -10 40 20 q-30 20 -40 -20Z", "#4ade80") + ci(520, 300, 90, "#fff", 'opacity=".12"'); },
    neon_city: () => { let s = ""; for (let i = 0; i < 14; i++) { const w = 90 + rnd(i) * 70, hh = 380 + rnd(i + 3) * 380, x = -340 + i * 120; s += rc(x, 880 - hh, w, hh, "#140a2e") + rc(x, 880 - hh, w, 6, ["#ff3df2", "#33f5ff", "#ffe14f"][i % 3]) + rc(x + 8, 880 - hh + 20, 6, hh - 40, ["#ff3df2", "#33f5ff"][i % 2], 'opacity=".7"'); for (let r = 0; r < hh / 60; r++) if (rnd(i * 9 + r) > 0.4) s += rc(x + 24 + rnd(r) * 30, 880 - hh + 30 + r * 54, 18, 24, ["#ff7bf5", "#7cf9ff", "#ffe97a"][(r + i) % 3], 'opacity=".85"'); } return s; },
    castle: () => { let s = rc(80, 640, 460, 240, "#b9b2c9", K); [[80, 520], [260, 460], [480, 520]].forEach(([x, y]) => { s += rc(x, y, 70, 880 - y, "#c8c1d8", K) + pa(`M${x - 12} ${y} L${x + 35} ${y - 90} L${x + 82} ${y}Z`, "#c8553d", K) + rc(x + 26, y + 60, 18, 36, "#3a3a58", 'rx="8"'); }); for (let i = 0; i < 8; i++) s += rc(100 + i * 54, 616, 28, 26, "#b9b2c9", K); return s + pa("M-600 880 Q-100 780 300 860 T1300 840 L1300 900 L-600 900Z", "#6fbf73"); },
    alien_far: () => ci(130, 380, 120, "#ffc2f0", 'opacity=".85"') + ci(540, 300, 60, "#a8f0ff", 'opacity=".9"') + pa("M-600 880 Q-200 720 100 840 T700 800 T1300 840 L1300 900 L-600 900Z", "#7a2fa0") + pa("M300 880 L340 640 L380 880Z M620 880 L660 700 L700 880Z", "#9b4ac8"),
    clouds: () => [[0, 760], [300, 700], [600, 800], [900, 740]].map(([x, y]) => `<g opacity=".92">${ci(x, y, 90, "#fff")}${ci(x + 80, y - 20, 70, "#fff")}${ci(x - 80, y + 10, 62, "#fff")}</g>`).join(""),
    stripes: () => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => pa(`M${-300 + i * 220} 880 L${-100 + i * 220} 880 L${60 + i * 220} 300 L${-140 + i * 220} 300Z`, POP[i % POP.length], 'opacity=".55"')).join(""),
    none: () => "",
  };

  // ------------------------------------------------------------------ middle layers (bottom at y = 900)
  const shopRow = (tod, n, shopBase) => { let s = ""; const COLS = isDark(tod) ? ["#2a3170", "#352a6b", "#2b3a6e", "#3a2a5a"] : POP; for (let i = 0; i < n; i++) { const w = 150 + rnd(i + 20) * 60, hh = 300 + rnd(i + 21) * 200, x = -380 + i * 190; s += rc(x, 900 - hh, w, hh, COLS[i % COLS.length], 'rx="6"') + rc(x - 6, 900 - hh - 14, w + 12, 18, isDark(tod) ? "#1a1a40" : "#ffffff77", 'rx="6"'); for (let r = 0; r < (hh - 140) / 70; r++) for (let c = 0; c < 3; c++) s += win(x + 18 + c * (w - 36) / 3, 900 - hh + 30 + r * 70, (w - 36) / 3 - 10, 40, i * 9 + r * 3 + c, tod); s += rc(x + 14, 900 - 118, w - 28, 80, "#bfe8ff", 'rx="6" opacity=".9"') + pa(`M${x} ${900 - 120} L${x + w} ${900 - 120} L${x + w - 12} ${900 - 150} L${x + 12} ${900 - 150}Z`, ["#e63946", "#2a9d8f", "#f4a261"][i % 3], K) + rc(x + w / 2 - 20, 900 - 56, 40, 56, "#5a3a22", 'rx="4"'); } return s; };
  const MID = {
    shops: (tod) => shopRow(tod, 10),
    alley: (tod) => { let s = rc(-420, 160, 500, 740, "#8a4b3d", K) + rc(620, 160, 520, 740, "#7d4034", K); for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) s += rc(-420 + (j % 2) * 20 + i * 48, 190 + j * 100, 40, 14, "#a05a4a", 'opacity=".5"') + rc(660 + (j % 2) * 20 + i * 48, 190 + j * 100, 40, 14, "#9a5646", 'opacity=".5"'); s += rc(-40, 320, 60, 90, "#2a3040", K) + win(-26, 336, 32, 58, 3, tod, 1) + rc(-60, 380, 100, 10, "#555") + rc(690, 520, 18, 380, "#4a4a5a") + rc(740, 260, 70, 100, isDark(tod) ? "#ffd86b" : "#3a4a6a", K); for (let i = 0; i < 6; i++) s += rc(-20, 430 + i * 60, 90, 6, "#444"); return s + pa("M300 900 L300 230 L420 230 L420 900Z", "#111729", 'opacity=".0"'); },
    rooftop: (tod) => { let s = ""; [[-200, 130, 90], [100, 90, 60], [500, 150, 110], [820, 100, 70]].forEach(([x, hh, w]) => { s += rc(x, 900 - hh, w, hh, "#9aa5b8", K); }); s += rc(-40, 700, 24, 200, "#6a7385") + rc(-140, 690, 80, 20, "#6a7385") + rc(580, 560, 8, 340, "#6a7385") + pa("M540 640 L620 640 M550 600 L610 600 M560 560 L600 560", "none", 'stroke="#6a7385" stroke-width="6"'); s += rc(-800, 872, 2200, 28, "#7f8aa0", K); for (let i = 0; i < 40; i++) s += rc(-760 + i * 52, 856, 8, 18, "#6a7385"); return s; },
    towers: (tod) => { let s = ""; for (let i = 0; i < 6; i++) { const w = 150 + rnd(i) * 60, hh = 520 + rnd(i + 2) * 320, x = -360 + i * 270; s += rc(x, 900 - hh, w, hh, isDark(tod) ? "#262f6e" : ["#6fa0e0", "#8fb4e8", "#5f8fd4"][i % 3], K); for (let r = 0; r < hh / 58; r++) for (let c = 0; c < w / 40; c++) s += win(x + 10 + c * 36, 900 - hh + 16 + r * 54, 26, 34, i * 40 + r * 5 + c, tod, 0); s += rc(x + w / 2 - 28, 900 - 62, 56, 62, "#2a3040", 'rx="6"'); } return s; },
    trees: (tod) => { let s = ""; for (let i = 0; i < 10; i++) s += D.tree(-260 + i * 160 + rnd(i) * 40, 905, 0.9 + rnd(i + 3) * 0.7, ["#3fbf58", "#37b04e", "#4cd066", "#2e9f45"][i % 4]); return s; },
    pines: (tod) => { let s = ""; for (let i = 0; i < 12; i++) s += D.pine(-280 + i * 130 + rnd(i) * 40, 905, 0.8 + rnd(i + 3) * 0.7, ["#2a8a52", "#237a46", "#2f9a5a"][i % 3]); return s; },
    garden: (tod) => { let s = ""; for (let i = 0; i < 9; i++) s += D.tree(-200 + i * 170, 905, 0.7 + rnd(i) * 0.4) + D.flower(-160 + i * 150, 960 + (i % 2) * 22, POP[i % POP.length]); return s + D.fence(-120, 905) + D.fence(260, 905) + D.fence(640, 905); },
    palms: () => [0, 1, 2, 3, 4, 5].map((i) => D.palm(-220 + i * 230 + rnd(i) * 40, 905, 0.9 + rnd(i + 2) * 0.5)).join(""),
    cacti: () => [0, 1, 2, 3, 4, 5, 6].map((i) => i % 3 === 2 ? D.rock(-200 + i * 190, 905, 1.2) : D.cactus(-200 + i * 190 + rnd(i) * 50, 905, 0.8 + rnd(i) * 0.7)).join(""),
    craters: () => [[-100, 70], [260, 50], [620, 90], [900, 60]].map(([x, r]) => el2(x, 900, r * 1.8, r * 0.3, "#3a3f5c", 'opacity=".7"')).join("") + D.rock(60, 905, 1.4, "#7a7f9c") + D.rock(540, 905, 1.8, "#6a6f8c"),
    bridge: () => { let s = rc(-800, 860, 2200, 20, "#7f8aa0", K); for (let i = 0; i < 6; i++) s += rc(-240 + i * 250, 520, 20, 360, "#c0392b", K); s += `<path d="M-240 540 Q-115 640 10 540 T260 540 T510 540 T760 540 T1010 540" stroke="#c0392b" stroke-width="10" fill="none"/>`; for (let i = 0; i < 40; i++) s += rc(-800 + i * 56, 826, 6, 36, "#7f8aa0"); return s + rc(-800, 880, 2200, 40, "#3b9cff", 'opacity=".5"'); },
    station: () => { let s = rc(-420, 380, 1700, 24, "#c0392b", K); for (let i = 0; i < 7; i++) s += rc(-320 + i * 250, 400, 22, 500, "#6a7385", K); s += ci(300, 330, 40, "#fff", K) + `<path d="M300 330 L300 306 M300 330 L318 336" stroke="#1b1630" stroke-width="5"/>`; s += rc(-420, 740, 1700, 130, "#3b82f6", K) + rc(-420, 790, 1700, 14, "#fff"); for (let i = 0; i < 9; i++) s += rc(-380 + i * 190, 760, 110, 60, "#bfe8ff", K); return s; },
    busstop: () => rc(120, 600, 330, 18, "#3a4a6a", K) + rc(130, 618, 14, 282, "#3a4a6a") + rc(430, 618, 14, 282, "#3a4a6a") + rc(144, 628, 286, 150, "#bfe8ff", 'opacity=".55"') + rc(470, 560, 14, 340, "#3a4a6a") + rc(440, 500, 76, 70, "#2a9d8f", K) + tx(478, 548, 40, "BUS", "#fff"),
    airport: () => { let s = pa("M-200 800 L1000 800 L1000 880 L-200 880Z", "#8a93a6"); s += `<g transform="translate(120 860)">${pa("M-200 -60 Q-210 -110 -140 -112 L160 -112 Q260 -112 290 -60 L290 -20 L-200 -20Z", "#f8fafc", K)}${pa("M-30 -60 L-130 -4 L30 -4 L120 -60Z", "#cbd5e1", K)}${pa("M-196 -112 L-230 -190 L-160 -112Z", "#3b82f6", K)}${[0, 1, 2, 3, 4, 5].map((i) => ci(-100 + i * 40, -78, 9, "#60a5fa")).join("")}</g>`; return s + rc(660, 560, 140, 340, "#c4cde0", K) + rc(630, 520, 200, 50, "#8fa0c0", K); },
    parking: (tod) => { let s = ""; for (let i = 0; i < 6; i++) s += D.car(-260 + i * 250, 905, ["#e8531f", "#2f6bd6", "#f4c20d", "#2fb35a", "#9b59b6", "#e84a4a"][i], 0.9) + rc(-310 + i * 250, 900, 6, 40, "#fff"); return s + rc(-800, 940, 2200, 6, "#fff", 'opacity=".5"'); },
    construction: () => { let s = rc(160, 180, 24, 720, "#f4c20d", K) + rc(-120, 180, 560, 22, "#f4c20d", K) + rc(-120, 200, 6, 180, "#444") + rc(-142, 380, 50, 40, "#ff7a1a", K) + rc(520, 190, 8, 150, "#444") + rc(500, 340, 48, 30, "#aaa", K); for (let i = 0; i < 6; i++) s += rc(-300 + i * 22, 640 + (i % 2) * 20, 16, 260, "#f4c20d", K); s += rc(-320, 640, 140, 14, "#f4c20d", K) + rc(-320, 760, 140, 14, "#f4c20d", K); s += D.crate(700, 905, 1.3, "#7a8190") + D.crate(800, 905, 1.1, "#7a8190"); return s; },
    gas: () => rc(40, 380, 560, 36, "#e63946", K) + rc(60, 416, 18, 484, "#bfc7d6", K) + rc(560, 416, 18, 484, "#bfc7d6", K) + rc(230, 760, 80, 140, "#2a9d8f", K) + rc(246, 780, 48, 40, "#bfe8ff") + rc(390, 760, 80, 140, "#2a9d8f", K) + rc(406, 780, 48, 40, "#bfe8ff") + tx(320, 404, 28, "GAS", "#fff"),
    school: () => rc(40, 520, 600, 380, "#e9c46a", K) + pa("M20 520 L340 400 L660 520Z", "#c8553d", K) + rc(290, 740, 100, 160, "#7a4b27", K) + [0, 1, 2].map((i) => rc(80 + i * 190, 580, 100, 80, "#bfe8ff", K)).join("") + rc(700, 500, 8, 400, "#aaa") + rc(708, 506, 70, 44, "#e63946", K) + rc(-200, 770, 900, 130, "#fff", 'opacity="0"') + D.fence(-340, 905) + D.fence(780, 905),
    campus: () => rc(-120, 440, 520, 460, "#d9b38c", K) + pa("M-140 440 L140 340 L420 440Z", "#8a5a4a", K) + [0, 1, 2, 3].map((i) => rc(-80 + i * 120, 500, 60, 110, "#bfe8ff", K) + rc(-80 + i * 120, 660, 60, 110, "#bfe8ff", K)).join("") + [0, 1, 2, 3].map((i) => rc(-100 + i * 120, 440, 20, 460, "#efe3d0", K)).join("") + rc(480, 580, 300, 320, "#c8a47a", K) + pa("M460 580 L630 500 L800 580Z", "#8a5a4a", K) + D.tree(900, 905, 1.1),
    stalls: (tod) => { let s = ""; for (let i = 0; i < 6; i++) { const x = -260 + i * 230, c = POP[i % POP.length]; s += rc(x + 8, 700, 10, 200, "#7a4b27") + rc(x + 160, 700, 10, 200, "#7a4b27") + pa(`M${x - 10} 700 L${x + 190} 700 L${x + 170} 640 L${x + 10} 640Z`, c, K) + [0, 1, 2, 3].map((k) => rc(x + 10 + k * 40, 640, 20, 60, "#fff", 'opacity=".8"')).join("") + rc(x + 20, 800, 140, 100, "#b98a4d", K) + [0, 1, 2, 3].map((k) => ci(x + 40 + k * 32, 796, 14, ["#e63946", "#f4a261", "#8fe388", "#ffd166"][(k + i) % 4], K)).join(""); } return s; },
    terrace: () => { let s = rc(-400, 560, 1700, 340, "#e9c46a", K) + rc(-400, 540, 1700, 30, "#c8553d", K); for (let i = 0; i < 6; i++) s += pa(`M${-380 + i * 260} 600 L${-160 + i * 260} 600 L${-160 + i * 260} 560 L${-380 + i * 260} 560Z`, i % 2 ? "#e63946" : "#fff", K) + rc(-340 + i * 260, 640, 120, 140, "#bfe8ff", K); return s; },
    foodstall: () => rc(60, 620, 460, 280, "#d9574a", K) + pa("M30 620 L550 620 L520 540 L60 540Z", "#fff", K) + [0, 1, 2, 3, 4].map((i) => rc(60 + i * 100, 540, 50, 80, "#e63946")).join("") + rc(80, 700, 420, 18, "#b98a4d", K) + ci(160, 690, 24, "#8a5a2b", K) + ci(260, 690, 24, "#f4a261", K) + ci(360, 690, 24, "#ffd166", K) + tx(290, 604, 36, "HOT FOOD", "#e63946"),
    playground: () => { let s = pa("M60 900 L60 560 L220 560 L300 900Z", "#ff7a1a", K) + rc(40, 540, 200, 24, "#3b82f6", K) + pa("M220 560 Q320 600 380 900", "none", 'stroke="#3b82f6" stroke-width="30"'); s += rc(520, 540, 220, 14, "#444") + rc(520, 540, 14, 360, "#444") + rc(726, 540, 14, 360, "#444"); for (let i = 0; i < 2; i++) s += rc(570 + i * 100, 554, 4, 200, "#666") + rc(552 + i * 100, 750, 40, 12, "#e63946", K); return s; },
    stands: (tod) => { let s = rc(-420, 380, 1700, 520, "#8a93a6", K); for (let r = 0; r < 8; r++) { s += rc(-420, 400 + r * 62, 1700, 8, "#6a7385"); for (let i = 0; i < 34; i++) s += ci(-400 + i * 52 + (r % 2) * 20, 400 + r * 62 - 12, 14, POP[(i * 3 + r) % POP.length], K) + rc(-413 + i * 52 + (r % 2) * 20, 400 + r * 62 + 2, 26, 22, ["#e63946", "#2f6bd6", "#fff"][(i + r) % 3], 'rx="6"'); } return s + rc(-300, 170, 10, 210, "#444") + rc(-340, 140, 90, 40, "#fff3b0", K) + rc(900, 170, 10, 210, "#444") + rc(860, 140, 90, 40, "#fff3b0", K); },
    pool: () => rc(-400, 700, 1700, 200, "#37c5f5", K) + [0, 1, 2, 3, 4, 5].map((i) => `<path d="M${-300 + i * 220} 770 q20 -12 40 0 t40 0 t40 0" stroke="#fff" stroke-width="6" fill="none" opacity=".7"/>`).join("") + rc(-400, 880, 1700, 24, "#e6edf5", K) + rc(120, 560, 8, 150, "#c0c8d6") + rc(200, 560, 8, 150, "#c0c8d6") + rc(116, 560, 100, 8, "#c0c8d6"),
    funfair: (tod) => { let s = `<g transform="translate(260 520)"><circle r="230" fill="none" stroke="#e63946" stroke-width="12"/><circle r="140" fill="none" stroke="#f4a261" stroke-width="8"/>${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<path d="M0 0 L${Math.cos(i * 0.785) * 230} ${Math.sin(i * 0.785) * 230}" stroke="#e63946" stroke-width="6"/>${rc(Math.cos(i * 0.785) * 230 - 24, Math.sin(i * 0.785) * 230 - 18, 48, 36, POP[i % POP.length], K)}`).join("")}</g>` + `<path d="M180 900 L260 520 L340 900" fill="none" stroke="#e63946" stroke-width="14"/>`; s += pa("M560 900 L560 700 L760 700 L760 900Z", "#ff5d73", K) + pa("M540 700 L660 620 L780 700Z", "#ffd166", K); return s; },
    tents: (tod) => { let s = ""; [[40, "#ff7a1a"], [400, "#3b82f6"], [760, "#2fb35a"]].forEach(([x, c]) => { s += pa(`M${x} 900 L${x + 120} 700 L${x + 240} 900Z`, c, K) + pa(`M${x + 120} 700 L${x + 160} 900 L${x + 80} 900Z`, "#1b1630", 'opacity=".45"'); }); s += pa("M300 900 L330 860 L360 900Z", "#ff7a1a") + pa("M318 900 L330 840 L342 900Z", "#ffd23f"); return s + D.pine(-160, 905, 1.2) + D.pine(1000, 905, 1.1); },
    farm: () => rc(380, 600, 300, 300, "#c0392b", K) + pa("M360 600 L530 480 L700 600Z", "#7a2a22", K) + rc(480, 740, 100, 160, "#f4efe4", K) + rc(500, 650, 60, 50, "#f4efe4", K) + rc(-200, 780, 500, 120, "#e9c46a", 'opacity=".9"') + D.fence(-220, 905) + D.tree(760, 905, 1) + `<g transform="translate(60 870)">${rc(-8, -170, 16, 170, "#7a4b27")}${[0, 1, 2, 3].map((i) => pa(`M0 -150 L${Math.cos(i * 1.57) * 90} ${-150 + Math.sin(i * 1.57) * 90} L${Math.cos(i * 1.57 + 0.4) * 90} ${-150 + Math.sin(i * 1.57 + 0.4) * 90}Z`, "#f4efe4", K)).join("")}</g>`,
    village: () => { let s = ""; for (let i = 0; i < 6; i++) { const x = -260 + i * 240 + rnd(i) * 30, c = ["#f3d9b1", "#e9c0a0", "#d9e4b6", "#cfe0f0"][i % 4]; s += rc(x, 720, 190, 180, c, K) + pa(`M${x - 20} 720 L${x + 95} 620 L${x + 210} 720Z`, ["#c8553d", "#7a5aa0", "#2a8a6a"][i % 3], K) + rc(x + 76, 800, 38, 100, "#7a4b27", K) + rc(x + 20, 750, 40, 40, "#bfe8ff", K) + rc(x + 130, 750, 40, 40, "#bfe8ff", K); } return s; },
    square: () => { let s = rc(-400, 560, 1700, 340, "#d9b38c", 'opacity=".0"'); s += el2(340, 880, 190, 38, "#9ab6e0", K) + rc(330, 700, 20, 180, "#bfc7d6", K) + `<path d="M340 700 q-90 -40 -110 60 M340 700 q90 -40 110 60 M340 700 q-30 -70 -40 40 M340 700 q30 -70 40 40" stroke="#6ac8ff" stroke-width="8" fill="none" stroke-linecap="round"/>`; for (let i = 0; i < 5; i++) s += rc(-340 + i * 250, 500 + (i % 2) * 40, 200, 400 - (i % 2) * 40, POP[i % POP.length], K) + rc(-300 + i * 250, 560 + (i % 2) * 40, 50, 70, "#bfe8ff", K) + rc(-190 + i * 250, 560 + (i % 2) * 40, 50, 70, "#bfe8ff", K); return s; },
    river: () => rc(-600, 800, 1900, 120, "#3b9cff", 'opacity=".9"') + [0, 1, 2, 3, 4, 5, 6].map((i) => `<path d="M${-300 + i * 200} ${830 + (i % 3) * 20} q20 -12 40 0 t40 0" stroke="#fff" stroke-width="5" fill="none" opacity=".6"/>`).join("") + [0, 1, 2, 3, 4, 5].map((i) => rc(-260 + i * 220 + rnd(i) * 60, 730, 8, 100, "#7a5a2a") + rc(-262 + i * 220 + rnd(i) * 60, 714, 12, 30, "#8a5a2b", 'rx="5"')).join(""),
    harbor: (tod) => { let s = rc(-600, 800, 1900, 140, tod === "sunset" ? "#d0668a" : "#3b9cff", 'opacity=".9"'); s += `<g transform="translate(120 830)">${pa("M-120 0 L120 0 L90 50 L-90 50Z", "#e63946", K)}${rc(-6, -140, 12, 140, "#7a4b27")}${pa("M6 -140 L90 -40 L6 -40Z", "#fff", K)}</g>`; s += rc(430, 380, 24, 460, "#f4c20d", K) + rc(300, 380, 400, 20, "#f4c20d", K) + rc(660, 400, 6, 120, "#444"); s += rc(560, 760, 160, 80, "#e63946", K) + rc(720, 760, 160, 80, "#2f6bd6", K); return s; },
    rooftopgarden: () => { let s = ""; for (let i = 0; i < 8; i++) s += rc(-300 + i * 160, 760, 110, 120, "#b9794f", K) + ci(-245 + i * 160, 740, 52, ["#3fbf58", "#37b04e", "#4cd066"][i % 3], K) + D.flower(-270 + i * 160, 760, POP[i % POP.length]); return s + rc(-800, 872, 2200, 28, "#7f8aa0", K); },
    egypt: (tod) => { let s = ""; for (let i = 0; i < 7; i++) { const x = -360 + i * 210, hh = 280 + rnd(i) * 160, c = ["#f4d8a0", "#e9b872", "#f0c48a", "#d9a05b", "#f7e2b6"][i % 5]; s += rc(x, 900 - hh, 180, hh, c, K) + pa(`M${x + 40} ${900 - hh + 160} Q${x + 90} ${900 - hh + 70} ${x + 140} ${900 - hh + 160} L${x + 140} ${900 - hh + 220} L${x + 40} ${900 - hh + 220}Z`, "#2a9d8f", K) + rc(x - 8, 900 - hh - 10, 196, 18, "#c88a4a", K) + pa(`M${x + 70} 900 L${x + 70} 800 Q${x + 90} 760 ${x + 110} 800 L${x + 110} 900Z`, "#5a3a22", K) + pa(`M${x + 12} ${900 - hh + 24} Q${x + 36} ${900 - hh - 20} ${x + 60} ${900 - hh + 24}Z`, "#e63946", K) + win(x + 120, 900 - hh + 30, 36, 50, i, tod, 0); if (i % 2 === 0) s += D.palm(x + 190, 905, 0.9); } return s; },
    future: (tod) => { let s = ""; for (let i = 0; i < 6; i++) { const x = -320 + i * 250, hh = 420 + rnd(i) * 260; s += pa(`M${x} 900 L${x + 20} ${900 - hh} Q${x + 80} ${900 - hh - 70} ${x + 140} ${900 - hh} L${x + 160} 900Z`, ["#cfe9ff", "#e7d7ff", "#d1fff0"][i % 3], K) + ci(x + 80, 900 - hh * 0.6, 40, "#6ad5ff", K) + el2(x + 80, 900 - hh * 0.3, 130, 16, "none", 'stroke="#8e7dff" stroke-width="8"') + rc(x + 76, 900 - hh - 130, 8, 70, "#8e7dff"); } return s; },
    cyber: (tod) => { let s = ""; for (let i = 0; i < 6; i++) { const x = -340 + i * 240, hh = 400 + rnd(i) * 220; s += rc(x, 900 - hh, 200, hh, "#150b30", K) + rc(x + 20, 900 - hh + 50, 160, 46, ["#ff3df2", "#33f5ff", "#ffe14f"][i % 3], 'rx="8" opacity=".9"') + tx(x + 100, 900 - hh + 84, 30, ["RAMEN", "HOTEL", "BAR", "NEON", "CAFE", "OPEN"][i], "#150b30") + rc(x + 14, 900 - hh + 130, 6, hh - 150, ["#33f5ff", "#ff3df2"][i % 2], 'opacity=".8"'); for (let r = 0; r < 4; r++) s += rc(x + 40 + (r % 2) * 80, 900 - hh + 150 + r * 58, 50, 32, "#ffe97a", 'opacity=".7"'); } return s; },
    alien: () => { let s = ""; for (let i = 0; i < 8; i++) { const x = -260 + i * 190 + rnd(i) * 40, hh = 110 + rnd(i + 2) * 160; s += rc(x - 6, 900 - hh, 12, hh, "#5ee0a0", K) + ci(x, 900 - hh, 36 + rnd(i) * 14, ["#ff6bd6", "#6bffd6", "#ffd23f"][i % 3], K) + ci(x - 10, 900 - hh - 8, 8, "#fff", 'opacity=".5"'); } return s + D.rock(100, 905, 1.2, "#8a44b8") + D.rock(700, 905, 1.6, "#7a3aa8"); },
    magic: () => { let s = ""; for (let i = 0; i < 6; i++) s += pa(`M${-200 + i * 220} 900 Q${-190 + i * 220} 500 ${-160 + i * 220} 260 Q${-100 + i * 220} 500 ${-60 + i * 220} 900Z`, "#2a1b5a", K); for (let i = 0; i < 9; i++) { const x = -240 + i * 160 + rnd(i) * 60; s += rc(x - 6, 840, 12, 60, "#f1e6ff") + el2(x, 840, 44, 26, ["#ff7bf5", "#7cf9ff", "#ffe97a"][i % 3], K) + ci(x - 12, 836, 6, "#fff", 'opacity=".8"') + ci(x, 840, 70, ["#ff7bf5", "#7cf9ff", "#ffe97a"][i % 3], 'opacity=".12"'); } return s; },
    ruins: () => { let s = ""; [[-120, 330], [180, 220], [460, 300], [760, 180]].forEach(([x, hh], i) => { s += rc(x, 900 - hh, 60, hh, "#d6c9a4", K) + rc(x - 10, 900 - hh - 14, 80, 18, "#c4b48a", K) + rc(x - 10, 884, 80, 16, "#c4b48a", K); if (i === 1) s += pa(`M${x} ${900 - hh} Q${x + 130} ${900 - hh - 160} ${x + 260} ${900 - hh}L${x + 260} ${900 - hh + 40} L${x} ${900 - hh + 40}Z`, "#d6c9a4", K); }); return s + D.rock(330, 905, 1, "#c4b48a"); },
    castlewalls: () => { let s = rc(-420, 560, 1700, 340, "#b9b2c9", K); for (let i = 0; i < 26; i++) s += rc(-400 + i * 66, 524, 36, 40, "#b9b2c9", K); s += rc(80, 340, 120, 560, "#c8c1d8", K) + pa("M60 340 L140 220 L220 340Z", "#c8553d", K) + rc(120, 450, 40, 80, "#3a3a58", 'rx="20"') + rc(440, 560, 180, 340, "#7a4b27", K) + pa("M440 560 Q530 470 620 560Z", "#5a3a22", K); return s; },
    medieval: () => { let s = ""; for (let i = 0; i < 6; i++) { const x = -280 + i * 230, hh = 230 + rnd(i) * 70; s += rc(x, 900 - hh, 190, hh, "#e9d6b0", K) + rc(x, 900 - hh, 190, 18, "#8a5a2b", K) + pa(`M${x - 24} ${900 - hh} L${x + 95} ${900 - hh - 120} L${x + 214} ${900 - hh}Z`, ["#8a3a2a", "#4a5a8a"][i % 2], K) + pa(`M${x + 30} ${900 - hh + 18} L${x + 160} ${900 - 40}M${x + 160} ${900 - hh + 18} L${x + 30} ${900 - 40}`, "none", 'stroke="#8a5a2b" stroke-width="8"') + rc(x + 76, 800, 40, 100, "#5a3a22", K) + rc(x + 20, 900 - hh + 50, 40, 40, "#9fd7ff", K); } return s; },
    floating: () => [[-60, 700, 220], [300, 580, 260], [660, 740, 200]].map(([x, y, w], i) => pa(`M${x} ${y} L${x + w} ${y} Q${x + w / 2} ${y + 130} ${x} ${y}Z`, "#b78a5a", K) + rc(x, y - 22, w, 26, "#7de08a", K) + ci(x + w * 0.3, y - 60, 40, "#4cd066", K) + rc(x + w * 0.3 - 5, y - 30, 10, 14, "#7a4b27")).join(""),
    shapes: () => [[-100, 700, 160, "#ff5d73"], [330, 620, 220, "#4fd8ff"], [700, 720, 150, "#ffd23f"]].map(([x, y, s, c], i) => i === 1 ? ci(x, y, s / 2, c, K) : i === 0 ? rc(x - s / 2, y - s / 2, s, s, c, K + ' transform="rotate(12)"') : pa(`M${x} ${y - s / 2} L${x + s / 2} ${y + s / 2} L${x - s / 2} ${y + s / 2}Z`, c, K)).join(""),
    bubbles: () => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ci(-200 + i * 150, 520 + rnd(i) * 300, 30 + rnd(i + 2) * 70, POP[i % POP.length], 'opacity=".45"')).join(""),
  };

  // ------------------------------------------------------------------ ground (from y = 880 down)
  const GROUND = {
    road: (tod) => rc(-800, 880, 2200, 70, isDark(tod) ? "#4a4a63" : "#c9c9d4") + rc(-800, 940, 2200, 700, `url(#gr_road_${isDark(tod) ? 1 : 0})`) + [-8, -7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => rc(i * 130, 1110, 80, 12, "#f5f0c8")).join(""),
    road_dark: () => rc(-800, 880, 2200, 800, "#3a3d4c") + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => rc(-300 + i * 150, 1120, 70, 10, "#8a8da0", 'opacity=".6"')).join(""),
    wet_road: () => rc(-800, 880, 2200, 800, "#14102e") + [0, 1, 2, 3, 4, 5].map((i) => rc(-300 + i * 260, 900, 90, 700, ["#ff3df2", "#33f5ff"][i % 2], 'opacity=".18"')).join("") + [0, 1, 2, 3, 4, 5, 6, 7].map((i) => rc(-300 + i * 180, 1110, 70, 8, "#7a7a9a", 'opacity=".5"')).join(""),
    pave: (tod) => rc(-800, 880, 2200, 800, isDark(tod) ? "#4f5068" : "#cfc9bd") + [0, 1, 2, 3, 4, 5, 6].map((r) => rc(-800, 920 + r * 60, 2200, 3, "#a79f90", 'opacity=".5"')).join("") + [...Array(40)].map((_, i) => rc(-800 + i * 56 + (i % 2) * 28, 880, 3, 800, "#a79f90", 'opacity=".25"')).join(""),
    grass: () => rc(-800, 880, 2200, 800, "url(#gr_grass)") + [...Array(46)].map((_, i) => { const x = rnd(i) * 1700 - 500, y = 900 + rnd(i + 50) * 330; return pa(`M${x} ${y} L${x - 6} ${y - 22} L${x + 2} ${y - 8} L${x + 6} ${y - 26} L${x + 10} ${y - 6} L${x + 18} ${y - 18} L${x + 12} ${y}Z`, "#2f8a35"); }).join(""),
    grass_glow: () => rc(-800, 880, 2200, 800, "#1d3a5a") + [...Array(30)].map((_, i) => ci(-500 + rnd(i) * 1700, 900 + rnd(i + 9) * 400, 3 + rnd(i) * 4, ["#7cf9ff", "#ff7bf5", "#ffe97a"][i % 3], 'opacity=".8"')).join(""),
    dirt: () => rc(-800, 880, 2200, 800, "#a8805a") + [...Array(30)].map((_, i) => el2(-500 + rnd(i) * 1700, 920 + rnd(i + 4) * 400, 24 + rnd(i) * 30, 7, "#8d6a46", 'opacity=".6"')).join(""),
    sand: () => rc(-800, 880, 2200, 800, "#f2d48f") + [...Array(26)].map((_, i) => `<path d="M${-500 + rnd(i) * 1700} ${920 + rnd(i + 3) * 400} q30 -12 60 0" stroke="#d9b565" stroke-width="5" fill="none" stroke-linecap="round"/>`).join(""),
    sand_road: () => rc(-800, 880, 2200, 800, "#f0cf8c") + rc(-800, 940, 2200, 700, "#d9b06a") + [...Array(10)].map((_, i) => rc(-700 + i * 200, 1110, 100, 8, "#f6e6bb")).join(""),
    roof: () => rc(-800, 872, 2200, 900, "#6f7a8e") + [...Array(10)].map((_, i) => rc(-800, 900 + i * 54, 2200, 4, "#5a6478", 'opacity=".6"')).join(""),
    planks: () => rc(-800, 880, 2200, 800, "#a8764a") + [...Array(30)].map((_, i) => rc(-800 + i * 90, 880, 5, 800, "#7a4b27", 'opacity=".6"')).join(""),
    runway: () => rc(-800, 880, 2200, 800, "#4b5060") + [...Array(10)].map((_, i) => rc(-700 + i * 200, 1090, 110, 14, "#fff")).join(""),
    pitch: () => rc(-800, 880, 2200, 800, "#3fae5a") + [...Array(10)].map((_, i) => rc(-800 + i * 220, 880, 110, 800, "#4cc069", 'opacity=".7"')).join("") + rc(-800, 1180, 2200, 8, "#fff", 'opacity=".8"'),
    cobble: () => rc(-800, 880, 2200, 800, "#8f8a96") + [...Array(7)].map((_, r) => [...Array(26)].map((_, i) => rc(-780 + i * 70 + (r % 2) * 35, 890 + r * 56, 60, 44, "#a49fae", 'rx="12"')).join("")).join(""),
    moonrock: () => rc(-800, 880, 2200, 800, "#8a8fa8") + [...Array(12)].map((_, i) => el2(-500 + i * 150, 980 + (i % 4) * 90, 60 + (i % 3) * 26, 16, "#6c708a")).join(""),
    alien: () => rc(-800, 880, 2200, 800, "#5a2a80") + [...Array(18)].map((_, i) => el2(-600 + i * 110, 940 + (i % 5) * 70, 30 + (i % 3) * 10, 9, "#7a3aa8")).join(""),
    hightech: () => rc(-800, 880, 2200, 800, "#e6eef8") + [...Array(12)].map((_, i) => rc(-800 + i * 180, 880, 4, 800, "#7de6ff", 'opacity=".7"')).join("") + [...Array(8)].map((_, i) => rc(-800, 940 + i * 80, 2200, 3, "#7de6ff", 'opacity=".5"')).join(""),
    cloudfloor: () => rc(-800, 880, 2200, 800, "#fff2fb") + [...Array(10)].map((_, i) => ci(-600 + i * 190, 900 + (i % 3) * 14, 90, "#fff")).join(""),
    checker: () => rc(-800, 880, 2200, 800, "#fff") + [...Array(24)].map((_, i) => [...Array(8)].map((__, j) => (i + j) % 2 ? rc(-800 + i * 100, 880 + j * 100, 100, 100, "#1b1630") : "").join("")).join(""),
    gradientfloor: () => rc(-800, 880, 2200, 800, "#1a1a6e") + [...Array(8)].map((_, i) => rc(-800, 920 + i * 90, 2200, 4, "#4fd8ff", 'opacity=".5"')).join(""),
  };
  const FLOOR = {
    wood: () => rc(-800, 900, 2200, 800, "url(#gr_wood)") + [...Array(30)].map((_, i) => rc(-800 + i * 110, 900, 4, 800, "#8a5a2b", 'opacity=".5"')).join("") + rc(-800, 892, 2200, 18, "#8a5a2b"),
    tile: () => rc(-800, 900, 2200, 800, "#f4f1ea") + [...Array(26)].map((_, i) => rc(-800 + i * 90, 900, 4, 800, "#cfc8b8", 'opacity=".7"')).join("") + [...Array(9)].map((_, i) => rc(-800, 940 + i * 70, 2200, 4, "#cfc8b8", 'opacity=".7"')).join("") + rc(-800, 892, 2200, 14, "#b8b0a0"),
    lino: () => rc(-800, 900, 2200, 800, "#c9d3e0") + [...Array(26)].map((_, i) => rc(-800 + i * 100, 900, 3, 800, "#aab6c6", 'opacity=".6"')).join("") + rc(-800, 892, 2200, 14, "#8f9bb0"),
    carpet: () => rc(-800, 900, 2200, 800, "#5a6a9a") + [...Array(40)].map((_, i) => rc(-800 + i * 60, 900, 2, 800, "#4a5a88", 'opacity=".5"')).join("") + rc(-800, 892, 2200, 14, "#3a466e"),
    concrete: () => rc(-800, 900, 2200, 800, "#9aa0aa") + [...Array(9)].map((_, i) => rc(-800, 930 + i * 80, 2200, 3, "#7f8590", 'opacity=".6"')).join("") + rc(-800, 892, 2200, 12, "#6e7480"),
    metal: () => rc(-800, 900, 2200, 800, "#8e9ab0") + [...Array(26)].map((_, i) => rc(-800 + i * 100, 900, 4, 800, "#5e6a80")).join("") + rc(-800, 892, 2200, 12, "#4e5a70"),
    marble: () => rc(-800, 900, 2200, 800, "#efe9e0") + [...Array(10)].map((_, i) => `<path d="M${-700 + i * 200} 920 q40 100 -20 220" stroke="#c9c0b4" stroke-width="3" fill="none"/>`).join("") + rc(-800, 892, 2200, 12, "#b8ae9e"),
    stone: () => rc(-800, 900, 2200, 800, "#6e6478") + [...Array(7)].map((_, r) => [...Array(24)].map((_, i) => rc(-780 + i * 80 + (r % 2) * 40, 910 + r * 70, 70, 56, "#7f758a", 'rx="8"')).join("")).join(""),
    rubber: () => rc(-800, 900, 2200, 800, "#3a3a46") + [...Array(26)].map((_, i) => rc(-800 + i * 100, 900, 3, 800, "#2a2a34")).join(""),
    stagefloor: () => rc(-800, 900, 2200, 800, "#2a1b5a") + [...Array(9)].map((_, i) => rc(-800, 930 + i * 80, 2200, 4, "#7a5aff", 'opacity=".6"')).join(""),
  };
  const FLOOR_ALIAS = { lino: "lino", tile: "tile" };

  // ------------------------------------------------------------------ things inside rooms (origin bottom centre, floor line y = 900)
  const dy = 900;
  const IN = {
    bed: (x) => `<g transform="translate(${x} ${dy})">${rc(-130, -90, 260, 70, "#5b7bd6", K)}${rc(-130, -150, 20, 150, "#8a5a2b", K)}${rc(110, -110, 20, 110, "#8a5a2b", K)}${rc(-110, -112, 80, 30, "#fff", K + ' rx="12"')}${rc(-20, -100, 130, 80, "#ffd166", 'opacity=".9"')}</g>`,
    sofa: (x) => `<g transform="translate(${x} ${dy})">${rc(-130, -120, 260, 120, "#d9574a", K + ' rx="26"')}${rc(-150, -90, 40, 90, "#c0443a", K + ' rx="16"')}${rc(110, -90, 40, 90, "#c0443a", K + ' rx="16"')}${rc(-100, -80, 90, 60, "#e8746a", 'rx="14"')}${rc(10, -80, 90, 60, "#e8746a", 'rx="14"')}</g>`,
    tv: (x) => `<g transform="translate(${x} ${dy})">${rc(-100, -60, 200, 60, "#7a4b27", K)}${rc(-86, -180, 172, 120, "#1b1b2a", K)}${rc(-76, -170, 152, 100, "#3b82f6")}${rc(-76, -170, 152, 100, "#ffffff", 'opacity=".12"')}</g>`,
    plant: (x) => `<g transform="translate(${x} ${dy})">${pa("M-30 -70 L30 -70 L22 0 L-22 0Z", "#b9794f", K)}${[-50, -24, 0, 24, 50].map((a) => pa(`M0 -70 Q${a * 1.6} ${-150 - Math.abs(a)} ${a * 2} ${-90 - Math.abs(a) * 1.2}`, "none", 'stroke="#2f9e44" stroke-width="14" stroke-linecap="round"')).join("")}</g>`,
    rug: (x) => `<g transform="translate(${x} 1040)">${el2(0, 0, 330, 56, "#c0584a")}${el2(0, 0, 270, 42, "#e8746a")}</g>`,
    lamp: (x) => `<g transform="translate(${x} ${dy})">${rc(-4, -190, 8, 190, "#555")}${pa("M-40 -190 L40 -190 L26 -250 L-26 -250Z", "#ffd166", K)}${rc(-26, -8, 52, 8, "#555")}<circle cx="0" cy="-200" r="100" fill="url(#glw)" opacity=".5" style="mix-blend-mode:screen"/></g>`,
    frame: (x) => `<g transform="translate(${x} 0)">${rc(-60, 300, 120, 90, "#fff", 'stroke="#8a5a2b" stroke-width="10"')}${ci(-14, 340, 18, "#ffd23f")}${rc(6, 360, 40, 14, "#6fd45a")}</g>`,
    poster: (x) => `<g transform="translate(${x} 0)">${rc(-50, 260, 100, 140, "#ff7a9c", K)}${ci(0, 320, 28, "#ffe66b")}${tx(0, 380, 22, "WOW", "#fff")}</g>`,
    clock: (x) => `<g transform="translate(${x} 280)">${ci(0, 0, 44, "#fff", K)}<path d="M0 0 L0 -26 M0 0 L18 8" stroke="#1b1630" stroke-width="6" stroke-linecap="round"/></g>`,
    window: (x, tod) => D.window(x - 110, 220, 220, 260, tod === "night" ? "#0d1740" : tod === "sunset" ? "#ff9d6b" : tod === "storm" ? "#5c6576" : "#9fd7ff", tod !== "night"),
    roundwindow: (x, tod) => `<g>${ci(x, 360, 90, tod === "night" ? "#0d1740" : "#9fd7ff", 'stroke="#8a5a2b" stroke-width="14"')}${rc(x - 4, 270, 8, 180, "#8a5a2b")}${rc(x - 90, 356, 180, 8, "#8a5a2b")}</g>`,
    fridge: (x) => `<g transform="translate(${x} ${dy})">${rc(-60, -300, 120, 300, "#dfe6ee", K + ' rx="14"')}${rc(-60, -190, 120, 6, "#8fa0b0")}${rc(34, -270, 8, 60, "#8fa0b0")}${rc(34, -160, 8, 60, "#8fa0b0")}</g>`,
    stove: (x) => `<g transform="translate(${x} ${dy})">${rc(-90, -150, 180, 150, "#b8c0cc", K)}${rc(-70, -110, 140, 80, "#2a2f3a", K)}${[-50, 50].map((p) => ci(p, -160, 24, "#3a3f4a", K)).join("")}${rc(-76, -156, 152, 6, "#8a919c")}</g>`,
    table: (x) => `<g transform="translate(${x} ${dy})">${rc(-130, -120, 260, 18, "#c98f55", K)}${rc(-110, -102, 14, 102, "#8a5a2b")}${rc(96, -102, 14, 102, "#8a5a2b")}${ci(-40, -138, 20, "#fff", K)}${ci(40, -134, 16, "#ffd166", K)}</g>`,
    kcabinets: (x) => `<g transform="translate(${x} 0)">${rc(-150, 220, 300, 120, "#c98f55", K)}${[0, 1, 2].map((i) => rc(-140 + i * 98, 230, 88, 100, "#d9a46a", K) + rc(-70 + i * 98 - 4, 280, 8, 20, "#7a4b27")).join("")}</g>`,
    tub: (x) => `<g transform="translate(${x} ${dy})">${rc(-150, -100, 300, 100, "#f4f7fb", K + ' rx="30"')}${rc(-130, -118, 260, 24, "#bfe8ff", K + ' rx="12"')}${[0, 1, 2].map((i) => ci(-60 + i * 60, -140 - (i % 2) * 12, 18, "#fff", 'opacity=".8" stroke="#9fd7ff" stroke-width="3"')).join("")}</g>`,
    mirror: (x) => `<g transform="translate(${x} 0)">${rc(-70, 210, 140, 190, "#dff3ff", 'stroke="#8a5a2b" stroke-width="10"')}${pa("M-50 230 L-10 230 L-50 300Z", "#fff", 'opacity=".5"')}</g>`,
    toilet: (x) => `<g transform="translate(${x} ${dy})">${rc(-30, -150, 60, 70, "#f4f7fb", K)}${pa("M-40 -80 L40 -80 L30 -30 Q0 10 -30 -30Z", "#f4f7fb", K)}${rc(-20, -30, 40, 30, "#f4f7fb", K)}</g>`,
    sink: (x) => `<g transform="translate(${x} ${dy})">${rc(-60, -120, 120, 30, "#f4f7fb", K)}${rc(-12, -90, 24, 90, "#cfd8e3", K)}${rc(-6, -150, 12, 30, "#9aa5b5", K)}</g>`,
    chalkboard: (x) => `<g transform="translate(${x} 0)">${rc(-190, 200, 380, 200, "#2f5b45", 'stroke="#8a5a2b" stroke-width="12"')}${tx(0, 290, 44, "2 + 2 = ?", "#fff", 'opacity=".9"')}<path d="M-120 340 L120 340" stroke="#fff" stroke-width="4" opacity=".6"/></g>`,
    desks: (x) => [0, 1].map((i) => `<g transform="translate(${x - 90 + i * 190} ${dy})">${rc(-60, -90, 120, 12, "#c98f55", K)}${rc(-50, -78, 8, 78, "#555")}${rc(42, -78, 8, 78, "#555")}${rc(-60, -50, 120, 8, "#a96f38")}</g>`).join(""),
    lockers: (x) => `<g transform="translate(${x} ${dy})">${[0, 1, 2, 3, 4, 5].map((i) => rc(-150 + i * 50, -300, 48, 300, ["#3b82f6", "#2563eb"][i % 2], K) + rc(-142 + i * 50, -270, 32, 8, "#1e3a8a") + ci(-126 + i * 50, -150, 4, "#fff")).join("")}</g>`,
    doors: (x) => `<g transform="translate(${x} ${dy})">${rc(-50, -250, 100, 250, "#8a5a2b", K)}${rc(-34, -220, 68, 90, "#fff3c4", 'opacity=".6"')}${ci(30, -110, 6, "#ffd23f")}</g>`,
    bookshelves: (x) => `<g transform="translate(${x} ${dy})">${rc(-130, -420, 260, 420, "#8a5a2b", K)}${[0, 1, 2, 3].map((r) => rc(-120, -410 + r * 100, 240, 8, "#6a4220") + [...Array(10)].map((_, i) => rc(-116 + i * 23, -410 + r * 100 - 70 + 78 - 78 + 8, 18, 72 - (i % 3) * 10, POP[(i + r * 3) % POP.length], 'rx="2"')).join("")).join("")}</g>`,
    officedesks: (x) => [0, 1].map((i) => `<g transform="translate(${x - 130 + i * 260} ${dy})">${rc(-90, -100, 180, 14, "#d0b48a", K)}${rc(-80, -86, 10, 86, "#8a919c")}${rc(70, -86, 10, 86, "#8a919c")}${rc(-30, -170, 70, 52, "#1b2a4a", K)}${rc(-6, -118, 22, 18, "#8a919c")}${rc(-60, -108, 130, 8, "#aab6c6")}</g>`).join(""),
    longtable: (x) => `<g transform="translate(${x} ${dy})">${rc(-260, -110, 520, 22, "#a96f38", K)}${rc(-230, -88, 14, 88, "#7a4b27")}${rc(216, -88, 14, 88, "#7a4b27")}${[-170, -60, 50, 160].map((p) => ci(p, -126, 18, "#fff", K)).join("")}</g>`,
    bigscreen: (x) => `<g transform="translate(${x} 0)">${rc(-190, 190, 380, 230, "#14182a", K)}${rc(-176, 204, 352, 202, "#4f7bff")}${pa("M-176 406 L-60 280 L40 360 L110 300 L176 380 L176 406Z", "#8fb4ff", 'opacity=".5"')}</g>`,
    pcrows: (x) => [0, 1, 2].map((i) => `<g transform="translate(${x - 190 + i * 190} ${dy})">${rc(-80, -100, 160, 12, "#b8c4d8", K)}${rc(-70, -88, 8, 88, "#6a7385")}${rc(62, -88, 8, 88, "#6a7385")}${rc(-50, -176, 100, 72, "#14182a", K)}${rc(-44, -170, 88, 58, ["#3b82f6", "#10b981", "#8b5cf6"][i])}${rc(-8, -104, 16, 12, "#8a919c")}</g>`).join(""),
    counter: (x) => `<g transform="translate(${x} ${dy})">${rc(-170, -140, 340, 140, "#b98a4d", K)}${rc(-180, -156, 360, 18, "#7a4b27", K)}${rc(-30, -230, 80, 70, "#cfd8e3", K)}${rc(-20, -220, 60, 28, "#4f7bff")}${ci(120, -176, 20, "#f4f1ea", K)}</g>`,
    tables: (x) => [0, 1].map((i) => `<g transform="translate(${x - 120 + i * 240} ${dy})">${rc(-50, -100, 100, 12, "#c98f55", K)}${rc(-6, -88, 12, 88, "#8a5a2b")}${rc(-30, -8, 60, 8, "#8a5a2b")}${rc(-6, -140, 12, 40, "#fff3c4", K)}${ci(0, -150, 10, "#ffd23f")}</g>`).join(""),
    shelves: (x) => `<g transform="translate(${x} ${dy})">${rc(-130, -330, 260, 330, "#e6edf5", K)}${[0, 1, 2].map((r) => rc(-130, -300 + r * 100, 260, 8, "#aab6c6") + [...Array(9)].map((_, i) => rc(-120 + i * 27, -370 + 70 + r * 100 - 4, 22, 34, POP[(i + r) % POP.length], 'rx="4"')).join("")).join("")}</g>`,
    drinks: (x) => `<g transform="translate(${x} ${dy})">${rc(-90, -300, 180, 300, "#d9f2ff", K)}${[0, 1, 2].map((r) => rc(-82, -280 + r * 94, 164, 6, "#8fb4d8") + [...Array(6)].map((_, i) => rc(-76 + i * 27, -280 + r * 94 - 56 + 56 - 56 + 6, 18, 52, POP[(i + r) % POP.length], 'rx="5"')).join("")).join("")}</g>`,
    sign: (x) => `<g transform="translate(${x} 0)">${rc(-110, 200, 220, 70, "#e63946", K + ' rx="12"')}${tx(0, 250, 40, "SALE", "#fff")}</g>`,
    storefronts: (x) => [0, 1].map((i) => `<g transform="translate(${x - 160 + i * 320} ${dy})">${rc(-130, -300, 260, 300, POP[i + 2], K)}${rc(-110, -170, 220, 140, "#cfeaff", K)}${rc(-130, -300, 260, 56, ["#e63946", "#2a9d8f"][i], K)}${tx(0, -262, 30, ["SHOES", "TOYS"][i], "#fff")}</g>`).join(""),
    escalator: (x) => `<g transform="translate(${x} ${dy})">${pa("M-150 0 L150 -220 L150 -170 L-150 50Z", "#8f9bb0", K)}${[0, 1, 2, 3, 4, 5].map((i) => pa(`M${-130 + i * 44} ${-i * 32 + 4} l30 -22`, "none", 'stroke="#5e6a80" stroke-width="6"')).join("")}</g>`,
    hbed: (x) => `<g transform="translate(${x} ${dy})">${rc(-130, -110, 260, 40, "#f4f7fb", K)}${rc(-130, -70, 260, 14, "#bfd4e0", K)}${rc(-110, -140, 80, 34, "#fff", K + ' rx="12"')}${rc(-120, -70, 10, 70, "#8f9bb0")}${rc(110, -70, 10, 70, "#8f9bb0")}</g>`,
    monitor: (x) => `<g transform="translate(${x} ${dy})">${rc(-4, -230, 8, 230, "#8f9bb0")}${rc(-60, -290, 120, 80, "#14182a", K)}<path d="M-52 -250 l20 -10 l16 26 l16 -40 l20 30 l30 -8" stroke="#4ade80" stroke-width="4" fill="none"/></g>`,
    cross: (x) => `<g transform="translate(${x} 0)">${ci(0, 330, 44, "#fff", K)}${rc(-8, 304, 16, 52, "#e63946")}${rc(-26, 322, 52, 16, "#e63946")}</g>`,
    chairs: (x) => [0, 1, 2].map((i) => `<g transform="translate(${x - 150 + i * 150} ${dy})">${rc(-44, -80, 88, 12, "#3b82f6", K)}${rc(-44, -150, 88, 74, "#3b82f6", K)}${rc(-34, -68, 8, 68, "#555")}${rc(26, -68, 8, 68, "#555")}</g>`).join(""),
    weights: (x) => `<g transform="translate(${x} ${dy})">${rc(-110, -60, 220, 12, "#444", K)}${rc(-130, -110, 26, 110, "#222", K)}${rc(104, -110, 26, 110, "#222", K)}${rc(-100, -150, 12, 150, "#8a919c")}${rc(88, -150, 12, 150, "#8a919c")}${rc(-110, -164, 220, 12, "#8a919c", K)}</g>`,
    treadmill: (x) => `<g transform="translate(${x} ${dy})">${pa("M-120 -30 L120 -30 L120 0 L-120 0Z", "#3a3f4a", K)}${rc(90, -210, 10, 190, "#8a919c")}${rc(40, -230, 80, 40, "#14182a", K)}${rc(-100, -26, 200, 14, "#555")}</g>`,
    seats: (x) => [0, 1, 2, 3, 4].map((i) => `<g transform="translate(${-200 + i * 190} ${dy})">${rc(-50, -100, 100, 100, "#c0392b", K + ' rx="18"')}${rc(-50, -160, 100, 70, "#a8302b", K + ' rx="18"')}</g>`).join(""),
    beanbags: (x) => [0, 1].map((i) => `<g transform="translate(${x - 90 + i * 180} ${dy})">${pa("M-70 0 Q-80 -80 -20 -90 Q40 -100 70 -40 Q80 -10 70 0Z", ["#ff5d73", "#4fd8ff"][i], K)}</g>`).join(""),
    neonlight: (x) => `<g transform="translate(${x} 0)">${rc(-160, 240, 320, 8, "#ff3df2")}${rc(-160, 270, 320, 8, "#33f5ff")}<rect x="-170" y="230" width="340" height="60" fill="#ff3df2" opacity=".16" style="mix-blend-mode:screen"/></g>`,
    statues: (x) => `<g transform="translate(${x} ${dy})">${rc(-40, -100, 80, 100, "#d9d4ca", K)}${ci(0, -170, 30, "#efe9e0", K)}${pa("M-36 -100 Q0 -160 36 -100Z", "#efe9e0", K)}</g>`,
    frames: (x) => [0, 1, 2].map((i) => `<g transform="translate(${x - 190 + i * 190} 0)">${rc(-60, 250 + (i % 2) * 24, 120, 90, ["#ffd166", "#ff7a9c", "#7ad3c1"][i], 'stroke="#8a5a2b" stroke-width="10"')}${ci(0, 296 + (i % 2) * 24, 16, "#fff", 'opacity=".7"')}</g>`).join(""),
    cases: (x) => `<g transform="translate(${x} ${dy})">${rc(-90, -140, 180, 140, "#cfeaff", K + ' opacity=".8"')}${rc(-100, -150, 200, 16, "#8a5a2b", K)}${ci(0, -80, 22, "#ffd23f", K)}</g>`,
    flag: (x) => `<g transform="translate(${x} ${dy})">${rc(-3, -330, 6, 330, "#8a919c")}${rc(3, -326, 110, 70, "#2f6bd6", K)}${d5(60, -290)}</g>`,
    chandelier: (x) => `<g transform="translate(${x} 0)">${rc(-3, 0, 6, 120, "#8a919c")}${pa("M-90 160 L90 160 L60 120 L-60 120Z", "#ffd166", K)}${[-60, -20, 20, 60].map((p) => ci(p, 170, 10, "#fff3c4")).join("")}<circle cx="0" cy="170" r="130" fill="url(#glw)" opacity=".5" style="mix-blend-mode:screen"/></g>`,
    elevatordoors: (x) => `<g transform="translate(${x} ${dy})">${rc(-130, -330, 130, 330, "#aeb6c4", K)}${rc(0, -330, 130, 330, "#bcc4d2", K)}${rc(-130, -360, 260, 30, "#555", K)}${tx(0, -336, 22, "▲ 5 ▼", "#ffd23f")}</g>`,
    panel: (x) => `<g transform="translate(${x} 0)">${rc(-40, 300, 80, 130, "#555", K)}${[0, 1, 2].map((i) => ci(-14 + (i % 2) * 28, 330 + i * 30, 8, ["#4ade80", "#fbbf24", "#f87171"][i])).join("")}</g>`,
    machines: (x) => `<g transform="translate(${x} ${dy})">${rc(-110, -220, 220, 220, "#e0a63a", K)}${rc(-90, -190, 100, 70, "#14182a", K)}${ci(60, -150, 26, "#8a919c", K)}${rc(-90, -90, 180, 30, "#8a919c", K)}${[0, 1, 2].map((i) => ci(-60 + i * 40, -40, 9, ["#4ade80", "#f87171", "#fbbf24"][i])).join("")}</g>`,
    spotlights: (x) => [0, 1, 2].map((i) => `<g transform="translate(${x - 200 + i * 200} 0)">${rc(-4, 0, 8, 90, "#555")}${pa("M-24 90 L24 90 L18 130 L-18 130Z", "#222", K)}<path d="M-18 130 L-130 900 L130 900 L18 130Z" fill="${["#ff7bf5", "#7cf9ff", "#ffe97a"][i]}" opacity=".14" style="mix-blend-mode:screen"/></g>`).join(""),
    mic: (x) => `<g transform="translate(${x} ${dy})">${rc(-3, -260, 6, 260, "#444")}${rc(-60, -6, 120, 8, "#444")}${pa("M-18 -330 L18 -330 L18 -260 L-18 -260Z", "#8a919c", K)}${ci(0, -350, 26, "#2a2f3a", K)}</g>`,
    foam: (x) => `<g transform="translate(${x} 0)">${[0, 1, 2, 3, 4, 5].map((i) => [0, 1, 2].map((j) => pa(`M${-150 + i * 50} ${220 + j * 50} l25 -22 l25 22 l-25 22Z`, "#252530", K)).join("")).join("")}</g>`,
    screen: (x) => `<g transform="translate(${x} 0)">${rc(-70, 240, 140, 90, "#14182a", K)}${rc(-60, 250, 120, 70, "#10b981", 'opacity=".8"')}</g>`,
    workbench: (x) => `<g transform="translate(${x} ${dy})">${rc(-170, -130, 340, 20, "#b98a4d", K)}${rc(-150, -110, 16, 110, "#7a4b27")}${rc(134, -110, 16, 110, "#7a4b27")}${rc(-110, -170, 60, 40, "#e63946", K)}${rc(40, -150, 90, 20, "#8a919c", K)}</g>`,
    tools: (x) => `<g transform="translate(${x} 0)">${rc(-150, 220, 300, 12, "#7a4b27")}${[0, 1, 2, 3, 4].map((i) => rc(-130 + i * 56, 240, 12, 90, "#cfd8e3", K) + rc(-142 + i * 56, 232, 36, 14, "#e63946", K)).join("")}</g>`,
    crates: (x) => D.crate(x - 70, dy, 1.2) + D.crate(x + 40, dy, 1, "#b98a4d") + D.crate(x - 10, dy - 106, 0.9, "#a96f38"),
    pipes: (x) => `<g transform="translate(${x} 0)">${rc(-300, 150, 600, 20, "#8a919c", K)}${rc(-100, 170, 20, 730, "#8a919c", K)}${rc(160, 150, 20, 750, "#7f8aa0", K)}${rc(-300, 210, 600, 14, "#9aa5b8", K)}</g>`,
    bulb: (x) => `<g transform="translate(${x} 0)">${rc(-2, 0, 4, 140, "#333")}${ci(0, 150, 16, "#fff3c4", K)}<circle cx="0" cy="150" r="150" fill="url(#glw)" opacity=".7" style="mix-blend-mode:screen"/></g>`,
    trunk: (x) => `<g transform="translate(${x} ${dy})">${rc(-80, -90, 160, 90, "#7a4b27", K)}${rc(-80, -110, 160, 30, "#8a5a2b", K)}${rc(-10, -90, 20, 24, "#ffd23f", K)}</g>`,
    tunnellights: (x) => [0, 1, 2, 3, 4].map((i) => `<g transform="translate(${-200 + i * 260} 0)">${rc(-40, 160, 80, 10, "#fff3c4", K)}<rect x="-80" y="165" width="160" height="40" fill="#fff3c4" opacity=".25" style="mix-blend-mode:screen"/></g>`).join(""),
    porthole: (x) => `<g transform="translate(${x} 0)">${ci(0, 340, 100, "#0a1030", 'stroke="#aab6c6" stroke-width="16"')}${[0, 1, 2, 3, 4, 5, 6].map((i) => ci(-50 + (i * 37) % 100, 300 + (i * 23) % 80, 2, "#fff")).join("")}${ci(40, 380, 26, "#3b82f6")}</g>`,
    lanterns: (x) => [0, 1, 2].map((i) => `<g transform="translate(${x - 200 + i * 200} 0)">${rc(-2, 0, 4, 160 + (i % 2) * 40, "#333")}${rc(-18, 160 + (i % 2) * 40, 36, 50, "#ffb347", K)}<circle cx="0" cy="${186 + (i % 2) * 40}" r="120" fill="url(#glw)" opacity=".6" style="mix-blend-mode:screen"/></g>`).join(""),
    arches: (x) => [0, 1, 2].map((i) => `<g transform="translate(${x - 260 + i * 260} ${dy})">${pa("M-80 0 L-80 -280 Q0 -400 80 -280 L80 0 L50 0 L50 -270 Q0 -350 -50 -270 L-50 0Z", "#7a6a8e", K)}</g>`).join(""),
  };
  function d5(x, y) { return D.star5(x, y, 22, "#fff"); }
  // arcade machines
  IN.cabinets = (x) => [0, 1, 2, 3].map((i) => `<g transform="translate(${x - 270 + i * 180} ${dy})">${pa("M-56 0 L-56 -280 L-40 -330 L40 -330 L56 -280 L56 0Z", ["#7a3aa8", "#2f6bd6", "#d9457a", "#2a9d8f"][i], K)}${rc(-40, -280, 80, 70, "#14182a", K)}${rc(-34, -274, 68, 58, ["#33f5ff", "#ff7bf5", "#ffe97a", "#7cff9e"][i], 'opacity=".85"')}${rc(-40, -190, 80, 40, "#222", K)}${ci(-18, -170, 8, "#f87171")}${ci(10, -170, 6, "#fbbf24")}${ci(26, -170, 6, "#4ade80")}<rect x="-90" y="-260" width="180" height="270" fill="${["#33f5ff", "#ff7bf5", "#ffe97a", "#7cff9e"][i]}" opacity=".08" style="mix-blend-mode:screen"/></g>`).join("");
  // wall items sit on the wall layer, furniture sits on the floor line
  const WALL = new Set(["window", "roundwindow", "frame", "poster", "clock", "kcabinets", "mirror", "chalkboard", "bigscreen", "sign", "cross", "frames", "chandelier", "panel", "spotlights", "foam", "screen", "tools", "pipes", "bulb", "tunnellights", "porthole", "lanterns", "neonlight"]);
  const SKIP = new Set(["rug"]);

  // ------------------------------------------------------------------ the builder
  A.makeLocation = function (parent, id, tod) {
    const L = LOCS[id] || LOCS.meadow, g = el("g", {}, parent), layers = [], fg = [], anim = [];
    const sky = A.skyOf(L, tod), uid = id + "_" + tod;
    const defs = el("defs", {}, g);
    defs.innerHTML = `<linearGradient id="sky_${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset=".6" stop-color="${sky[1]}"/><stop offset="1" stop-color="${sky[2]}"/></linearGradient>
      <linearGradient id="fog_${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset=".42" stop-color="${sky[1]}" stop-opacity="0"/><stop offset=".72" stop-color="${sky[1]}" stop-opacity=".55"/><stop offset="1" stop-color="${sky[1]}" stop-opacity=".1"/></linearGradient>`;
    const lay = (f, html, into) => { const e = el("g", {}, g); e.innerHTML = html; (into || layers).push({ el: e, f }); return e; };
    const lamps = A.lightFor(L, tod).lamps;
    el("rect", { x: -500, y: -500, width: 1720, height: 2400, fill: `url(#sky_${uid})` }, g);
    if (L.o) {
      // sky things
      if (tod === "night" || L.far === "space") {
        let s = ""; for (let i = 0; i < 70; i++) s += ci(rnd(i) * 720, rnd(i + 5) * 600, 1.3 + rnd(i + 2) * 2.2, "#fff", `opacity="${0.5 + rnd(i + 8) * 0.5}"`);
        const st = lay(0.02, s + (L.far === "space" ? "" : ci(560, 180, 54, "#fff6c9") + ci(582, 166, 48, sky[0])));
        anim.push((t) => st.setAttribute("opacity", 0.85 + 0.15 * Math.sin(t * 3)));
      } else if (!L.dark && tod === "sunset") {
        lay(0.02, ci(150, 700, 110, "#ffe9a0", 'opacity=".9"') + ci(150, 700, 190, "#ff9d5c", 'opacity=".28"'));
      } else if (!L.dark && tod !== "storm") {
        lay(0.02, ci(580, 170, 58, "#ffe66b") + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => rc(-8, -112, 16, 34, "#ffe66b", `rx="8" transform="translate(580 170) rotate(${i * 30})"`)).join(""));
      }
      if (!L.dark || L.far === "clouds") {
        const cl = lay(0.05, (tod === "storm" ? [[40, 220, "#556070"], [330, 160, "#4a5566"], [600, 260, "#5d6878"]] : [[80, 230, "#fff"], [420, 300, "#fff"], [640, 170, "#fff"]]).map(([x, y, c]) => `<g opacity=".95">${ci(x, y, 46, c)}${ci(x + 50, y - 14, 56, c)}${ci(x + 104, y, 44, c)}${ci(x + 50, y + 14, 50, c)}</g>`).join(""));
        anim.push((t) => cl.setAttribute("transform", `translate(${(t * 6) % 40} 0)`));
      }
      const far = FAR[L.far] || FAR.none;
      lay(0.18, far(tod));
      el("rect", { x: -500, y: 0, width: 1720, height: 1000, fill: `url(#fog_${uid})` }, g);
      lay(0.45, (MID[L.mid] || (() => ""))(tod));
      const gr = lay(1, `<defs><linearGradient id="gr_road_${isDark(tod) ? 1 : 0}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${isDark(tod) ? "#3a3c52" : "#5b6070"}"/><stop offset="1" stop-color="${isDark(tod) ? "#262838" : "#3b3f4c"}"/></linearGradient><linearGradient id="gr_grass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fd45a"/><stop offset="1" stop-color="#3f9c3a"/></linearGradient></defs>` + (GROUND[L.gr] || GROUND.pave)(tod));
      // things standing on the ground
      let ds = "";
      for (const d of L.deco || []) {
        if (d === "lamps") for (let i = 0; i < 6; i++) ds += D.lamp(-260 + i * 260, 905, tod, lamps);
        else if (d === "lamp1") ds += D.lamp(420, 905, tod, lamps, 1.2);
        else if (d === "cars") ds += D.car(-120, 1008, "#e8531f", 0.8) + D.car(900, 1030, "#2f6bd6", 0.9);
        else if (d === "bench") ds += D.bench(120, 960) + D.bench(700, 960);
        else if (d === "bins") ds += D.bin(40, 960) + D.bin(740, 970);
        else if (d === "trees1") ds += D.tree(-120, 930, 0.9) + D.tree(820, 930, 1);
        else if (d === "fence") ds += D.fence(-200, 940) + D.fence(560, 940);
        else if (d === "flowers") for (let i = 0; i < 16; i++) ds += D.flower(-300 + i * 90 + rnd(i) * 30, 1030 + (i % 3) * 50, POP[i % POP.length]);
        else if (d === "rocks") ds += D.rock(-60, 1000, 0.9) + D.rock(780, 1030, 1.2);
        else if (d === "umbrella") ds += D.umbrella(100, 1000) + D.umbrella(680, 1040);
        else if (d === "cones") ds += D.cone(120, 960) + D.cone(600, 975);
        else if (d === "crates") ds += D.crate(60, 960, 1.1) + D.crate(160, 960, 0.9, "#b98a4d");
        else if (d === "tables") ds += D.table(120, 975) + D.table(620, 975);
        else if (d === "balloons") ds += [0, 1, 2, 3, 4].map((i) => `<g transform="translate(${60 + i * 36} 900)"><path d="M0 0 Q${i * 4 - 8} -80 0 -150" stroke="#777" stroke-width="3" fill="none"/>${el2(0, -180, 26, 34, ["#ff4f6b", "#ffd23f", "#4fb8ff", "#7bff6b", "#c44ce0"][i])}</g>`).join("");
        else if (d === "palm1") ds += D.palm(780, 960, 1.1);
        else if (d === "pods") for (let i = 0; i < 3; i++) { const p = lay(0.6, `<g>${el2(0, 0, 70, 26, "#e7d7ff", K)}${pa("M-30 -4 Q0 -50 30 -4Z", "#6ad5ff", K)}</g>`); anim.push((t) => p.setAttribute("transform", `translate(${(((t * (30 + i * 12) + i * 330) % 1400) - 340)} ${300 + i * 80})`)); }
        else if (d === "neon") ds += `<g>${rc(60, 620, 100, 40, "#ff3df2", 'rx="12" opacity=".9"')}${tx(110, 650, 28, "OPEN", "#150b30")}${rc(560, 700, 120, 40, "#33f5ff", 'rx="12" opacity=".9"')}${tx(620, 730, 28, "24H", "#150b30")}</g>`;
        else if (d === "orbs") for (let i = 0; i < 8; i++) { const o = lay(0.7, ci(0, 0, 8 + (i % 3) * 4, ["#7cf9ff", "#ff7bf5", "#ffe97a"][i % 3], 'opacity=".85"') + ci(0, 0, 26, ["#7cf9ff", "#ff7bf5", "#ffe97a"][i % 3], 'opacity=".18"')); anim.push((t) => o.setAttribute("transform", `translate(${-200 + i * 160 + Math.sin(t * 0.7 + i) * 30} ${560 + (i % 4) * 90 + Math.sin(t * 1.1 + i * 2) * 26})`)); }
        else if (d === "torches") for (let i = 0; i < 3; i++) { const x = 60 + i * 300; ds += rc(x - 4, 660, 8, 120, "#5a3a22") + `<g id="fl_${uid}_${i}">${pa(`M${x} 620 Q${x + 26} 650 ${x} 676 Q${x - 26} 650 ${x} 620Z`, "#ff9d1a")}${pa(`M${x} 640 Q${x + 12} 656 ${x} 672 Q${x - 12} 656 ${x} 640Z`, "#ffe27a")}</g><circle cx="${x}" cy="650" r="90" fill="url(#glw)" opacity=".5" style="mix-blend-mode:screen"/>`; }
      }
      if (L.light === "fire") ds += `<g>${[0, 1, 2].map((i) => pa(`M${340 + (i - 1) * 16} 930 L${346 + (i - 1) * 16} 900 L${352 + (i - 1) * 16} 930Z`, "#7a4b27")).join("")}<g id="fire_${uid}">${pa("M340 930 Q372 880 340 826 Q308 880 340 930Z", "#ff7a1a")}${pa("M340 930 Q358 896 340 862 Q322 896 340 930Z", "#ffd23f")}</g><circle cx="340" cy="880" r="170" fill="url(#glw)" opacity=".7" style="mix-blend-mode:screen"/></g>`;
      if (ds) lay(0.9, ds);
      const fire = g.querySelector(`#fire_${uid}`);
      if (fire) anim.push((t) => fire.setAttribute("transform", `translate(340 930) scale(${1 + Math.sin(t * 14) * 0.06} ${1 + Math.sin(t * 11 + 1) * 0.1}) translate(-340 -930)`));
      if (L.mid === "funfair") { const w = lay(0.45, `<g transform="translate(260 520)">${[0, 1, 2, 3].map((i) => `<path d="M${Math.cos(i * 0.785) * 230} ${Math.sin(i * 0.785) * 230} L${-Math.cos(i * 0.785) * 230} ${-Math.sin(i * 0.785) * 230}" stroke="#fff" stroke-width="4" opacity=".0"/>`).join("")}</g>`); void w; }
      if (L.light === "neon" || L.mid === "cyber" || L.mid === "future") { const n = lay(0.45, rc(-300, 300, 1400, 600, L.mid === "cyber" ? "#ff3df2" : "#6ad5ff", 'opacity=".06" style="mix-blend-mode:screen"')); anim.push((t) => n.setAttribute("opacity", 0.7 + 0.3 * Math.sin(t * 9) * Math.sin(t * 2.3))); }
      if (tod === "storm" || L.amb === "rain") {
        const rain = el("g", { opacity: ".7" }, g); const drops = [];
        for (let i = 0; i < 70; i++) drops.push(el("path", { d: "M0 0 L-8 26", stroke: "#cfe3ff", "stroke-width": 2.5, "stroke-linecap": "round" }, rain));
        const flash = el("rect", { x: -500, y: -500, width: 1720, height: 2400, fill: "#fff", opacity: 0 }, g);
        anim.push((t) => { drops.forEach((d, i) => { const y = ((t * 900 + i * 53) % 1380) - 50, x = (i * 37 + t * -140) % 780; d.setAttribute("transform", `translate(${x < 0 ? x + 780 : x} ${y})`); }); const ph = (t * 0.35) % 1; flash.setAttribute("opacity", tod === "storm" && ph < 0.04 ? 0.55 * (1 - ph / 0.04) : 0); });
      }
    } else {
      // inside: wall, floor, things along the wall and on the floor
      const wall = L.wall || ["#f6dfb8", "#f1d5a4"];
      lay(0.1, `<defs><linearGradient id="gr_wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c98f55"/><stop offset="1" stop-color="#a06a38"/></linearGradient></defs>` + rc(-500, -200, 1800, 1100, wall[0]) + [...Array(30)].map((_, i) => rc(-500 + i * 60, -200, 28, 1100, wall[1], 'opacity=".6"')).join("") + rc(-500, 840, 1800, 60, "#000", 'opacity=".12"') + rc(-500, 880, 1800, 24, "#fff", 'opacity=".55"'));
      const items = (L.deco || []).filter((d) => !SKIP.has(d));
      const wallItems = items.filter((d) => WALL.has(d)), floorItems = items.filter((d) => !WALL.has(d));
      const spread = (list, x0, x1) => list.map((d, i) => ({ d, x: list.length === 1 ? (x0 + x1) / 2 : x0 + ((x1 - x0) * (i + 0.5)) / list.length + (rnd(i + d.length) - 0.5) * 30 }));
      lay(0.28, spread(wallItems, -60, 800).map(({ d, x }) => (IN[d] ? IN[d](x, tod) : "")).join(""));
      lay(1, (FLOOR[L.floor] || FLOOR.wood)());
      if ((L.deco || []).includes("rug")) lay(1, IN.rug(360));
      lay(0.7, spread(floorItems, -120, 840).map(({ d, x }) => (IN[d] ? IN[d](x, tod) : "")).join(""));
      if (L.light === "neon" || L.light === "screen") { const n = lay(0.3, rc(-300, 0, 1400, 900, L.light === "screen" ? "#4f7bff" : "#7a5aff", 'opacity=".07" style="mix-blend-mode:screen"')); anim.push((t) => n.setAttribute("opacity", 0.75 + 0.25 * Math.sin(t * 7 + 1))); }
    }
    // things in front of the characters (they move faster than everything else, which sells the depth)
    const fgHtml = L.o
      ? `<g transform="translate(-60 1360)">${[0, 1, 2, 3, 4, 5].map((i) => pa(`M${i * 26} 0 Q${i * 26 + 12} ${-90 - (i % 3) * 30} ${i * 26 + 36} 0Z`, "#1d5a2f", 'opacity=".9"')).join("")}</g><g transform="translate(700 1380)">${[0, 1, 2, 3, 4].map((i) => pa(`M${i * 28} 0 Q${i * 28 + 16} ${-110 - (i % 2) * 40} ${i * 28 + 40} 0Z`, "#1d5a2f", 'opacity=".9"')).join("")}</g>`
      : `<g transform="translate(-30 1330)">${pa("M0 0 Q-20 -120 40 -200 Q80 -120 100 0Z", "#1f2a1f", 'opacity=".92"')}${pa("M30 0 Q40 -160 110 -230 Q130 -120 130 0Z", "#26332a", 'opacity=".92"')}</g><g transform="translate(720 1350)">${rc(0, -160, 120, 160, "#1c1a26", 'opacity=".9" rx="14"')}</g>`;
    const fgG = el("g", {}, g); fgG.innerHTML = fgHtml; fg.push({ el: fgG, f: 1.35 });
    // soft light glow definition shared by lamps and windows
    const gd = el("defs", {}, g); gd.innerHTML = '<radialGradient id="glw"><stop offset="0" stop-color="#fff6a8"/><stop offset=".45" stop-color="#ffd54a" stop-opacity=".55"/><stop offset="1" stop-color="#ffd54a" stop-opacity="0"/></radialGradient>';
    return { g, id, tod, L, layers, fg, tick: (t) => anim.forEach((f) => f(t)) };
  };
})();
