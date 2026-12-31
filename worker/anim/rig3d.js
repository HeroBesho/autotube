// Blocky 3D look ("Roblox animation"): every thing is a box built from CSS 3D faces, moved by code one exact frame at a time.
(function () {
  const A = window.AN, { clamp, lerp, ease, seg, rnd } = A;
  const X3 = (u) => (u - 50) * 3.6, Z3 = (l) => 50 - l * 170, YK = 1.35;
  let world, M, ao = {}, po = {}, pool = {}, skyEl;
  const hex2 = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const shade = (c, f) => { const [r, g, b] = hex2(c).map((v) => Math.max(0, Math.min(255, Math.round(v * f)))); return `rgb(${r},${g},${b})`; };
  function G(parent) { const d = document.createElement("div"); d.className = "g"; (parent || world).appendChild(d); return d; }
  function B(parent, w, h, d, col, o = {}) {
    const g = G(parent), F = {};
    const faces = { front: [w, h, `translateZ(${d / 2}px)`, 1.0], back: [w, h, `rotateY(180deg) translateZ(${d / 2}px)`, 0.7], right: [d, h, `rotateY(90deg) translateZ(${w / 2}px)`, 0.86], left: [d, h, `rotateY(-90deg) translateZ(${w / 2}px)`, 0.76], top: [w, d, `rotateX(90deg) translateZ(${h / 2}px)`, 1.14], bottom: [w, d, `rotateX(-90deg) translateZ(${h / 2}px)`, 0.5] };
    for (const k in faces) { const [fw, fh, tr, sh] = faces[k]; const f = document.createElement("div"); f.className = "f"; f.style.cssText = `width:${fw}px;height:${fh}px;left:${-fw / 2}px;top:${-fh / 2}px;transform:${tr};background:${shade(col, sh)}`; if (o.noLines) f.style.boxShadow = "none"; g.appendChild(f); F[k] = f; }
    g.faces = F; return g;
  }
  const T = (el, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => { el.style.transform = `translate3d(${x}px,${y}px,${z}px) rotateY(${ry}deg) rotateX(${rx}deg) rotateZ(${rz}deg) scale3d(${s},${s},${s})`; };
  const windows = (box, base, win, cw = 22, ch = 30) => { const f = box.faces.front; f.style.background = `linear-gradient(180deg, ${base} 0 8px, transparent 8px ${ch - 6}px, ${base} ${ch - 6}px ${ch}px) 0 0/${cw}px ${ch}px, linear-gradient(90deg, ${base} 0 7px, ${win} 7px ${cw - 3}px, ${base} ${cw - 3}px ${cw}px) 0 0/${cw}px ${ch}px`; };
  const planeDiv = (w, d, x, z, bg, y = 0) => { const p = document.createElement("div"); p.className = "f"; p.style.cssText = `width:${w}px;height:${d}px;left:${-w / 2}px;top:${-d / 2}px;transform:translate3d(${x}px,${y}px,${z}px) rotateX(90deg);backface-visibility:visible;box-shadow:none;background:${bg}`; world.appendChild(p); return p; };

  const shadowDiv = (parent, w, d, op = 0.5) => { const e = document.createElement("div"); e.className = "f"; e.style.cssText = `width:${w}px;height:${d}px;left:${-w / 2}px;top:${-d / 2}px;transform:translate3d(0,-0.6px,0) rotateX(90deg);backface-visibility:visible;box-shadow:none;border-radius:50%;background:radial-gradient(closest-side,rgba(10,10,30,${op}),rgba(10,10,30,${op * 0.45}) 60%,rgba(10,10,30,0))`; parent.appendChild(e); return e; };
  const SHW3 = { tree: 100, house: 230, ladder: 56, sign: 64, balloons: 50, disco: 80, chest: 90, pc: 110, computer: 90, server: 70, router: 84, globe: 64, phone: 46, bulb: 44, gear: 70, rocket: 46, book: 90, chip: 64, lock: 60, folder: 86 };

  // ---------------------------------------------------------------- backdrops
  function backdrop(setting) {
    const sky = document.getElementById("scenewrap");
    const SK = { meadow: "linear-gradient(#3da5f4 0%,#8fd0ff 48%,#d9f1ff 62%)", town: "linear-gradient(#5db6ff 0%,#a8dcff 50%,#e6f6ff 62%)", night: "linear-gradient(#070b24 0%,#161e52 55%,#33306b 64%)", room: "linear-gradient(#f4dcae,#e8c58f)" };
    sky.style.background = SK[setting] || SK.meadow;
    const night = setting === "night";
    document.getElementById("sunb").style.display = setting === "meadow" || setting === "town" ? "" : "none";
    document.getElementById("moon").style.display = night ? "" : "none";
    document.querySelectorAll(".cl").forEach((c) => (c.style.display = night || setting === "room" ? "none" : ""));
    document.getElementById("stars").style.display = night ? "" : "none";
    const gb = setting === "meadow" ? "radial-gradient(circle,rgba(255,255,255,.22) 0 3.2px,transparent 3.6px) 0 0/54px 54px,#4fbf4f" : setting === "room" ? "repeating-linear-gradient(90deg,rgba(0,0,0,.18) 0 3px,transparent 3px 90px),#b9824a" : night ? "#3b3f58" : "#5a5f70";
    planeDiv(3200, 2400, 0, -300, gb, 0.2);
    if (setting === "town" || night) {
      planeDiv(3200, 90, 0, -60, night ? "#6a6e84" : "#d4d4de", -0.2);
      planeDiv(3200, 200, 0, 60, "#3b3f4c", -0.3);
      for (let i = -14; i < 15; i++) { planeDiv(70, 10, i * 100, 60, "#f5f0c8", -0.5); }
      const COLS = night ? ["#2a3170", "#352a6b", "#2b3a6e", "#3a2a5a"] : ["#ff9aa2", "#ffd166", "#7ad3c1", "#9ab6ff", "#ffb877", "#c9a7ff"];
      for (let i = 0; i < 16; i++) { const w = 120 + rnd(i) * 70, h = 130 + rnd(i + 3) * 200, x = -780 + i * 100 + rnd(i + 9) * 20, z = -330 - rnd(i + 20) * 40; const b = B(world, w, h, 110, COLS[i % COLS.length]); T(b, x, -h / 2, z); windows(b, shade(COLS[i % COLS.length], 1), night ? (i % 3 ? "#ffd86b" : "#1b2150") : "#dff1ff", 24, 34); }
      for (let i = 0; i < 10; i++) { const x = -560 + i * 130; const p = B(world, 5, 100, 5, "#2b2b36"); T(p, x, -50, 20); const lamp = B(world, 14, 12, 14, night ? "#ffe9a0" : "#fff3c4", { noLines: 1 }); T(lamp, x, -104, 20); }
    } else if (setting === "meadow") {
      [[-420, -760, 520, 150, 260, "#3f9e4a"], [180, -800, 620, 190, 300, "#47ad53"], [-760, -700, 380, 120, 220, "#3a9444"], [620, -760, 460, 140, 240, "#3f9e4a"]].forEach(([x, z, w, h, d, c]) => { const b = B(world, w, h, d, c); T(b, x, -h / 2, z); });
    } else if (setting === "room") {
      const wall = B(world, 2000, 700, 10, "#f2d9a8"); T(wall, 0, -350, -200);
      const win = B(world, 150, 170, 6, "#9fd7ff"); T(win, -230, -330, -192); const fr = B(world, 190, 14, 8, "#8a5a2b"); T(fr, -230, -420, -190); const fr2 = B(world, 190, 14, 8, "#8a5a2b"); T(fr2, -230, -240, -190);
      const pic = B(world, 100, 70, 6, "#ffd23f"); T(pic, 160, -340, -192);
      const rug = B(world, 330, 2, 150, "#c0584a", { noLines: 1 }); T(rug, 0, -1, 10);
    }
  }

  // ---------------------------------------------------------------- people
  function person(a) {
    const root = G(); const sc = a.scale || (a.crowd ? 0.82 : 1);
    const legs = [0, 1].map((i) => { const g = G(root); T(g, (i ? 1 : -1) * 11.5, -46, 0); const l = B(g, 22.5, 46, 23, a.pants); T(l, 0, 23, 0); const sh = B(g, 23, 6, 27, "#3a2a1a"); T(sh, 0, 44, 2); return g; });
    const torso = B(root, 46, 46, 23, a.shirt); T(torso, 0, -69, 0);
    const arms = [0, 1].map((i) => { const g = G(root); T(g, (i ? 1 : -1) * 34.5, -92, 0); const m = B(g, 23, 32, 23, a.shirt); T(m, 0, 16, 0); const h = B(g, 23, 15, 23, a.skin); T(h, 0, 39.5, 0); return g; });
    const neck = G(root); T(neck, 0, -92, 0);
    const head = B(neck, 36, 36, 36, a.skin); T(head, 0, -18, 0);
    const eye = (x) => { const e = document.createElement("div"); e.style.cssText = `position:absolute;left:${18 + x - 2.5}px;top:11px;width:5px;height:9px;background:#1a1a1a;border-radius:2px`; head.faces.front.appendChild(e); return e; };
    const e1 = eye(-8), e2 = eye(8); const mouth = document.createElement("div"); head.faces.front.appendChild(mouth);
    [-10, 10].forEach((x) => { const c = document.createElement("div"); c.style.cssText = `position:absolute;left:${18 + x - 4}px;top:20px;width:8px;height:5px;background:rgba(255,120,140,.45);border-radius:3px`; head.faces.front.appendChild(c); });
    const hc = a.hairColor || "#4a2a12", style = a.hero ? "bald" : a.hair || "short";
    if (a.hero && M && M.face) { head.faces.front.innerHTML = ""; for (const k of ["front", "left", "right"]) head.faces[k].style.background = `url(${M.face}) center/cover no-repeat`; } // the side faces too, so the head is never a blank block when turned away
    if (style === "cap") { const c = B(neck, 40, 11, 40, hc); T(c, 0, -40, 0); const br = B(neck, 40, 3, 16, hc); T(br, 0, -35, 26); }
    else if (style === "beanie") { const c = B(neck, 40, 14, 40, hc); T(c, 0, -42, 0); const pom = B(neck, 9, 9, 9, "#fff"); T(pom, 0, -53, 0); const rim = B(neck, 41, 5, 41, "#fff"); T(rim, 0, -34, 0); }
    else if (style !== "bald") { const c = B(neck, 40, 10, 40, hc); T(c, 0, -40, 0); const bk = B(neck, 40, style === "long" ? 44 : 30, 10, hc); T(bk, 0, style === "long" ? -16 : -22, -17); if (style === "pony") { const pt = B(neck, 9, 28, 9, hc); T(pt, 15, -4, -24); const bw = B(neck, 11, 5, 11, "#ff4f9a"); T(bw, 15, -20, -24); } }
    shadowDiv(root, a.crowd ? 52 : 70, a.crowd ? 30 : 40, 0.5);
    let pup = null;
    if (a.hero && M && M.puppet) {
      // the person's own character: a flat standee that always faces the camera, with moving arms and head
      const P0 = M.puppet, bx = P0.box, kk = 128 / bx.h, ox = bx.x + bx.w / 2, oy = bx.y + bx.h;
      [...legs, torso, ...arms, neck].forEach((e) => (e.style.display = "none"));
      const pg = G(root);
      const ps = document.createElement("div"); ps.style.cssText = `position:absolute;left:0;top:0;width:0;height:0;transform-origin:0 0;transform:translate(${-ox * kk}px,${-oy * kk}px) scale(${kk})`; pg.appendChild(ps);
      const img = (src, l, t, w, hh, parent) => { const i = document.createElement("img"); i.src = src; i.style.cssText = `position:absolute;left:${l}px;top:${t}px;width:${w}px;height:${hh}px;max-width:none`; parent.appendChild(i); return i; };
      img(P0.body, 0, 0, P0.w, P0.h, ps);
      const limbs = P0.limbs.map((l) => { const at = document.createElement("div"); at.style.cssText = `position:absolute;left:${l.x}px;top:${l.y}px;width:0;height:0`; ps.appendChild(at); const rot = document.createElement("div"); rot.style.cssText = "position:absolute;left:0;top:0;width:0;height:0"; at.appendChild(rot); img(l.src, -l.r, -l.r, l.r * 2, l.r * 2, rot); return { rot, l }; });
      const at = document.createElement("div"); at.style.cssText = `position:absolute;left:${P0.neck.x}px;top:${P0.neck.y}px;width:0;height:0`; ps.appendChild(at); const hr = document.createElement("div"); hr.style.cssText = "position:absolute;left:0;top:0;width:0;height:0"; at.appendChild(hr); img(P0.head, -P0.neck.r, -P0.neck.r, P0.neck.r * 2, P0.neck.r * 2, hr);
      pup = { pg, limbs, hr };
    }
    const q = document.createElement("div"); q.className = "q"; q.style.opacity = 0; world.appendChild(q);
    const shovelH = B(arms[1], 5, 112, 5, "#a56f38"); T(shovelH, 0, 62, 0); const shovelB = B(arms[1], 22, 26, 3, "#cfd8e3"); T(shovelB, 0, 128, 0); shovelH.style.display = shovelB.style.display = "none";
    return { pup, root, legs, arms, neck, head, mouth, e1, e2, q, shovelH, shovelB, a, sc, ry: 0, lastT: -9, tgt: 0, chT: -9, prev: 0 };
  }
  function setMouth(p, m, smile = 1) {
    const s = p.mouth.style;
    if (m < 0.08) s.cssText = smile >= 0 ? `position:absolute;left:10px;top:22px;width:16px;height:6px;border-bottom:3px solid #1a1a1a;border-radius:0 0 14px 14px` : `position:absolute;left:10px;top:26px;width:16px;height:6px;border-top:3px solid #1a1a1a;border-radius:14px 14px 0 0`;
    else s.cssText = `position:absolute;left:${18 - 8 - m * 2}px;top:21px;width:${16 + m * 4}px;height:${5 + m * 11}px;background:#7a1f2b;border:3px solid #1a1a1a;border-radius:3px 3px 12px 12px`;
  }

  // ---------------------------------------------------------------- props
  function foodCells(kind, o) {
    const cells = [];
    const COL = kind === "cake" ? [["#e8b27a", "#fff1f3"], ["#f7d6a8", "#ffd1dc"]] : kind === "pizza" ? [["#e8a317", "#ffd45a"], ["#e8a317", "#e8483a"]] : [["#d89a1e", "#f7d46a"], ["#e8ae2a", "#f7d46a"]];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const c = G(o.g); T(c, (i - 1.5) * 15, 0, (j - 1.5) * 15); const k = COL[(i + j) % 2]; B(c, 14.5, kind === "pizza" ? 5 : 12, 14.5, k[0]); const top = B(c, 14.5, 3, 14.5, kind === "pizza" && (i * 3 + j) % 5 === 0 ? "#c0392b" : k[1]); T(top, 0, kind === "pizza" ? -3 : -7, 0); cells.push(c); }
    return cells;
  }
  function buildProp(p) {
    const g = G(), o = { g, p };
    if (SHW3[p.kind]) shadowDiv(g, SHW3[p.kind], SHW3[p.kind] * 0.5, 0.42);
    if (p.kind === "tree") { const tr = B(g, 38, 190, 38, "#8a5a2b"); T(tr, 0, -95, 0); [[0, -226, 0, 150, 64, 150, "#2e9f45"], [0, -276, 0, 112, 48, 112, "#3bb352"], [0, -310, 0, 68, 30, 68, "#4cd066"], [-70, -216, 10, 64, 52, 64, "#37b04e"], [72, -210, -6, 70, 50, 64, "#37b04e"], [2, -214, 60, 80, 50, 50, "#34a84b"]].forEach(([x, y, z, w, h, d, c]) => { const b = B(g, w, h, d, c); T(b, x, y, z); }); [[-40, -250, 76], [30, -226, 78], [60, -260, 40], [-60, -210, 48], [0, -296, 35]].forEach(([x, y, z]) => { const b = B(g, 10, 10, 10, "#e83f4a"); T(b, x, y, z); }); }
    else if (p.kind === "house") { const col = p.color || "#ffd8a8"; const b = B(g, 200, 140, 130, col); T(b, 0, -70, 0); [[210, 22, 160], [170, 22, 122], [130, 22, 84], [90, 22, 46]].forEach(([w, h, d], i) => { const r = B(g, w, h, d, "#c8553d"); T(r, 0, -151 - i * 22, 0); }); const door = B(g, 36, 70, 4, "#8a5a2b"); T(door, 0, -35, 66); [-62, 62].forEach((x) => { const w = B(g, 38, 38, 4, "#9fd7ff"); T(w, x, -88, 66); }); const ch = B(g, 22, 50, 22, "#9a4a32"); T(ch, 62, -200, -10); }
    else if (p.kind === "ladder") { const hh = (p.h || 150) * YK + 40; o.hh = hh; const mk = (x) => { const r = B(g, 7, hh, 7, "#c98f55"); T(r, x, -hh / 2, 0); }; mk(-20); mk(20); for (let y = 18; y < hh; y += 24) { const r = B(g, 40, 6, 6, "#a96f38"); T(r, 0, -y, 0); } }
    else if (p.kind === "chest") {
      const ch = G(g); o.ch = ch; const body = B(ch, 66, 36, 42, "#9a5b22"); T(body, 0, -18, 0); [-20, 20].forEach((x) => { const b = B(ch, 8, 37, 44, "#e0b13a"); T(b, x, -18, 0); }); const band = B(ch, 67, 6, 43, "#e0b13a"); T(band, 0, -30, 0); const lock = B(ch, 11, 13, 3, "#ffd23f"); T(lock, 0, -30, 22); o.inside = B(ch, 58, 3, 34, "#ffe98a", { noLines: 1 }); T(o.inside, 0, -35, 0);
      const lid = G(ch); o.lid = lid; const lb = B(lid, 66, 14, 42, "#b36a28"); T(lb, 0, -7, 21); [-20, 20].forEach((x) => { const b = B(lid, 8, 15, 44, "#e0b13a"); T(b, x, -7, 21); }); const lk = B(lid, 11, 10, 3, "#ffd23f"); T(lk, 0, -5, 43);
      o.glow = B(g, 90, 90, 90, "#ffe36a", { noLines: 1 }); o.glow.style.opacity = 0;
    }
    else if (p.kind === "hole") { o.pit = B(g, 70, 1, 70, "#2b190d", { noLines: 1 }); o.rim = B(g, 78, 1, 78, "#7a4b27", { noLines: 1 }); o.x1 = B(g, 52, 1, 9, "#c0262d", { noLines: 1 }); o.x2 = B(g, 52, 1, 9, "#c0262d", { noLines: 1 }); o.mounds = [[34, 16, 30, "#8a5a2b"], [22, 12, 22, "#9a6a38"], [18, 9, 18, "#7a4b27"]].map(([w, h, d, c]) => B(g, w, h, d, c)); }
    else if (p.kind === "food") { o.cells = foodCells(p.food || "pie", o); o.order = o.cells.map((c, i) => i).sort((a, b) => (Math.floor(a / 4) + (a % 4) * 0.01) - (Math.floor(b / 4) + (b % 4) * 0.01)); }
    else if (p.kind === "disco") { const pole = B(g, 4, 210, 4, "#555"); T(pole, 0, -300, 0); o.ball = G(g); T(o.ball, 0, -190, 0); const bb = B(o.ball, 40, 40, 40, "#c9d2e6"); void bb; for (let i = 0; i < 10; i++) { const c = B(o.ball, 8, 8, 8, ["#fff", "#9fd7ff", "#ffd1f0", "#e6e6ff"][i % 4], { noLines: 1 }); T(c, (rnd(i) - 0.5) * 36, (rnd(i + 3) - 0.5) * 36, 21); } o.beams = [0, 1, 2, 3, 4].map((i) => { const b = B(g, 26, 190, 26, ["#ff4fd8", "#4fd8ff", "#ffe14f", "#7bff6b", "#ff8a4f"][i], { noLines: 1 }); b.style.opacity = 0; return b; }); o.tiles = []; for (let i = 0; i < 7; i++) for (let j = 0; j < 2; j++) { const t = B(g, 40, 1.5, 40, "#fff", { noLines: 1 }); T(t, (i - 3) * 42, -1, (j - 0.5) * 44); o.tiles.push(t); } }
    else if (p.kind === "balloons") { o.bl = ["#ff4f6b", "#ffd23f", "#4fb8ff", "#7bff6b", "#c44ce0"].map((c, i) => { const b = G(g); const s = B(b, 1.5, 60, 1.5, "#888"); T(s, 0, -30, 0); const bb = B(b, 22, 28, 22, c); T(bb, 0, -74, 0); return b; }); }
    else if (p.kind === "sign") { const st = B(g, 6, 70, 6, "#8a5a2b"); T(st, 0, -35, 0); const bd = B(g, 90, 44, 6, "#d8a35b"); T(bd, 0, -90, 0); const t = document.createElement("div"); t.style.cssText = "position:absolute;left:0;top:0;width:90px;height:44px;display:flex;align-items:center;justify-content:center;font:800 13px sans-serif;color:#3a2314;text-align:center"; t.textContent = String(p.text || "").slice(0, 16); bd.faces.front.appendChild(t); }
    else if (p.kind === "cable") {
      const L = Math.max(40, X3(p.x2 ?? p.x + 30) - X3(p.x)); o.L = L;
      const tr = B(g, L + 14, 6, 34, "#6b4423"); T(tr, L / 2, -2, 0); const cb = B(g, L, 11, 11, p.color || "#38bdf8"); T(cb, L / 2, -9, 0);
      o.pulses = []; for (let i = 0; i < 5; i++) { const q = B(g, 15, 14, 14, "#fff7a8"); o.pulses.push(q); }
    } else if (A.ICON_KINDS.includes(p.kind)) {
      const card = G(g); o.card = card; const face = document.createElement("div"); face.style.cssText = "position:absolute;left:-110px;top:-240px;width:220px;height:260px;transform:scale(0.62);transform-origin:110px 240px;"; card.appendChild(face); o.face = face;
    }
    else if (p.kind === "shovel") { const hnd = B(g, 5, 110, 5, "#a56f38"); T(hnd, 0, -3, 0, 90); const bl = B(g, 22, 3, 26, "#cfd8e3"); T(bl, -62, -3, 0); }
    return o;
  }

  // ---------------------------------------------------------------- scene
  A.init3d = function (story) {
    M = A.build(story); world = document.getElementById("world"); world.innerHTML = ""; ao = {}; po = {};
    backdrop(story.setting || "meadow");
    for (const p of M.props) { if (p.kind === "ladder" && p.each === "crowd") { p.copies = []; for (const a of M.actors.filter((q) => q.crowd)) p.copies.push({ a, o: buildProp(p) }); po[p.id] = { g: G(), p, copies: p.copies }; } else po[p.id] = buildProp(p); }
    for (const a of M.actors) ao[a.id] = person(a);
    const mk = (n, f) => Array.from({ length: n }, (_, i) => f(i));
    pool.dirt = mk(36, (i) => { const b = B(world, 6 + rnd(i) * 4, 6 + rnd(i) * 4, 6 + rnd(i) * 4, i % 2 ? "#8a5a2b" : "#6b4423"); b.style.display = "none"; return b; });
    pool.crumb = mk(30, () => { const b = B(world, 4, 4, 4, "#e9a317"); b.style.display = "none"; return b; });
    pool.spark = mk(26, (i) => { const b = B(world, 6, 6, 6, i % 3 ? "#fff7a8" : "#ffd23f", { noLines: 1 }); b.style.display = "none"; return b; });
    pool.conf = mk(50, (i) => { const b = B(world, 8, 4, 1, ["#ff4f9a", "#ffd23f", "#3fd0ff", "#7bff6b", "#fff"][i % 5], { noLines: 1 }); b.style.display = "none"; return b; });
    if (window.OV) window.OV.init(M);
    return M;
  };

  const FW = (ry) => [Math.sin((ry * Math.PI) / 180), Math.cos((ry * Math.PI) / 180)];
  A.render3d = function (tReal) {
    const t = A.visT(M, tReal); // a freeze frame holds the picture
    M.t = t; const st = A.stateAt(M, t);
    const zoomK = 2.0, z = st.cam.zoom * zoomK, fx = X3(st.cam.focus);
    const ry = -20 + st.cam.yaw * 1.5;
    world.style.transform = `translate3d(0,0,-560px) scale3d(${z},${z},${z}) rotateX(${(-17 + (1 - (st.cam.tilt || 1)) * 40).toFixed(2)}deg) rotateY(${ry}deg) translate3d(${-fx}px,${-(880 - (st.cam.fy || 880)) * 0.5}px,0)`;
    { const sc = document.getElementById("scene"), os = 1 + Math.min(0.28, Math.abs(st.cam.roll) * 0.014 + (Math.abs(st.cam.shx) + Math.abs(st.cam.shy)) * 0.0035); sc.style.transform = `translate(${st.cam.shx.toFixed(1)}px,${st.cam.shy.toFixed(1)}px) rotate(${st.cam.roll.toFixed(2)}deg) scale(${os.toFixed(3)})`; sc.style.filter = st.cam.blur > 0.4 ? `blur(${(st.cam.blur * 0.6).toFixed(1)}px)` : ""; }
    document.querySelectorAll(".cl").forEach((c, i) => { c.style.left = (((t * (10 + i * 6) + i * 300) % 1000) - 250) + "px"; });
    const bb = (p, x, y, zz, yaw) => { T(p, x, y, zz, 0, -ry - 0 * yaw, 0); p.style.transform = `translate3d(${x}px,${y}px,${zz}px) rotateY(${-ry}deg) rotateX(17deg) translate(-50%,-50%)`; };
    // ---- actors
    const hands = {};
    const climbers = {};
    for (const s of st.actors) for (const c of s.a.acts) if (c.type === "climb" && c.t0 <= t && t < c.t1 + 0.3) climbers[s.id] = c;
    for (const s of st.actors) {
      const o = ao[s.id], P = s.pose, a = s.a, sc = o.sc;
      const climbing = climbers[s.id];
      let x = X3(s.x), zz = Z3(s.z);
      if (climbing) { const lad = M.props.find((q) => q.id === climbing.prop); if (lad) { if (lad.each !== "crowd") x = X3(lad.x); zz = Z3(lad.z) + 14; } }
      let tgt = s.camera || climbing ? 0 : s.away ? 180 : s.facing > 0 ? 90 : -90;
      if (Math.abs(t - o.lastT) > 0.25) { o.ry = tgt; o.prev = tgt; o.tgt = tgt; o.chT = -9; }
      if (tgt !== o.tgt) { o.prev = o.ry; o.tgt = tgt; o.chT = t; }
      if (t >= o.chT) { let d = ((o.tgt - o.prev + 540) % 360) - 180; o.ry = o.prev + d * ease(seg(t, o.chT, o.chT + 0.25)); }
      o.lastT = t;
      const yy = -(s.y * YK) - P.hop - P.bob + P.crouch * 34;
      o.root.style.transform = `translate3d(${x}px,${yy}px,${zz}px) rotateY(${o.ry}deg) rotateX(${-P.spin + P.lean * 0.5}deg) scale3d(${sc},${sc},${sc})`;
      o.legs[0].style.transform = `translate3d(-11.5px,-46px,0) rotateX(${P.legL}deg)`; o.legs[1].style.transform = `translate3d(11.5px,-46px,0) rotateX(${P.legR}deg)`;
      let aR = P.armR, aL = P.armL;
      if (P.reach) { const f = P.reach.x * 0.33, dn = (P.reach.y + 228) * 0.33; aR = aL = (Math.atan2(f, dn) * 180) / Math.PI; }
      if (P.hold === "shovel") { if (P.shovelPhi < 0) aR = 135; }
      o.arms[1].style.transform = `translate3d(34.5px,-92px,0) rotateX(${aR}deg)`; o.arms[0].style.transform = `translate3d(-34.5px,-92px,0) rotateX(${aL}deg)`;
      o.shovelH.style.display = o.shovelB.style.display = P.hold === "shovel" ? "" : "none";
      o.neck.style.transform = `translate3d(0,-92px,0) rotateZ(${P.tilt * 0.6}deg)`;
      if (o.pup) {
        const face = s.camera || climbing ? 1 : s.facing;
        o.pup.pg.style.transform = `rotateY(${-(ry + o.ry)}deg) rotateX(17deg) scaleX(${face}) rotateZ(${(P.legL - P.legR) * 0.05}deg)`;
        o.pup.limbs.forEach(({ rot, l }) => { const th = l.side === 1 ? aR : aL; const dir = l.side === 1 ? 90 - th : 90 + th; rot.style.transform = `rotate(${dir - l.baseAngle}deg)`; });
        o.pup.hr.style.transform = `rotate(${P.tilt * 1.3 + P.mouth * 1.5 * Math.sin(t * 9)}deg)`;
      }
      setMouth(o, P.mouth, P.smile);
      const closed = P.eyes === 1 || P.eyes === 3 || Math.sin(t * 1.7 + a.phase) > 0.985;
      [o.e1, o.e2].forEach((e) => { e.style.height = closed ? "2px" : P.eyes === 2 ? "12px" : "9px"; e.style.top = closed ? "14px" : "11px"; });
      // hand position (world) for held things
      const [fxv, fzv] = FW(o.ry); const reachF = P.reach ? Math.hypot(P.reach.x * 0.33, (P.reach.y + 228) * 0.33) : 47, ang = (aR * Math.PI) / 180;
      const fwd = Math.sin(ang) * Math.min(reachF, 47) + 16, down = Math.cos(ang) * Math.min(reachF, 47);
      hands[s.id] = { x: x + fxv * fwd * sc, y: yy + (-92 + down) * sc, z: zz + fzv * fwd * sc };
      o.q.textContent = P.bubble; o.q.style.opacity = P.bubble ? 1 : 0; if (P.bubble) bb(o.q, x, yy - 160 * sc - 10, zz, 0);
      s._x = x; s._z = zz; s._y = yy;
    }
    // ---- props
    const byId = {}; st.actors.forEach((s) => (byId[s.id] = s));
    for (const s of st.props) {
      const o = po[s.id], p = s.p;
      if (p.kind === "ladder" && o.copies) { o.copies.forEach(({ a, o: lo }) => { const as = byId[a.id]; lo.g.style.display = s.vis ? "" : "none"; T(lo.g, X3(as.x), 0, Z3(a.z) - 2); }); continue; }
      o.g.style.display = s.vis ? "" : "none"; if (!s.vis) continue;
      let x = X3(s.x), y = 0, zz = Z3(s.z), sc = s.scale, ry = 0;
      if (s.popAge < 0.4) sc *= 0.5 + 0.5 * Math.sin((s.popAge / 0.4) * Math.PI * 0.5) * 1.05;
      if (p.kind === "chest") {
        const rise = s.rise; y = lerp(60, 0, rise); o.lid.style.transform = `translate3d(0px,-36px,-21px) rotateX(${s.open * 112}deg)`; o.inside.style.display = s.open > 0.1 ? "" : "none";
        o.glow.style.opacity = s.glow * 0.28; T(o.glow, 0, -70, -10, 0, t * 40, t * 30, 1 + 0.15 * Math.sin(t * 6)); o.glow.style.display = s.glow > 0 ? "" : "none"; T(o.ch, 0, y, 0);
        y = 0;
      }
      if (p.kind === "hole") { const k = Math.max(0.01, lerp(0.14, 1, s.size)), vis = s.size > 0.02; o.pit.style.display = o.rim.style.display = vis ? "" : "none"; o.pit.style.transform = `translate3d(0,-0.8px,0) scale3d(${k},1,${k})`; o.rim.style.transform = `translate3d(0,-0.5px,0) scale3d(${k},1,${k})`; o.x1.style.display = o.x2.style.display = vis ? "none" : ""; T(o.x1, 0, -0.7, 0, 0, 45); T(o.x2, 0, -0.7, 0, 0, -45); [[48, 36, 1], [34, 48, 0.8], [60, 22, 0.7]].forEach(([dx, dz, sk], i) => { const kk = Math.max(0.01, s.size * sk); o.mounds[i].style.transform = `translate3d(${dx}px,${-8 * kk}px,${dz - 8}px) scale3d(${kk},${kk},${kk})`; o.mounds[i].style.display = vis ? "" : "none"; }); }
      if (o.face) o.face.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-110 -240 220 260" width="220" height="260" style="overflow:visible">${A.iconSvg(p.kind, p, t)}</svg>`;
      if (p.kind === "cable") A.cablePulses(p, t).forEach((k, i) => { T(o.pulses[i], k * o.L, -9, 0); o.pulses[i].style.display = s.popAge > 0.3 ? "" : "none"; });
      if (p.kind === "disco") { o.ball.style.transform = `translate3d(0,-190px,0) rotateY(${t * 60}deg)`; o.beams.forEach((b, i) => { const on = Math.sin(t * 5 + i * 1.7) > 0.2; b.style.opacity = on ? 0.22 : 0; T(b, (i - 2) * 60, -100, 20 * Math.sin(t * 2 + i), 0, 0, Math.sin(t * 2 + i) * 12); }); o.tiles.forEach((tl, i) => { const c = ["#ff4fd8", "#4fd8ff", "#ffe14f", "#7bff6b"][(Math.floor(t * 4) + i) % 4]; [...Object.values(tl.faces)].forEach((f, k) => (f.style.background = shade(c, 1))); }); }
      if (p.kind === "balloons") o.bl.forEach((b, i) => T(b, (i - 2) * 26, Math.sin(t * 1.8 + i) * 4, 0, 0, 0, Math.sin(t * 1.8 + i) * 4));
      if (p.kind === "shovel") { o.g.style.display = s.held ? "none" : ""; }
      if (p.kind === "food") {
        const n = Math.max(1, s.bitesTotal), bl = s.biteList || [];
        o.cells.forEach((c, i) => { const rank = o.order.indexOf(i), k = Math.min(n - 1, Math.floor((rank * n) / 16)), sk = Math.max(0, 1 - (bl[k] || 0)); const bx = (Math.floor(i / 4) - 1.5) * 15, bz = ((i % 4) - 1.5) * 15; c.style.display = sk < 0.02 ? "none" : ""; c.style.transform = `translate3d(${bx}px,0,${bz}px) scale3d(${sk},${sk},${sk})`; });
        let hp = null; const hsrc = s.held ? hands[s.held.by] : null;
        if (hsrc) { hp = hsrc; sc *= 0.8; ry = 90; }
        else if (s.flight !== undefined && s.eaterAct) { const eater = st.actors.find((q) => q.a.acts.includes(s.eaterAct)); const hh = eater && hands[eater.id]; if (hh) { const fx0 = X3(s.fromX ?? s.x), k = s.flight; hp = { x: lerp(fx0, hh.x, k), y: lerp(-50, hh.y, k) - Math.sin(Math.PI * k) * 70, z: lerp(zz, hh.z, k) }; sc *= lerp(0.6, 0.8, k); ry = k * 180; } }
        if (hp) { x = hp.x; y = hp.y; zz = hp.z; } else { y = -8; sc *= 0.6; }
      }
      T(o.g, x, y, zz, 0, ry, 0, sc);
    }
    // ---- effects
    const used = { dirt: 0, crumb: 0, spark: 0, conf: 0 };
    for (const f of st.fx) {
      const who = f.from ? byId[f.from] : null;
      if (f.kind === "dirt" && who) { const i = used.dirt++; if (i >= 36) continue; const tgt = st.props.find((q) => q.id === f.at); const bx = tgt ? X3(tgt.x) : who._x + 40, bz = tgt ? Z3(tgt.z) : who._z; const a = f.age, vx = (rnd(f.seed) * 1.2 - 0.25) * 150, vz = (rnd(f.seed + 7) - 0.5) * 90, vy = -(190 + rnd(f.seed + 30) * 170); const yy = -2 + vy * a + 0.5 * 620 * a * a; const d = pool.dirt[i]; if (yy > 0) { d.style.display = "none"; continue; } d.style.display = ""; T(d, bx + ((f.seed % 3) - 1) * 12 + vx * a * 0.6, yy, bz + vz * a * 0.6, a * 400, a * 300); }
      if (f.kind === "crumb" && who) { const i = used.crumb++; if (i >= 30) continue; const h = hands[f.from]; const a = f.age, c = pool.crumb[i]; c.style.display = ""; T(c, h.x + (rnd(f.seed) - 0.5) * 70 * a, h.y - (rnd(f.seed + 9) * 90) * a + 0.5 * 520 * a * a, h.z + (rnd(f.seed + 3) - 0.5) * 40 * a, a * 500, a * 300); }
      if (f.kind === "spark") { const i = used.spark++; if (i >= 26) continue; const tgt = st.props.find((q) => q.id === f.at); if (!tgt) continue; const ph = f.age, ang = f.seed * 2.4 + ph * 3, r = 26 + rnd(f.seed) * 60, sp = pool.spark[i]; sp.style.display = ""; T(sp, X3(tgt.x) + Math.cos(ang) * r, -60 - ph * 90 + Math.sin(ang * 1.3) * 20, Z3(tgt.z) + Math.sin(ang) * r * 0.6, ph * 200, ph * 260, 0, (0.5 + Math.sin(Math.PI * ph)) * f.strength); }
      if (f.kind === "confetti") { const i = used.conf++; if (i >= 50) continue; const c = pool.conf[i], a = f.age; c.style.display = a < 3 ? "" : "none"; T(c, fx - 150 + rnd(f.seed + 2) * 300 + Math.sin(a * 4 + f.seed) * 20, -330 + a * (110 + rnd(f.seed + 5) * 70), Z3(0.1) - 50 + (rnd(f.seed + 8) - 0.2) * 160, a * 300 + f.seed * 20, a * 200, a * 350); }
    }
    for (const k of Object.keys(used)) for (let i = used[k]; i < pool[k].length; i++) pool[k][i].style.display = "none";
    return st;
  };
  window.render = (t) => { const st = A.render3d(t); if (window.OV) window.OV.update(t, st, M); const tl = document.getElementById("title"); const tt = window.TITLE_T || 2.6; tl.style.opacity = String(Math.max(0, Math.min(1, t * 3)) * (1 - A.seg(t, tt - 0.5, tt))); return 0; };
  window.start = (story) => { A.init3d(story); document.getElementById("title").textContent = story.title || ""; window.TITLE_T = story.titleUntil ?? 2.6; };
})();
