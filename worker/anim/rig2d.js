// Flat 2D look ("AI animation"): everything is drawn as SVG shapes and moved by code, one exact frame at a time.
(function () {
  const A = window.AN, { clamp, lerp, ease, seg, rnd } = A;
  const NS = "http://www.w3.org/2000/svg";
  const KF = 2.5, W = 720, H = 1280, GY = 985;
  const X = (u) => 360 + (u - 50) * 6.4;
  let svg, M, world, shadowG, actorsG, propsG, fxG, bgLayers = [], actorObjs = {}, propObjs = {}, uid = 0;
  const h = (tag, attrs = {}, parent, html) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (html) e.innerHTML = html; if (parent) parent.appendChild(e); return e; };
  const rect = (p, x, y, w, hh, fill, extra = {}) => h("rect", { x, y, width: w, height: hh, fill, ...extra }, p);
  const circ = (p, cx, cy, r, fill, extra = {}) => h("circle", { cx, cy, r, fill, ...extra }, p);

  // ---------------------------------------------------------------- backdrops
  const SKY = { meadow: ["#4fb4ff", "#bfe8ff", "#fff4d6"], town: ["#6cc1ff", "#cfeaff", "#fff1d0"], room: ["#f6e3c4", "#f1d3a6", "#e8c08c"], night: ["#0b1030", "#1b2455", "#3a2f6b"] };
  function backdrop(setting) {
    const g = h("g", {}, svg);
    const defs = h("defs", {}, g);
    const [c1, c2, c3] = SKY[setting] || SKY.meadow;
    defs.innerHTML = `<linearGradient id="bgsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset=".6" stop-color="${c2}"/><stop offset="1" stop-color="${c3}"/></linearGradient>
      <linearGradient id="grass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fd45a"/><stop offset="1" stop-color="#3f9c3a"/></linearGradient>
      <linearGradient id="road" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b6070"/><stop offset="1" stop-color="#3b3f4c"/></linearGradient>
      <linearGradient id="wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c98f55"/><stop offset="1" stop-color="#a06a38"/></linearGradient>
      <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe27a"/><stop offset="1" stop-color="#e8a317"/></linearGradient>
      <radialGradient id="shd"><stop offset="0" stop-color="#101020" stop-opacity=".5"/><stop offset=".65" stop-color="#101020" stop-opacity=".24"/><stop offset="1" stop-color="#101020" stop-opacity="0"/></radialGradient>
      <linearGradient id="bodyShade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#101030" stop-opacity=".32"/></linearGradient>
      <radialGradient id="headShade" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#101030" stop-opacity=".25"/></radialGradient>
      <linearGradient id="fogG" x1="0" y1="0" x2="0" y2="1"><stop offset=".42" stop-color="${c2}" stop-opacity="0"/><stop offset=".72" stop-color="${c2}" stop-opacity=".6"/><stop offset="1" stop-color="${c2}" stop-opacity=".1"/></linearGradient>
      <radialGradient id="glow"><stop offset="0" stop-color="#fff6a8"/><stop offset=".45" stop-color="#ffd54a" stop-opacity=".55"/><stop offset="1" stop-color="#ffd54a" stop-opacity="0"/></radialGradient>`;
    rect(g, 0, 0, W, H, "url(#bgsky)");
    const layers = [];
    const layer = (f) => { const l = h("g", {}, g); layers.push({ el: l, f }); return l; };
    if (setting === "meadow") {
      const sun = layer(0.02); circ(sun, 120, 170, 64, "#ffe66b"); for (let i = 0; i < 12; i++) rect(sun, -8, -118, 16, 36, "#ffe66b", { rx: 8, transform: `translate(120 170) rotate(${i * 30})` });
      layer(0.05).innerHTML = [[0, 0, 46], [48, -14, 56], [100, 0, 44], [50, 16, 50]].map(([x, y, r]) => `<circle cx="${x + 420}" cy="${y + 250}" r="${r}" fill="#fff"/>`).join("") + [[0, 0, 40], [44, -12, 50], [90, 0, 38]].map(([x, y, r]) => `<circle cx="${x + 40}" cy="${y + 330}" r="${r}" fill="#fff" opacity=".9"/>`).join("");
      h("path", { d: "M-400 800 Q 40 600 300 760 T 1100 740 L 1200 1000 L -400 1000Z", fill: "#7cd37c" }, layer(0.18));
      rect(g, 0, 0, W, 1000, "url(#fogG)");
      h("path", { d: "M-400 860 Q 100 720 380 850 T 1100 830 L 1200 1100 L -400 1100Z", fill: "#58b85a" }, layer(0.4));
      const gr = layer(1); rect(gr, -600, 880, 2000, 600, "url(#grass)");
      for (let i = 0; i < 44; i++) { const x = rnd(i) * 1500 - 400, y = 900 + rnd(i + 50) * 330; h("path", { d: "M0 0 L-6 -22 L2 -8 L6 -26 L10 -6 L18 -18 L12 0Z", fill: "#2f8a35", transform: `translate(${x} ${y})` }, gr); }
      for (let i = 0; i < 16; i++) { const x = rnd(i + 9) * 1500 - 400, y = 1060 + rnd(i + 80) * 160; const f = h("g", { transform: `translate(${x} ${y})` }, gr); rect(f, -2, -22, 4, 22, "#2f8a35"); [0, 72, 144, 216, 288].forEach((a) => circ(f, Math.cos(a * Math.PI / 180) * 8, -24 + Math.sin(a * Math.PI / 180) * 8, 7, ["#ff6b8a", "#fff", "#ffb703"][i % 3])); circ(f, 0, -24, 5, "#ffd23f"); }
    } else if (setting === "town" || setting === "night") {
      const night = setting === "night";
      if (night) { const st = layer(0.02); for (let i = 0; i < 60; i++) circ(st, rnd(i) * 720, rnd(i + 5) * 600, 1.5 + rnd(i + 2) * 2, "#fff", { opacity: 0.5 + rnd(i + 8) * 0.5 }); circ(st, 560, 180, 56, "#fff6c9"); circ(st, 584, 166, 50, SKY.night[0]); }
      else { const sun = layer(0.02); circ(sun, 580, 170, 58, "#ffe66b"); layer(0.05).innerHTML = [[0, 0, 40], [44, -12, 50], [90, 0, 38]].map(([x, y, r]) => `<circle cx="${x + 80}" cy="${y + 220}" r="${r}" fill="#fff" opacity=".95"/>`).join(""); }
      const far = layer(0.2); for (let i = 0; i < 16; i++) { const w = 90 + rnd(i) * 70, hh = 240 + rnd(i + 3) * 300, x = -300 + i * 120 + rnd(i + 7) * 30; rect(far, x, 880 - hh, w, hh, night ? "#1b2150" : "#b8c9e6"); for (let r = 0; r < hh / 46; r++) for (let c = 0; c < w / 28; c++) if (rnd(i * 50 + r * 7 + c) > (night ? 0.35 : 0.8)) rect(far, x + 10 + c * 26, 880 - hh + 14 + r * 44, 14, 20, night ? "#ffd86b" : "#e6f1ff"); }
      rect(g, 0, 0, W, 1000, "url(#fogG)");
      const mid = layer(0.45); const COLS = night ? ["#2a3170", "#352a6b", "#2b3a6e", "#3a2a5a"] : ["#ff9aa2", "#ffd166", "#7ad3c1", "#9ab6ff", "#ffb877", "#c9a7ff"];
      for (let i = 0; i < 10; i++) { const w = 150 + rnd(i + 20) * 60, hh = 300 + rnd(i + 21) * 220, x = -380 + i * 190; rect(mid, x, 900 - hh, w, hh, COLS[i % COLS.length], { rx: 6 }); rect(mid, x - 6, 900 - hh - 14, w + 12, 18, night ? "#1a1a40" : "#ffffff55", { rx: 6 }); for (let r = 0; r < hh / 70; r++) for (let c = 0; c < 3; c++) rect(mid, x + 18 + c * (w - 36) / 3, 900 - hh + 30 + r * 70, (w - 36) / 3 - 10, 40, night ? (rnd(i * 9 + r * 3 + c) > 0.4 ? "#ffd86b" : "#171b45") : "#e8f6ff", { rx: 4 }); rect(mid, x + w / 2 - 20, 900 - 56, 40, 56, "#5a3a22", { rx: 4 }); }
      const gr = layer(1); rect(gr, -600, 880, 2000, 70, night ? "#4a4a63" : "#c9c9d4"); rect(gr, -600, 940, 2000, 400, "url(#road)");
      for (let i = -8; i < 24; i++) rect(gr, i * 130, 1110, 80, 12, "#f5f0c8");
      for (let i = 0; i < 12; i++) { const x = -300 + i * 230; rect(gr, x, 780, 8, 140, night ? "#222" : "#3a3a48"); circ(gr, x + 4, 776, 16, night ? "#ffe9a0" : "#fff3c4"); if (night) circ(gr, x + 4, 776, 46, "#ffe9a0", { opacity: 0.18 }); }
    } else if (setting === "room") {
      const wall = layer(0.1); rect(wall, -400, 0, 1600, 940, "#f6dfb8"); for (let i = -4; i < 30; i++) rect(wall, i * 60, 0, 28, 940, "#f1d5a4", { opacity: 0.6 });
      const win = layer(0.25); rect(win, 90, 220, 220, 260, "#9fd7ff", { rx: 10, stroke: "#8a5a2b", "stroke-width": 12 }); circ(win, 200, 320, 30, "#fff"); rect(win, 196, 220, 8, 260, "#8a5a2b"); rect(win, 90, 346, 220, 8, "#8a5a2b"); rect(win, 64, 200, 40, 300, "#d9574a", { rx: 10 }); rect(win, 296, 200, 40, 300, "#d9574a", { rx: 10 });
      const fr = layer(0.3); rect(fr, 470, 250, 150, 110, "#fff", { stroke: "#8a5a2b", "stroke-width": 10 }); circ(fr, 520, 305, 26, "#ffd23f"); rect(fr, 540, 330, 60, 20, "#6fd45a");
      const fl = layer(1); rect(fl, -600, 900, 2000, 500, "url(#wood)"); for (let i = -4; i < 30; i++) rect(fl, i * 110, 900, 4, 500, "#8a5a2b", { opacity: 0.5 }); rect(fl, -600, 892, 2000, 18, "#8a5a2b"); h("ellipse", { cx: 360, cy: 1090, rx: 330, ry: 70, fill: "#c0584a" }, fl); h("ellipse", { cx: 360, cy: 1090, rx: 270, ry: 52, fill: "#e8746a" }, fl);
    }
    return { g, layers };
  }

  // ---------------------------------------------------------------- characters
  function person(a) {
    const g = h("g", {}, actorsG), flip = h("g", {}, g), body = h("g", {}, flip);
    const shadow = h("ellipse", { cx: 0, cy: 0, rx: 84, ry: 17, fill: "url(#shd)" }, shadowG);
    const legs = [0, 1].map((i) => { const l = h("g", {}, body); const x = i ? 14 : -14; h("rect", { x: x - 15, y: -108, width: 30, height: 104, rx: 14, fill: a.pants }, l); h("rect", { x: x - 15, y: -108, width: 30, height: 104, rx: 14, fill: "url(#bodyShade)" }, l); h("ellipse", { cx: x + 7, cy: -4, rx: 26, ry: 13, fill: a.shoes || "#3a2a1a" }, l); l.pv = [x, -108]; return l; });
    h("rect", { x: -52, y: -250, width: 104, height: 152, rx: 34, fill: a.shirt }, body); h("rect", { x: -52, y: -250, width: 104, height: 152, rx: 34, fill: "url(#bodyShade)" }, body);
    h("rect", { x: -52, y: -152, width: 104, height: 12, fill: "#000", opacity: 0.18 }, body);
    const armBack = h("path", { d: "", stroke: a.shirt, "stroke-width": 30, "stroke-linecap": "round", fill: "none" }, body), handBack = circ(body, 0, 0, 17, a.skin);
    const holdG = h("g", {}, body); // what the character holds (drawn behind the front arm so the hand grips it)
    const shovel = h("g", { opacity: 0 }, holdG); rect(shovel, -6, -90, 12, 255, "#a56f38", { rx: 6 }); rect(shovel, -24, -96, 48, 13, "#a56f38", { rx: 6 }); h("path", { d: "M-30 150 L30 150 L26 214 Q0 238 -26 214Z", fill: "#cfd8e3", stroke: "#6b7785", "stroke-width": 4 }, shovel);
    const head = h("g", {}, body);
    circ(head, 0, -312, 68, a.skin); circ(head, 0, -312, 68, "url(#headShade)"); circ(head, -30, -296, 15, "#ff8aa0", { opacity: 0.5 }); circ(head, 30, -296, 15, "#ff8aa0", { opacity: 0.5 });
    const cheeks = h("g", { opacity: 0 }, head); circ(cheeks, -52, -292, 26, a.skin); circ(cheeks, 52, -292, 26, a.skin);
    const eyes = h("g", {}, head); const eyeParts = [-26, 26].map((x) => { const e = h("g", {}, eyes); h("ellipse", { cx: x, cy: -326, rx: 12, ry: 15, fill: "#fff" }, e); const pu = circ(e, x + 3, -324, 7, "#222"); return { e, pu, x }; });
    const lids = h("g", { opacity: 0 }, head); [-26, 26].forEach((x) => h("path", { d: `M${x - 12} -324 Q${x} -314 ${x + 12} -324`, stroke: "#222", "stroke-width": 5, fill: "none", "stroke-linecap": "round" }, lids));
    const mouth = h("path", { d: "", fill: "#7a1f2b", stroke: "#3a0f16", "stroke-width": 4, "stroke-linejoin": "round" }, head);
    const hc = a.hairColor || "#4a2a12";
    const style = a.hero ? "bald" : a.hair || "short"; // the person's own character shows its own face and hair
    if (style === "cap") { h("path", { d: "M-70 -330 Q-66 -396 0 -396 Q66 -396 70 -330 Z", fill: hc }, head); rect(head, -6, -338, 96, 18, hc, { rx: 9 }); }
    else if (style === "beanie") { h("path", { d: "M-70 -334 Q-66 -400 0 -400 Q66 -400 70 -334 Z", fill: hc }, head); rect(head, -72, -346, 144, 22, "#fff", { rx: 10, opacity: 0.9 }); circ(head, 0, -404, 14, "#fff"); }
    else if (style === "bald") { /* nothing */ }
    else { h("path", { d: "M-70 -320 Q-74 -396 0 -392 Q76 -396 70 -320 Q50 -350 0 -352 Q-50 -350 -70 -320Z", fill: hc }, head); if (style === "pony") { h("path", { d: "M60 -350 Q130 -340 118 -270 Q100 -300 66 -318Z", fill: hc }, head); rect(head, 50, -352, 18, 14, "#ff4f9a", { rx: 6 }); } if (style === "long") { h("path", { d: "M-72 -330 Q-92 -260 -70 -220 L-52 -240 L-60 -320Z M72 -330 Q92 -260 70 -220 L52 -240 L60 -320Z", fill: hc }, head); } }
    if (a.glasses) { circ(head, -26, -326, 19, "none", { stroke: "#222", "stroke-width": 4 }); circ(head, 26, -326, 19, "none", { stroke: "#222", "stroke-width": 4 }); rect(head, -8, -330, 16, 4, "#222"); }
    const armFront = h("path", { d: "", stroke: a.shirt, "stroke-width": 30, "stroke-linecap": "round", fill: "none" }, body), handFront = circ(body, 0, 0, 17, a.skin);
    const bubble = h("text", { x: 0, y: -420, "text-anchor": "middle", "font-size": 90, "font-weight": 800, fill: "#fff", stroke: "#222", "stroke-width": 8, "paint-order": "stroke", opacity: 0 }, g);
    const pup = a.hero && M && M.puppet ? buildPuppet(a, body, holdG) : null;
    if (pup) { /* the puppet has its own face */ }
    else if (a.hero && M && M.face) {
      // your character's head is drawn over the cartoon face
      [eyes, lids, mouth, cheeks].forEach((n) => n.setAttribute("display", "none"));
      h("image", { href: M.face, x: -84, y: -396, width: 168, height: 168, preserveAspectRatio: "xMidYMid meet" }, head);
    }
    return { shadow, pup, g, flip, body, legs, armBack, handBack, armFront, handFront, head, eyes, eyeParts, lids, mouth, cheeks, shovel, bubble, a };
  }
  // ---- the person's own character, made from their pieces; replaces the cartoon body of the hero
  function buildPuppet(a, body, holdG) {
    const P0 = M.puppet, bx = P0.box, kk = 440 / bx.h;
    [...body.children].forEach((c) => { if (c !== holdG) c.setAttribute("display", "none"); });
    const pw = h("g", {}, body);
    const inner = h("g", { transform: `translate(${-(bx.x + bx.w / 2) * kk} ${-(bx.y + bx.h) * kk}) scale(${kk})` }, pw);
    h("image", { href: P0.body, x: 0, y: 0, width: P0.w, height: P0.h }, inner);
    const limbs = P0.limbs.map((l) => { const at = h("g", { transform: `translate(${l.x} ${l.y})` }, inner); const rot = h("g", {}, at); h("image", { href: l.src, x: -l.r, y: -l.r, width: l.r * 2, height: l.r * 2 }, rot); return { rot, l }; });
    const hat = h("g", { transform: `translate(${P0.neck.x} ${P0.neck.y})` }, inner); const hr = h("g", {}, hat); h("image", { href: P0.head, x: -P0.neck.r, y: -P0.neck.r, width: P0.neck.r * 2, height: P0.neck.r * 2 }, hr);
    return { pw, inner, limbs, hr };
  }
  function mouthPath(m, smile) { const w = 26; if (m < 0.08) return smile >= 0 ? `M${-w} -276 Q0 ${-276 + 22 * smile} ${w} -276` : `M${-w} -270 Q0 ${-270 - 18 * -smile} ${w} -270`; const hh = 6 + m * 30; return `M${-w} -280 Q0 ${-280 + hh * 1.3} ${w} -280 Q0 ${-280 + hh * 0.2} ${-w} -280Z`; }
  const SH = { x: 52, y: -228 };
  function armPath(el, hand, sx, θ, len = 115) { const r = (θ * Math.PI) / 180, dx = Math.sin(r), dy = Math.cos(r), hx = sx + dx * len, hy = SH.y + dy * len, mx = (sx + hx) / 2 - dy * 10, my = (SH.y + hy) / 2 + dx * 10; el.setAttribute("d", `M${sx} ${SH.y} Q${mx} ${my} ${hx} ${hy}`); hand.setAttribute("cx", hx); hand.setAttribute("cy", hy); return { x: hx, y: hy }; }
  function applyPose(o, s) {
    const P = s.pose, a = o.a;
    const sc = (1 - s.z * 0.25) * (a.scale || (a.crowd ? 0.56 : 0.74));
    const x = X(s.x), y = GY - s.z * 90 - (s.y + P.hop + P.bob) * KF * 0.0 - 0;
    const lift = (s.y + P.hop + P.bob) * KF;
    const cr = P.crouch * 70;
    o.g.setAttribute("transform", `translate(${x} ${y - lift + cr * sc}) scale(${sc})`);
    o.shadow.setAttribute("transform", `translate(${x} ${y + 2}) scale(${sc * (1 - Math.min(Math.max(lift, 0), 160) / 360)})`);
    o.shadow.setAttribute("opacity", s.y > 60 ? 0.5 : 1);
    const face = s.camera ? 1 : s.facing;
    o.flip.setAttribute("transform", `scale(${face} 1)`);
    o.body.setAttribute("transform", `rotate(${P.lean + (s.camera ? 0 : 0)} 0 -108) rotate(${P.spin * (a.fallDir || 1)} 0 -60)`);
    o.legs.forEach((l, i) => { const ang = i ? P.legR : P.legL; l.setAttribute("transform", `rotate(${-ang} ${l.pv[0]} ${l.pv[1]})`); });
    const reachArm = (el, hand, sx) => { const vx = P.reach.x - sx, vy = P.reach.y - SH.y; const len = Math.max(60, Math.min(150, Math.hypot(vx, vy))); return armPath(el, hand, sx, (Math.atan2(vx, vy) * 180) / Math.PI, len); };
    const front = P.reach ? reachArm(o.armFront, o.handFront, SH.x) : armPath(o.armFront, o.handFront, SH.x, P.armR), back = P.reach ? reachArm(o.armBack, o.handBack, -SH.x) : armPath(o.armBack, o.handBack, -SH.x, P.armL);
    o.head.setAttribute("transform", `rotate(${P.tilt} 0 -250)`);
    if (o.pup) {
      o.pup.limbs.forEach(({ rot, l }) => { const th = l.side === 1 ? P.armR : P.armL; const dir = l.side === 1 ? 90 - th : 90 + th; rot.setAttribute("transform", `rotate(${dir - l.baseAngle})`); });
      o.pup.hr.setAttribute("transform", `rotate(${P.tilt * 1.3 + P.mouth * 1.5 * Math.sin((M.t || 0) * 9)})`);
      o.pup.pw.setAttribute("transform", `rotate(${(P.legL - P.legR) * 0.05} 0 0) scale(1 ${1 + P.mouth * 0.01 + P.bob * 0.002})`);
    }
    o.mouth.setAttribute("d", mouthPath(P.mouth, P.smile));
    o.cheeks.setAttribute("opacity", P.mouth > 0.2 && s.act === "eat" ? 1 : 0);
    const closed = P.eyes === 1 || P.eyes === 3 || Math.sin(s.x * 0 + (M.t || 0) * 1.7 + a.phase) > 0.985;
    o.lids.setAttribute("opacity", closed ? 1 : 0); o.eyes.setAttribute("opacity", closed ? 0 : 1);
    o.eyeParts.forEach((e) => { e.pu.setAttribute("r", P.eyes === 2 ? 4 : 7); });
    o.bubble.textContent = P.bubble; o.bubble.setAttribute("opacity", P.bubble ? 1 : 0); o.bubble.setAttribute("transform", `translate(${s.camera ? 0 : 0} ${Math.sin((M.t || 0) * 10) * -5})`);
    // shovel is gripped at the front hand and points along shovelPhi (0 = straight down, positive = forward)
    const sv = P.hold === "shovel" && P.shovelPhi !== undefined;
    o.shovel.setAttribute("opacity", sv ? 1 : 0);
    if (sv) o.shovel.setAttribute("transform", `translate(${front.x} ${front.y}) rotate(${-P.shovelPhi})`);
    return { front, back, sc, x, y: y - lift + cr * sc, face, P };
  }

  // ---------------------------------------------------------------- props
  const SHW = { tree: 130, house: 210, ladder: 60, sign: 62, balloons: 44, disco: 90, chest: 85, pc: 120, computer: 100, server: 78, router: 90, cloud: 0, globe: 70, phone: 54, bulb: 50, gear: 80, rocket: 50, book: 100, wifi: 0, chip: 70, lock: 66, folder: 96 };
  function buildProp(p) {
    const g = h("g", {}, propsG); const o = { g, p };
    if (SHW[p.kind]) o.sh = h("ellipse", { cx: 0, cy: 0, rx: SHW[p.kind], ry: SHW[p.kind] * 0.2, fill: "url(#shd)" }, shadowG);
    if (p.kind === "tree") {
      h("path", { d: "M-40 0 C-30 -85 -34 -205 -28 -345 L28 -345 C34 -205 30 -85 45 0Z", fill: "#8a5a2b" }, g); h("path", { d: "M-8 0 C-5 -105 -6 -205 -2 -325 L6 -325 C6 -205 5 -105 12 0Z", fill: "#a56f38" }, g);
      h("path", { d: "M-30 -225 C-80 -265 -110 -285 -128 -345 L-108 -353 C-88 -305 -60 -279 -22 -255Z", fill: "#8a5a2b" }, g);
      const can = h("g", {}, g); o.canopy = can; [[0, -470, 150, "#2e9f45"], [-120, -400, 110, "#37b04e"], [120, -400, 112, "#37b04e"], [-60, -560, 100, "#3fbf58"], [70, -560, 104, "#3fbf58"], [0, -610, 90, "#4cd066"]].forEach(([x, y, r, c]) => circ(can, x, y, r, c)); [[-40, -470], [60, -520], [-80, -380], [100, -390], [20, -590]].forEach(([x, y]) => circ(can, x, y, 16, "#e83f4a"));
    } else if (p.kind === "house") {
      rect(g, -150, -250, 300, 250, p.color || "#ffd8a8", { rx: 8, stroke: "#b07a45", "stroke-width": 6 }); h("path", { d: "M-175 -245 L0 -380 L175 -245Z", fill: "#c8553d", stroke: "#8a3322", "stroke-width": 6 }, g); rect(g, 80, -370, 36, 70, "#9a4a32"); rect(g, -34, -150, 68, 150, "#8a5a2b", { rx: 6 }); circ(g, 18, -75, 6, "#ffd23f"); [-110, 70].forEach((x) => { rect(g, x, -200, 60, 60, "#9fd7ff", { rx: 6, stroke: "#8a5a2b", "stroke-width": 6 }); rect(g, x + 27, -200, 6, 60, "#8a5a2b"); });
    } else if (p.kind === "ladder") {
      const hh = (p.h || 150) * KF + 80; rect(g, -42, -hh, 14, hh, "#c98f55", { rx: 6, stroke: "#7a4b27", "stroke-width": 3 }); rect(g, 28, -hh, 14, hh, "#c98f55", { rx: 6, stroke: "#7a4b27", "stroke-width": 3 }); for (let y = 30; y < hh; y += 46) rect(g, -42, -y, 84, 11, "#a96f38", { rx: 4, stroke: "#7a4b27", "stroke-width": 2 });
    } else if (p.kind === "chest") {
      const clip = h("g", { "clip-path": "url(#aboveGround)" }, g); const cs = h("g", {}, clip); o.cs = cs;
      rect(cs, -78, -92, 156, 92, "#9a5b22", { rx: 10, stroke: "#4a280d", "stroke-width": 6 }); rect(cs, -78, -62, 156, 12, "#d6a73a"); [-52, 52].forEach((x) => rect(cs, x - 8, -92, 16, 92, "#d6a73a", { stroke: "#4a280d", "stroke-width": 3 }));
      o.inside = h("ellipse", { cx: 0, cy: -92, rx: 70, ry: 16, fill: "#ffe98a", stroke: "#7a4b17", "stroke-width": 5, opacity: 0 }, cs);
      o.lid = h("g", {}, cs); h("path", { d: "M-78 -92 Q-78 -150 0 -150 Q78 -150 78 -92Z", fill: "#b36a28", stroke: "#4a280d", "stroke-width": 6 }, o.lid); rect(o.lid, -60, -146, 16, 54, "#d6a73a"); rect(o.lid, 44, -146, 16, 54, "#d6a73a"); o.latch = rect(o.lid, -14, -110, 28, 30, "#ffd23f", { rx: 5, stroke: "#4a280d", "stroke-width": 4 });
      o.glow = h("g", { opacity: 0 }, g); circ(o.glow, 0, -100, 230, "url(#glow)"); o.rays = h("g", {}, o.glow); for (let i = 0; i < 10; i++) h("path", { d: "M0 0 L-26 -260 L26 -260Z", fill: "#fff3a0", "fill-opacity": 0.35, transform: `translate(0 -100) rotate(${i * 36})` }, o.rays);
      g.insertBefore(o.glow, g.firstChild);
    } else if (p.kind === "hole") {
      o.pit = h("ellipse", { cx: 0, cy: 6, rx: 10, ry: 4, fill: "#3a2314" }, g); o.rim = h("ellipse", { cx: 0, cy: 2, rx: 10, ry: 4, fill: "none", stroke: "#7a4b27", "stroke-width": 8 }, g); o.pile = h("path", { d: "", fill: "#8a5a2b" }, g);
      o.x1 = h("path", { d: "M-42 -10 L42 10 M42 -10 L-42 10", stroke: "#b3262d", "stroke-width": 16, "stroke-linecap": "round" }, g);
    } else if (p.kind === "food") {
      const mask = "bm" + uid++; const defs = h("defs", {}, g); const mk = h("mask", { id: mask, maskUnits: "userSpaceOnUse", x: -140, y: -140, width: 280, height: 280 }, defs); rect(mk, -140, -140, 280, 280, "#fff"); o.bc = []; const n = 8; for (let i = 0; i < n; i++) o.bc.push(circ(mk, Math.cos((i * 135 + 20) * Math.PI / 180) * 92, Math.sin((i * 135 + 20) * Math.PI / 180) * 48, 0, "#000"));
      const body = h("g", { mask: `url(#${mask})` }, g); const k = p.food || "pie";
      if (k === "cake") { h("ellipse", { cx: 0, cy: 22, rx: 80, ry: 34, fill: "#e8b27a" }, body); rect(body, -80, -22, 160, 46, "#f7d6a8"); h("ellipse", { cx: 0, cy: -22, rx: 80, ry: 32, fill: "#fff1f3", stroke: "#e07a9c", "stroke-width": 4 }, body); circ(body, 0, -34, 14, "#e83f4a"); [-40, 40, -20, 24].forEach((x, i) => circ(body, x, -20 + (i % 2) * 8, 6, "#e07a9c")); }
      else if (k === "pizza") { circ(body, 0, 0, 88, "#e8a317"); circ(body, 0, 0, 74, "#e8483a"); circ(body, 0, 0, 70, "#ffd45a"); [[-30, -20], [26, -30], [10, 24], [-34, 30], [44, 8]].forEach(([x, y]) => circ(body, x, y, 14, "#c0392b")); [[0, -50], [-52, 4], [50, 40]].forEach(([x, y]) => circ(body, x, y, 7, "#2e9f45")); }
      else { h("ellipse", { cx: 0, cy: 10, rx: 92, ry: 46, fill: "#b9770e" }, body); h("ellipse", { cx: 0, cy: 0, rx: 92, ry: 46, fill: "url(#gold)", stroke: "#8a5207", "stroke-width": 5 }, body); for (let i = -3; i <= 3; i++) { h("path", { d: `M${i * 24 - 30} -36 L${i * 24 + 30} 36 M${i * 24 + 30} -36 L${i * 24 - 30} 36`, stroke: "#b9770e", "stroke-width": 8, "stroke-linecap": "round", opacity: 0.7 }, body); } h("ellipse", { cx: -28, cy: -18, rx: 26, ry: 8, fill: "#fff", opacity: 0.35 }, body); }
    } else if (p.kind === "disco") {
      rect(g, -2, -900, 4, 360, "#555"); o.ball = h("g", { transform: "translate(0 -520)" }, g); circ(o.ball, 0, 0, 62, "#c9d2e6"); for (let i = 0; i < 28; i++) { const a = rnd(i) * 6.28, r = rnd(i + 4) * 52; rect(o.ball, Math.cos(a) * r - 7, Math.sin(a) * r - 7, 14, 14, ["#fff", "#9fd7ff", "#ffd1f0", "#e6e6ff"][i % 4], { opacity: 0.9 }); } o.lights = h("g", {}, g);
      for (let i = 0; i < 6; i++) o.lights.appendChild(h("path", { d: "M0 -520 L-120 0 L120 0Z", fill: ["#ff4fd8", "#4fd8ff", "#ffe14f", "#7bff6b", "#ff8a4f", "#a24fff"][i], opacity: 0 }));
      o.tiles = h("g", {}, g); for (let i = 0; i < 7; i++) o.tiles.appendChild(rect(null, -330 + i * 100, 60, 90, 30, "#fff", { opacity: 0.5 }));
    } else if (p.kind === "balloons") {
      o.balloons = []; ["#ff4f6b", "#ffd23f", "#4fb8ff", "#7bff6b", "#c44ce0"].forEach((c, i) => { const b = h("g", {}, g); h("path", { d: `M0 0 Q${i * 6 - 12} -120 0 -210`, stroke: "#777", "stroke-width": 3, fill: "none" }, b); h("ellipse", { cx: 0, cy: -250, rx: 40, ry: 52, fill: c }, b); h("ellipse", { cx: -12, cy: -266, rx: 9, ry: 14, fill: "#fff", opacity: 0.5 }, b); b.setAttribute("data-i", i); o.balloons.push(b); });
    } else if (p.kind === "sign") {
      rect(g, -8, -120, 16, 120, "#8a5a2b"); rect(g, -110, -230, 220, 120, "#d8a35b", { rx: 12, stroke: "#7a4b27", "stroke-width": 8 }); o.text = h("text", { x: 0, y: -158, "text-anchor": "middle", "font-size": 40, "font-weight": 800, fill: "#3a2314" }, g); o.text.textContent = String(p.text || "").slice(0, 14);
    } else if (p.kind === "shovel") { rect(g, -150, -6, 300, 12, "#a56f38", { rx: 6 }); h("path", { d: "M130 -16 L190 -16 L190 16 L130 16Z", fill: "#cfd8e3" }, g); }
    else if (p.kind === "cable") {
      // a cut-away of the ground: a dark trench with a cable inside and blocks of data running along it
      o.trench = rect(g, 0, 4, 10, 74, "#6b4423", { rx: 10, stroke: "#4a2d14", "stroke-width": 6 }); o.line = h("path", { d: "", stroke: p.color || "#38bdf8", "stroke-width": 16, "stroke-linecap": "round", fill: "none" }, g);
      o.pulses = []; for (let i = 0; i < 5; i++) o.pulses.push(rect(g, -11, -11, 22, 22, "#fff7a8", { rx: 5, stroke: "#26303f", "stroke-width": 3 }));
    } else if (A.ICON_KINDS.includes(p.kind)) { o.icon = h("g", {}, g); }
    return o;
  }

  // ---------------------------------------------------------------- scene
  A.init2d = function (story) {
    M = A.build(story);
    const root = document.getElementById("s"); root.innerHTML = ""; svg = root;
    const defs = h("defs", {}, svg); defs.innerHTML = `<clipPath id="aboveGround"><rect x="-300" y="-600" width="900" height="614"/></clipPath>`;
    const bd = backdrop(story.setting || "meadow"); bgLayers = bd.layers;
    world = h("g", {}, svg); shadowG = h("g", {}, world); propsG = h("g", {}, world); actorsG = h("g", {}, world); fxG = h("g", {}, world);
    for (const p of M.props) propObjs[p.id] = buildProp(p);
    for (const a of M.actors) { a.shoes = a.shoes || "#3a2a1a"; actorObjs[a.id] = person(a); }
    M.pool = { dirt: [], crumb: [], spark: [], conf: [] };
    for (let i = 0; i < 60; i++) M.pool.dirt.push(circ(fxG, 0, 0, 7 + rnd(i) * 6, i % 2 ? "#8a5a2b" : "#6b4423", { opacity: 0 }));
    for (let i = 0; i < 60; i++) M.pool.crumb.push(circ(fxG, 0, 0, 4 + rnd(i) * 4, "#e9a317", { opacity: 0 }));
    for (let i = 0; i < 24; i++) M.pool.spark.push(h("path", { d: "M0 -16 L4 -4 L16 0 L4 4 L0 16 L-4 4 L-16 0 L-4 -4Z", fill: "#fff7a8", opacity: 0 }, fxG));
    for (let i = 0; i < 50; i++) M.pool.conf.push(rect(fxG, 0, 0, 14, 8, ["#ff4f9a", "#ffd23f", "#3fd0ff", "#7bff6b", "#fff"][i % 5], { opacity: 0 }));
    return M;
  };
  const GROUND_Y = (z) => GY - z * 90;
  A.render2d = function (t) {
    M.t = t; const st = A.stateAt(M, t);
    const zoom = st.cam.zoom, fx = X(st.cam.focus);
    const cx = 360, cyS = 700, cyW = st.cam.fy || 860;
    world.setAttribute("transform", `translate(${cx} ${cyS}) scale(${zoom}) translate(${-fx} ${-cyW})`);
    bgLayers.forEach(({ el, f }) => { const ff = f >= 1 ? 1 : f; const z2 = 1 + (zoom - 1) * (f >= 1 ? 1 : 0.4 + f * 0.6); el.setAttribute("transform", `translate(${cx} ${cyS}) scale(${z2}) translate(${-(cx + (fx - 360) * ff)} ${-cyW})`); });
    // actors (draw order: far to near)
    const order = st.actors.slice().sort((p, q) => q.z - p.z);
    order.forEach((s) => actorsG.appendChild(actorObjs[s.id].g));
    for (const s of st.actors) { const r = applyPose(actorObjs[s.id], s); r.front = r.front; const sc = r.sc; const dir = s.camera ? 1 : s.facing; const f = r.P; s.hand = { x: r.x + dir * r.front.x * sc, y: r.y + r.front.y * sc }; s.px = r.x; s.py = r.y; }
    // props
    const info = {};
    for (const s of st.props) {
      const o = propObjs[s.id], p = s.p; o.g.setAttribute("opacity", s.vis ? 1 : 0); if (o.sh) o.sh.setAttribute("opacity", 0); if (!s.vis) { info[s.id] = { x: X(s.x), y: GROUND_Y(s.z) }; continue; }
      const px = X(s.x), py = GROUND_Y(s.z), sc = (1 - s.z * 0.25) * s.scale * ({ chest: 0.78, food: 0.8, hole: 0.85 }[p.kind] || 1);
      info[s.id] = { x: px, y: py };
      let tx = px + (s.shake || 0), ty = py, ssc = sc;
      if (s.popAge < 0.4) ssc *= 0.5 + 0.5 * Math.sin((s.popAge / 0.4) * Math.PI * 0.5) * 1.05;
      if (p.kind === "tree") { o.canopy.setAttribute("transform", `rotate(${Math.sin(t * 1.6) * 0.9} 0 -300)`); }
      if (p.kind === "chest") {
        ty = py + 8 + lerp(100, -6, s.rise) * 1; o.cs.setAttribute("transform", `scale(1.05)`); o.lid.setAttribute("transform", `translate(0 ${-s.open * 62}) translate(0 -92) scale(1 ${1 - 0.7 * s.open}) translate(0 92)`);
        o.inside.setAttribute("opacity", s.open > 0.15 ? 1 : 0); o.latch.setAttribute("opacity", s.open > 0.3 ? 0 : 1); o.glow.setAttribute("opacity", s.glow * 0.55); o.rays.setAttribute("transform", `rotate(${t * 30} 0 -100)`);
        ty = py + 8 + (1 - s.rise) * 100;
      }
      if (p.kind === "hole") {
        const r = lerp(10, 92, s.size); o.pit.setAttribute("rx", r); o.pit.setAttribute("ry", r * 0.34); o.rim.setAttribute("rx", r + 6); o.rim.setAttribute("ry", r * 0.34 + 3);
        o.pile.setAttribute("d", `M${92 + 20} 14 Q${92 + 50} ${14 - s.size * 90} ${92 + 90} 14Z`); o.x1.setAttribute("opacity", s.size < 0.02 ? 1 : 0); o.pit.setAttribute("opacity", s.size < 0.02 ? 0 : 1); o.rim.setAttribute("opacity", s.size < 0.02 ? 0 : 1); o.pile.setAttribute("opacity", s.size < 0.02 ? 0 : 1);
      }
      if (p.kind === "disco") { const a = t * 1.2; o.ball.setAttribute("transform", `translate(0 -520) rotate(${t * 40})`); [...o.lights.children].forEach((l, i) => { const on = Math.sin(t * 5 + i * 1.7) > 0.2; l.setAttribute("opacity", on ? 0.18 : 0); l.setAttribute("transform", `rotate(${Math.sin(t * 2 + i) * 28 + (i - 2.5) * 12} 0 -520)`); }); [...o.tiles.children].forEach((r, i) => { r.setAttribute("fill", ["#ff4fd8", "#4fd8ff", "#ffe14f", "#7bff6b"][(Math.floor(t * 4) + i) % 4]); }); }
      if (p.kind === "balloons") o.balloons.forEach((b, i) => b.setAttribute("transform", `translate(${(i - 2) * 46} 0) rotate(${Math.sin(t * 1.8 + i) * 5} 0 0)`));
      if (p.kind === "food") {
        const bl = s.biteList || []; o.bc.forEach((c, i) => c.setAttribute("r", (bl[i] || 0) * 46));
        let fx0 = px, fy0 = py - 40;
        if (s.held) { const ho = actorObjs[s.held.by]; const hs = st.actors.find((q) => q.id === s.held.by); const pr = hs ? hs.hand : null; if (pr) { fx0 = pr.x; fy0 = pr.y; } }
        else if (s.flight !== undefined && s.eaterAct) { const hs = st.actors.find((q) => q.a.acts.includes(s.eaterAct)); if (hs && hs.hand) { const sx = X(s.fromX ?? s.x), sy = GY - 190; fx0 = lerp(sx, hs.hand.x, s.flight); fy0 = lerp(sy, hs.hand.y, s.flight) - Math.sin(Math.PI * s.flight) * 90; } }
        tx = fx0; ty = fy0; ssc = (s.held || s.flight !== undefined ? 1.45 : 0.9) * sc;
      }
      if (p.kind === "shovel") { o.g.setAttribute("opacity", s.held ? 0 : 1); }
      if (o.icon) o.icon.innerHTML = A.iconSvg(p.kind, p, t);
      if (p.kind === "cable") {
        const dx = Math.max(60, X(p.x2 ?? p.x + 30) - px), mid = 41; ssc = 1; ty = py;
        o.trench.setAttribute("width", dx + 20); o.trench.setAttribute("x", -10); o.trench.setAttribute("y", 6);
        o.line.setAttribute("d", `M0 ${mid} L${dx} ${mid}`);
        A.cablePulses(p, t).forEach((k, i) => { const e = o.pulses[i]; e.setAttribute("x", k * dx - 11); e.setAttribute("y", mid - 11); e.setAttribute("opacity", s.popAge > 0.3 ? 1 : 0); });
      }
      o.g.setAttribute("transform", `translate(${tx} ${ty}) scale(${ssc})`);
      if (o.sh) { o.sh.setAttribute("transform", `translate(${px} ${py + 3}) scale(${ssc})`); o.sh.setAttribute("opacity", p.kind === "chest" ? s.rise : Math.min(1, s.popAge * 3)); }
    }
    // effects
    const used = { dirt: 0, crumb: 0, spark: 0, conf: 0 };
    for (const f of st.fx) {
      const who = f.from ? st.actors.find((q) => q.id === f.from) : null;
      if (f.kind === "dirt") { const i = used.dirt++; if (i >= 60 || !who) continue; const tgt = st.props.find((q) => q.id === f.at); const ox = tgt ? X(tgt.x) : who.px + who.facing * 220; const a = f.age, vx = (rnd(f.seed) * 2 - 0.2) * 190, vy = -(260 + rnd(f.seed + 30) * 260); const el = M.pool.dirt[i]; el.setAttribute("cx", ox + vx * a * 0.6 + ((f.seed % 2) ? -40 : 30)); el.setAttribute("cy", GY - 6 + vy * a + 0.5 * 1500 * a * a); el.setAttribute("opacity", 1 - a / f.life); }
      if (f.kind === "crumb") { const i = used.crumb++; if (i >= 60 || !who || !who.hand) continue; const a = f.age, el = M.pool.crumb[i]; el.setAttribute("cx", who.hand.x + (rnd(f.seed) * 2 - 1) * 90 * a * 1.4); el.setAttribute("cy", who.hand.y + 30 - rnd(f.seed + 9) * 120 * a + 0.5 * 1100 * a * a); el.setAttribute("opacity", 1 - a / f.life); }
      if (f.kind === "spark") { const i = used.spark++; if (i >= 24) continue; const tgt = st.props.find((q) => q.id === f.at); if (!tgt) continue; const ang = f.seed * 2.4 + f.age * 3, vis = Math.sin(Math.PI * f.age) * f.strength; const el = M.pool.spark[i]; el.setAttribute("transform", `translate(${X(tgt.x) + Math.cos(ang) * (70 + rnd(f.seed) * 120)} ${GY - 160 + Math.sin(ang * 1.3) * (80 + rnd(f.seed + 4) * 70) - f.age * 80}) scale(${0.4 + vis}) rotate(${f.age * 300})`); el.setAttribute("opacity", vis); }
      if (f.kind === "confetti") { const i = used.conf++; if (i >= 50) continue; const el = M.pool.conf[i]; const x = rnd(f.seed + 2) * 720 / zoom + (fx - 360 / zoom) + Math.sin(f.age * 4 + f.seed) * 30; const y = 860 - 860 / zoom - 30 + f.age * (280 + rnd(f.seed + 5) * 200); el.setAttribute("transform", `translate(${x} ${y}) rotate(${f.age * 300 * (f.seed % 2 ? 1 : -1) + f.seed * 20})`); el.setAttribute("opacity", f.age < 2.8 ? 1 : 0); }
    }
    for (const k of Object.keys(used)) for (let i = used[k]; i < M.pool[k].length; i++) M.pool[k][i].setAttribute("opacity", 0);
    return st;
  };
  window.render = (t) => { const st = A.render2d(t); const cp = document.getElementById("cap"); if (cp.textContent !== st.caption) cp.textContent = st.caption; return 0; };
  window.start = (story) => { A.init2d(story); document.getElementById("title").textContent = story.title || ""; window.TITLE_T = story.titleUntil ?? 2.6; };
  const _r = window.render; window.render = (t) => { _r(t); const tl = document.getElementById("title"); tl.style.opacity = String(Math.max(0, Math.min(1, t * 3)) * (1 - A.seg(t, (window.TITLE_T || 2.6) - 0.5, window.TITLE_T || 2.6))); };
})();
window.setCaptions = (on) => { document.getElementById("cap").style.display = on ? "" : "none"; };
