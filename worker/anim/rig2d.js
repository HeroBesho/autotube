// Flat 2D look ("AI animation"): everything is drawn as SVG shapes and moved by code, one exact frame at a time.
// Places come from the location library (locs.js + scene2d.js), characters get thick black outlines, the picture gets a colour grade and
// directional shadows for the time of day, and the camera (shots, tilt, roll, shake, blur) is applied to the whole picture.
(function () {
  const A = window.AN, { clamp, lerp, ease, seg, rnd } = A;
  const NS = "http://www.w3.org/2000/svg";
  const KF = 2.5, W = 720, H = 1280, GY = 985;
  const X = (u) => 360 + (u - 50) * 6.4;
  let svg, M, camG, world, shadowG, actorsG, heldG, propsG, fxG, locHost, fgHost, gradeMul, gradeWarm, ovG, ovOts, ovPov, ovBarT, ovBarB, locObjs = {}, actorObjs = {}, propObjs = {}, uid = 0;
  let RIM = { c1: "#fff4c8", k1: 0.4, c2: "#9fc4ff", k2: 0.2 }, CAMZ = 1, LF = { dx: 0.38, len: 1.1 }, SHOP = 0.5, OUTW = 5;
  const h = (tag, attrs = {}, parent, html) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (html) e.innerHTML = html; if (parent) parent.appendChild(e); return e; };
  const rect = (p, x, y, w, hh, fill, extra = {}) => h("rect", { x, y, width: w, height: hh, fill, ...extra }, p);
  const circ = (p, cx, cy, r, fill, extra = {}) => h("circle", { cx, cy, r, fill, ...extra }, p);
  const OL = { class: "ol" }, OL2 = { class: "ol2" };

  const SHARED_DEFS = `<clipPath id="aboveGround"><rect x="-300" y="-600" width="900" height="614"/></clipPath>
      <linearGradient id="grass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fd45a"/><stop offset="1" stop-color="#3f9c3a"/></linearGradient>
      <linearGradient id="wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c98f55"/><stop offset="1" stop-color="#a06a38"/></linearGradient>
      <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe27a"/><stop offset="1" stop-color="#e8a317"/></linearGradient>
      <radialGradient id="shd"><stop offset="0" stop-color="#101020" stop-opacity=".62"/><stop offset=".65" stop-color="#101020" stop-opacity=".3"/><stop offset="1" stop-color="#101020" stop-opacity="0"/></radialGradient>
      <linearGradient id="bodyShade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#101030" stop-opacity=".32"/></linearGradient>
      <radialGradient id="headShade" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#101030" stop-opacity=".25"/></radialGradient>
      <radialGradient id="glow"><stop offset="0" stop-color="#fff6a8"/><stop offset=".45" stop-color="#ffd54a" stop-opacity=".55"/><stop offset="1" stop-color="#ffd54a" stop-opacity="0"/></radialGradient>
      <linearGradient id="warmG" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb04a" stop-opacity=".95"/><stop offset=".55" stop-color="#ff7a3a" stop-opacity=".25"/><stop offset="1" stop-color="#ff7a3a" stop-opacity="0"/></linearGradient>
      <radialGradient id="povG" cx=".5" cy=".5" r=".72"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".85"/></radialGradient>`;

  // thin edge light on one side of the body: drawn inside the outline, coloured by the light of the place
  const RIM_BODY = '<path d="M46 -222 Q50 -190 46 -132" fill="none"/><path d="M-1 -100 Q3 -60 0 -18" fill="none" transform="translate(25 0)"/>';
  const RIM_HEAD = '<path d="M26 -366 A62 62 0 0 1 55 -280" fill="none"/>';
  function rimPair(parent, inner) { const g1 = h("g", { "stroke-width": 6, "stroke-linecap": "round", opacity: 0 }, parent, inner), g2 = h("g", { "stroke-width": 6, "stroke-linecap": "round", opacity: 0 }, parent, inner); return [g1, g2]; }

  // ---------------------------------------------------------------- characters
  function person(a) {
    const g = h("g", {}, actorsG), flip = h("g", {}, g), body = h("g", {}, flip);
    const castId = "cs" + uid++, cast = h("g", {}, shadowG);
    flip.setAttribute("id", castId);
    const castU = a.crowd ? null : h("use", { href: "#" + castId, filter: "url(#shdSil)" }, cast);
    const shadow = h("g", {}, shadowG), shK = h("ellipse", { cx: 0, cy: 0, rx: 70, ry: 15, fill: "#0b0a18" }, shadow), shC = h("ellipse", { cx: 0, cy: 0, rx: 84, ry: 17, fill: "url(#shd)" }, shadow);
    const puppetOn = !!(a.hero && M && M.puppet);
    const legs = [0, 1].map((i) => { const l = h("g", {}, body); const x = i ? 14 : -14; l.lo = h("path", { d: "", stroke: "#000", "stroke-width": 40, ...{ "vector-effect": "non-scaling-stroke", "stroke-linecap": "round", "stroke-linejoin": "round", fill: "none" } }, l); l.lp = h("path", { d: "", stroke: a.pants, "stroke-width": 32, ...{ "vector-effect": "non-scaling-stroke", "stroke-linecap": "round", "stroke-linejoin": "round", fill: "none" } }, l); l.kn = h("path", { d: "", stroke: "#000", "stroke-width": 3, opacity: 0.16, ...{ "vector-effect": "non-scaling-stroke", "stroke-linecap": "round", fill: "none" } }, l); l.shoe = h("g", {}, l); h("path", { d: "M-14 -17 C-19 -2 -14 10 0 10 L28 10 Q43 10 43 -1 Q41 -10 27 -13 L10 -19 Z", fill: a.shoes || "#3a2a1a", ...OL }, l.shoe); h("path", { d: "M-15 6 L42 6", stroke: "#fff", "stroke-width": 3, opacity: 0.55, "stroke-linecap": "round", fill: "none" }, l.shoe); h("path", { d: "M12 -14 Q20 -7 27 -12", stroke: "#fff", "stroke-width": 2.5, opacity: 0.4, fill: "none", "stroke-linecap": "round" }, l.shoe); l.pv = [x, -104]; return l; });
    if (!puppetOn) rect(body, -17, -282, 34, 40, a.skin, { rx: 9, ...OL }); // the neck (behind the shirt and the head)
    const TORSO = "M-52 -212 Q-55 -250 -16 -250 L16 -250 Q55 -250 52 -212 L47 -120 Q46 -98 24 -98 L-24 -98 Q-46 -98 -47 -120 Z";
    h("path", { d: TORSO, fill: a.shirt, ...OL }, body); h("path", { d: TORSO, fill: "url(#bodyShade)" }, body);
    h("rect", { x: -47, y: -152, width: 94, height: 10, fill: "#000", opacity: 0.16 }, body);
    h("path", { d: "M-46 -112 H46", stroke: "#000", "stroke-width": 3, opacity: 0.18, fill: "none" }, body); // hem of the shirt
    if (!puppetOn) { h("path", { d: "M-23 -251 Q0 -219 23 -251 Z", fill: a.skin }, body); h("path", { d: "M-23 -251 Q0 -219 23 -251", fill: "none", stroke: "#000", "stroke-width": 3.4, "stroke-linecap": "round", "stroke-linejoin": "round", opacity: 0.9 }, body); h("path", { d: "M-23 -251 Q0 -219 23 -251", fill: "none", stroke: "#fff", "stroke-width": 2, opacity: 0.22, transform: "translate(0 -3)" }, body); } // the collar opening
    const rimBody = rimPair(body, RIM_BODY);
    const NSC = { "vector-effect": "non-scaling-stroke", "stroke-linecap": "round", fill: "none" };
    const armBackO = h("path", { d: "", stroke: "#000", "stroke-width": 40, ...NSC }, body), armBack = h("path", { d: "", stroke: a.shirt, "stroke-width": 30, ...NSC }, body), wristB = h("path", { d: "", stroke: a.skin, "stroke-width": 19, ...NSC }, body), handBack = circ(body, 0, 0, 15, a.skin, OL), thumbB = circ(body, 0, 0, 8, a.skin, OL); handBack.thumb = thumbB; handBack.wrist = wristB;
    const holdG = h("g", {}, body); // what the character holds (drawn behind the front arm so the hand grips it)
    const shovel = h("g", { opacity: 0 }, holdG); rect(shovel, -6, -90, 12, 255, "#a56f38", { rx: 6 }); rect(shovel, -24, -96, 48, 13, "#a56f38", { rx: 6 }); h("path", { d: "M-30 150 L30 150 L26 214 Q0 238 -26 214Z", fill: "#cfd8e3", stroke: "#6b7785", "stroke-width": 4 }, shovel);
    const head = h("g", {}, body);
    circ(head, 0, -312, 68, a.skin, OL); circ(head, 0, -312, 68, "url(#headShade)"); const blush = [circ(head, -30, -296, 15, "#ff8aa0", { opacity: 0.5 }), circ(head, 30, -296, 15, "#ff8aa0", { opacity: 0.5 })];
    const nose = h("path", { d: "M-5 -304 Q1 -296 8 -303", fill: "none", stroke: "#000", "stroke-width": 3.2, "stroke-linecap": "round", "stroke-linejoin": "round", opacity: 0.38 }, head);
    const cheeks = h("g", { opacity: 0 }, head); circ(cheeks, -52, -292, 26, a.skin, OL); circ(cheeks, 52, -292, 26, a.skin, OL);
    const eyes = h("g", {}, head); const eyeParts = [-26, 26].map((x) => { const e = h("g", {}, eyes); h("ellipse", { cx: x, cy: -326, rx: 12, ry: 15, fill: "#fff", ...OL2 }, e); const pu = circ(e, x + 3, -324, 7, "#222"); const hl = circ(e, x + 5, -328, 2.4, "#fff"); return { e, pu, hl, x }; });
    const halfLids = h("g", { opacity: 0 }, head); [-26, 26].forEach((x) => { rect(halfLids, x - 13, -343, 26, 17, a.skin); h("path", { d: `M${x - 13} -326 L${x + 13} -326`, stroke: "#000", "stroke-width": 3.5, "stroke-linecap": "round" }, halfLids); });
    const topLids = [-26, 26].map((x) => { const g2 = h("g", { opacity: 0 }, head); const r = rect(g2, x - 14, -342, 28, 0, a.skin); const ln = h("path", { d: `M${x - 14} -342 L${x + 14} -342`, stroke: "#000", "stroke-width": 3.5, "stroke-linecap": "round" }, g2); return { g: g2, r, ln, x }; });
    const lids = h("g", { opacity: 0 }, head); [-26, 26].forEach((x) => h("path", { d: `M${x - 12} -324 Q${x} -314 ${x + 12} -324`, stroke: "#222", "stroke-width": 5, fill: "none", "stroke-linecap": "round" }, lids));
    const brows = [0, 1].map(() => h("path", { d: "", stroke: "#1a1020", "stroke-width": 7, fill: "none", "stroke-linecap": "round" }, head));
    const tears = h("g", { opacity: 0 }, head); [-34, 34].forEach((x) => h("path", { d: `M${x} -306 Q${x + 9} -290 ${x} -282 Q${x - 9} -290 ${x} -306Z`, fill: "#7fd4ff", stroke: "#2a7fb8", "stroke-width": 2.5 }, tears));
    const anger = h("g", { opacity: 0 }, head); h("path", { d: "M40 -372 l10 8 l12 -12 M52 -388 l8 14 l14 -6 M40 -376 l-8 -10", stroke: "#e8202a", "stroke-width": 6, fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" }, anger); [-64, 64].forEach((x, i) => { circ(anger, x, -390, 14, "#fff", { opacity: 0.85 }); circ(anger, x + (i ? 14 : -14), -410, 9, "#fff", { opacity: 0.7 }); });
    const mouth = h("path", { d: "", fill: "#7a1f2b", stroke: "#3a0f16", "stroke-width": 4, "stroke-linejoin": "round" }, head);
    const tongue = h("path", { d: "", fill: "#ff7f8e", opacity: 0 }, head), teeth = h("path", { d: "", fill: "#fff", opacity: 0 }, head), lipLine = h("path", { d: "", fill: "none", stroke: "#3a0f16", "stroke-width": 4, "stroke-linecap": "round", "stroke-linejoin": "round", opacity: 0 }, head);
    const hc = a.hairColor || "#4a2a12";
    const style = a.hero ? "bald" : a.hair || "short"; // the person's own character shows its own face and hair
    const hairG = h("g", {}, head);
    if (style === "cap") { h("path", { d: "M-70 -356 Q-66 -404 0 -404 Q66 -404 70 -356 Z", fill: hc, ...OL }, hairG); rect(hairG, -6, -366, 96, 16, hc, { rx: 8, ...OL }); }
    else if (style === "beanie") { h("path", { d: "M-70 -334 Q-66 -400 0 -400 Q66 -400 70 -334 Z", fill: hc, ...OL }, hairG); rect(hairG, -72, -346, 144, 22, "#fff", { rx: 10, ...OL }); circ(hairG, 0, -404, 14, "#fff", OL); }
    else if (style === "bald") { /* nothing */ }
    else { h("path", { d: "M-70 -320 Q-74 -396 0 -392 Q76 -396 70 -320 Q50 -350 0 -352 Q-50 -350 -70 -320Z", fill: hc, ...OL }, hairG); if (style === "pony") { h("path", { d: "M60 -350 Q130 -340 118 -270 Q100 -300 66 -318Z", fill: hc, ...OL }, hairG); rect(hairG, 50, -352, 18, 14, "#ff4f9a", { rx: 6, ...OL2 }); } if (style === "long") { h("path", { d: "M-72 -330 Q-92 -260 -70 -220 L-52 -240 L-60 -320Z M72 -330 Q92 -260 70 -220 L52 -240 L60 -320Z", fill: hc, ...OL }, hairG); } }
    const rimHead = rimPair(head, RIM_HEAD);
    if (a.glasses) { circ(head, -26, -326, 19, "none", { stroke: "#222", "stroke-width": 4 }); circ(head, 26, -326, 19, "none", { stroke: "#222", "stroke-width": 4 }); rect(head, -8, -330, 16, 4, "#222"); }
    const armFrontO = h("path", { d: "", stroke: "#000", "stroke-width": 40, ...NSC }, body), armFront = h("path", { d: "", stroke: a.shirt, "stroke-width": 30, ...NSC }, body), wristF = h("path", { d: "", stroke: a.skin, "stroke-width": 19, ...NSC }, body), handFront = circ(body, 0, 0, 15, a.skin, OL), thumbF = circ(body, 0, 0, 8, a.skin, OL); handFront.thumb = thumbF; handFront.wrist = wristF;
    const bubble = h("text", { x: 0, y: -420, "text-anchor": "middle", "font-size": 90, "font-weight": 800, fill: "#fff", stroke: "#222", "stroke-width": 8, "paint-order": "stroke", opacity: 0 }, g);
    const pup = a.hero && M && M.puppet ? buildPuppet(a, body, holdG) : null;
    if (pup) { /* the puppet has its own face and is not outlined */ }
    else if (a.hero && M && M.face) {
      // your character's head is drawn over the cartoon face
      [eyes, lids, mouth, tongue, teeth, lipLine, nose, cheeks, brows[0], brows[1], halfLids, ...topLids.map((q) => q.g), ...blush].forEach((n) => n.setAttribute("display", "none"));
      h("image", { href: M.face, x: -84, y: -396, width: 168, height: 168, preserveAspectRatio: "xMidYMid meet" }, head);
    }
    return { cast, castU, blush, nose, topLids, tongue, teeth, lipLine, rimBody, rimHead, shadow, shK, shC, pup, g, flip, body, legs, armBack, armBackO, handBack, wristB, thumbB, armFront, armFrontO, handFront, wristF, thumbF, head, eyes, eyeParts, lids, halfLids, brows, tears, anger, hairG, mouth, cheeks, shovel, bubble, a };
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
  // the mouth: with lip sync the shape comes from the viseme (width, height, teeth, tongue); otherwise the simple open/closed mouth
  function drawMouth(o, P) {
    const V = P.vis;
    if (!V) { o.mouth.setAttribute("d", mouthPath(P.mouth, P.smile)); o.teeth.setAttribute("opacity", 0); o.tongue.setAttribute("opacity", 0); o.lipLine.setAttribute("opacity", 0); return; }
    const cy = -278, sm = clamp(P.smile, -1, 1.4), w = 26 * V.w * (1 + Math.max(0, sm) * 0.08), hh = V.h * 36;
    const cr = cy - sm * 5;
    if (hh < 2.4) {
      // closed lips (rest, M, B, P): a line that is pressed flat for the lip sounds and curved by the smile at rest
      const rest = V.rest ? 1 : 0.25;
      o.mouth.setAttribute("d", ""); o.teeth.setAttribute("opacity", 0); o.tongue.setAttribute("opacity", 0);
      const dip = 2 + sm * 9 * rest;
      o.lipLine.setAttribute("d", `M${-w} ${cr + 3} Q0 ${cy + dip + 6} ${w} ${cr + 3}`); o.lipLine.setAttribute("opacity", 1);
      return;
    }
    o.lipLine.setAttribute("opacity", 0);
    o.mouth.setAttribute("d", `M${-w} ${cr} Q0 ${cy - hh * 0.28 - 3} ${w} ${cr} Q0 ${cy + hh * 1.3} ${-w} ${cr}Z`);
    const yU = cy - hh * 0.07 - 1.5, th = Math.min(11, 3 + hh * 0.34) * (V.teeth > 0.05 ? 1 : 0);
    o.teeth.setAttribute("d", `M${-w * 0.74} ${yU - 1} Q0 ${yU - 5} ${w * 0.74} ${yU - 1} L${w * 0.66} ${yU + th} Q0 ${yU + th + 2} ${-w * 0.66} ${yU + th}Z`);
    o.teeth.setAttribute("opacity", V.teeth > 0.05 ? Math.min(1, 0.4 + V.teeth) : 0);
    const tg = V.tongue * Math.min(1, hh / 14);
    o.tongue.setAttribute("d", `M${-w * 0.5} ${cy + hh * 0.5} Q0 ${cy + hh * (0.18 + 0.5 * (1 - V.tongue * 0.6))} ${w * 0.5} ${cy + hh * 0.5} Q0 ${cy + hh * 0.78} ${-w * 0.5} ${cy + hh * 0.5}Z`);
    o.tongue.setAttribute("opacity", tg > 0.08 ? 0.95 : 0);
  }
  const SH = { x: 52, y: -228 };
  // an arm has an upper arm and a forearm: the elbow bends away from the body by what the reach needs, a hand with a thumb sits on the bare wrist
  function armPath(el, hand, sx, θ, len = 115) {
    const r = (θ * Math.PI) / 180, dx = Math.sin(r), dy = Math.cos(r), hx = sx + dx * len, hy = SH.y + dy * len, L = 58;
    const bend = Math.sqrt(Math.max(0, L * L - (len / 2) * (len / 2))) + 3;
    const ex = (sx + hx) / 2 - dy * bend, ey = (SH.y + hy) / 2 + dx * bend;
    el.setAttribute("d", `M${sx} ${SH.y} L${ex} ${ey} L${hx} ${hy}`);
    hand.setAttribute("cx", hx); hand.setAttribute("cy", hy);
    if (hand.wrist) hand.wrist.setAttribute("d", `M${ex + (hx - ex) * 0.62} ${ey + (hy - ey) * 0.62} L${hx} ${hy}`);
    if (hand.thumb) { const fx = hx - ex, fy = hy - ey, fl = Math.hypot(fx, fy) || 1, ux = fx / fl, uy = fy / fl, side = sx > 0 ? 1 : -1; hand.thumb.setAttribute("cx", hx + ux * 6 + -uy * 12 * side); hand.thumb.setAttribute("cy", hy + uy * 6 + ux * 12 * side); }
    return { x: hx, y: hy };
  }
  function applyPose(o, s) {
    const P = s.pose, a = o.a, T = M.t || 0;
    const sc = (1 - s.z * 0.25) * (a.scale || (a.crowd ? 0.56 : 0.74));
    const x = X(s.x), y = GY - s.z * 90;
    const lift = (s.y + P.hop + P.bob) * KF;
    const cr = P.crouch * 70;
    o.g.setAttribute("transform", `translate(${x} ${y - lift + cr * sc}) scale(${sc})`);
    // shadow 1: the body itself, flattened onto the floor along the light (the silhouette follows the pose: legs, arms, lean);
    // it stays on the floor when the character jumps, gets lighter and softer with height.
    // shadow 2: a small dark contact patch right under the feet.
    const air = 1 - Math.min(Math.max(lift, 0), 160) / 360;
    const hi = Math.min(Math.max(lift, 0), 200) / 200;
    if (o.castU) {
      const lean = LF.dx === 0 ? 0.3 : Math.sign(LF.dx) * Math.max(Math.abs(LF.dx) * LF.len * 1.15, 0.3);
      o.cast.setAttribute("transform", `translate(${x} ${y + 1}) scale(${sc}) matrix(1 0 ${-lean} 0.2 0 0)`);
      o.cast.setAttribute("opacity", SHOP * 0.44 * (1 - hi * 0.55));
      o.castU.setAttribute("filter", hi > 0.2 ? "url(#shdSoft)" : "url(#shdSil)");
    }
    o.shC.setAttribute("transform", "scale(0.7 0.8)");
    o.shK.setAttribute("opacity", 0);
    o.shadow.setAttribute("transform", `translate(${x} ${y + 2}) scale(${sc * air})`);
    o.shadow.setAttribute("opacity", s.y > 60 ? 0.5 : 1);
    const face = s.camera ? 1 : s.facing;
    o.flip.setAttribute("transform", `scale(${face * P.sx} ${P.sy})`);
    o.body.setAttribute("transform", `rotate(${P.lean} 0 -108) rotate(${P.spin * (a.fallDir || 1)} 0 -60)`);
    // a leg has a thigh and a shin: the knee bends when the leg swings back (walking, running) and a little when it swings forward
    { const wl = 32 * sc * CAMZ * Math.abs(P.sx);
      o.legs.forEach((l, i) => {
        const ang = i ? P.legR : P.legL, flex = Math.max(0, Math.min(78, ang < 0 ? -ang * 0.85 + 3 : ang * 0.24 + 3)), T = 52, S = 52, hx = l.pv[0], hy = l.pv[1], d2r = Math.PI / 180;
        const kx = hx + T * Math.sin(ang * d2r), ky = hy + T * Math.cos(ang * d2r), sa = (ang - flex) * d2r, ax = kx + S * Math.sin(sa), ay = ky + S * Math.cos(sa);
        const d = `M${hx} ${hy} L${kx} ${ky} L${ax} ${ay}`;
        l.lp.setAttribute("d", d); l.lo.setAttribute("d", d); l.lp.setAttribute("stroke-width", wl); l.lo.setAttribute("stroke-width", wl + OUTW);
        l.kn.setAttribute("d", `M${kx - 9} ${ky + 1} Q${kx} ${ky + 7} ${kx + 9} ${ky + 1}`); l.kn.setAttribute("stroke-width", Math.max(1.5, wl * 0.08));
        l.shoe.setAttribute("transform", `translate(${ax} ${ay - 4}) rotate(${Math.max(-30, Math.min(30, (ang - flex) * 0.55))})`);
      }); }
    const reachArm = (el, hand, sx, R = P.reach) => { const vx = R.x - sx, vy = R.y - SH.y; const len = Math.max(60, Math.min(150, Math.hypot(vx, vy))); return armPath(el, hand, sx, (Math.atan2(vx, vy) * 180) / Math.PI, len); };
    const front = P.reach || P.reachF ? reachArm(o.armFront, o.handFront, SH.x, P.reach || P.reachF) : armPath(o.armFront, o.handFront, SH.x, P.armR), back = P.reach ? reachArm(o.armBack, o.handBack, -SH.x) : armPath(o.armBack, o.handBack, -SH.x, P.armL);
    // the outline of an arm is a wider black stroke under it, drawn in screen pixels so it keeps the same thickness at every zoom
    const wpx = 30 * sc * CAMZ * Math.abs(P.sx);
    o.armFront.setAttribute("stroke-width", wpx); o.armBack.setAttribute("stroke-width", wpx); o.wristF.setAttribute("stroke-width", wpx * 0.66); o.wristB.setAttribute("stroke-width", wpx * 0.66);
    o.armFrontO.setAttribute("d", o.armFront.getAttribute("d")); o.armBackO.setAttribute("d", o.armBack.getAttribute("d"));
    o.armFrontO.setAttribute("stroke-width", wpx + OUTW); o.armBackO.setAttribute("stroke-width", wpx + OUTW);
    // rim light: the colour of the place on the side the light comes from (mirrored with the way the person faces)
    { const ls = -1 * face * (P.sx < 0 ? -1 : 1), on = !o.pup; [[o.rimBody, o.rimHead]].forEach(([b, hd]) => { [[b[0], hd[0], RIM.c1, RIM.k1, ls], [b[1], hd[1], RIM.c2, RIM.k2, -ls]].forEach(([g1, g2, c, k, sg]) => { for (const g of [g1, g2]) { g.setAttribute("stroke", c); g.setAttribute("opacity", on ? k : 0); g.setAttribute("transform", `scale(${sg} 1)`); } }); }); }
    o.head.setAttribute("transform", `translate(0 ${o.pup ? 0 : -18}) rotate(${P.tilt} 0 -250)`);
    o.hairG.setAttribute("transform", `rotate(${P.hair || 0} 0 -380)`);
    if (o.pup) {
      o.pup.limbs.forEach(({ rot, l }) => { const th = l.side === 1 ? P.armR : P.armL; const dir = l.side === 1 ? 90 - th : 90 + th; rot.setAttribute("transform", `rotate(${dir - l.baseAngle})`); });
      o.pup.hr.setAttribute("transform", `rotate(${P.tilt * 1.3 + P.mouth * 1.5 * Math.sin(T * 9)})`);
      o.pup.pw.setAttribute("transform", `rotate(${(P.legL - P.legR) * 0.05} 0 0) scale(1 ${1 + P.mouth * 0.01 + P.bob * 0.002})`);
    }
    drawMouth(o, P);
    o.cheeks.setAttribute("opacity", P.mouth > 0.2 && s.act === "eat" ? 1 : 0);
    const closed = P.eyes === 1 || P.eyes === 3 || Math.sin(T * 1.7 + a.phase) > 0.985;
    o.lids.setAttribute("opacity", closed ? 1 : 0); o.eyes.setAttribute("opacity", closed ? 0 : 1);
    o.halfLids.setAttribute("opacity", P.eyes === 4 && !closed ? 1 : 0);
    // expression details: upper lid coming down, taller or flatter eyes, blush
    o.topLids.forEach((q) => { const hgt = clamp(P.lid || 0, 0, 1) * 25; q.r.setAttribute("height", hgt); q.ln.setAttribute("d", `M${q.x - 14} ${-342 + hgt} L${q.x + 14} ${-342 + hgt}`); q.g.setAttribute("opacity", hgt > 1 && !closed ? 1 : 0); });
    o.eyeParts.forEach((e) => { const k = P.eyeH || 1; e.e.setAttribute("transform", k === 1 ? "" : `translate(0 ${-326 * (1 - k)}) scale(1 ${k})`); });
    o.blush.forEach((b) => b.setAttribute("opacity", 0.5 + 0.45 * clamp(P.cheek || 0, 0, 1) + (P.smile > 1 ? 0.1 : 0)));
    o.eyeParts.forEach((e) => { e.pu.setAttribute("r", P.eyes === 2 ? 4 : 7); e.pu.setAttribute("cx", e.x + 3 + (P.pupX || 0)); e.pu.setAttribute("cy", -324 + (P.pupY || 0)); e.hl.setAttribute("cx", e.x + 5 + (P.pupX || 0)); e.hl.setAttribute("cy", -328 + (P.pupY || 0)); });
    // eyebrows: browA slants them (positive = angry, negative = worried), browY lifts both, browR lifts the right one
    [0, 1].forEach((i) => { const sd = i ? 1 : -1, xo = sd * 38, xi = sd * 10, up = (P.browY || 0) + (i ? P.browR || 0 : 0), A2 = P.browA || 0; const yo = -352 + up - A2 * 0.35, yi = -352 + up + A2 * 0.6; o.brows[i].setAttribute("d", `M${xo} ${yo} Q${(xo + xi) / 2} ${(yo + yi) / 2 - 7} ${xi} ${yi}`); });
    o.tears.setAttribute("opacity", P.tears ? 1 : 0); if (P.tears) o.tears.setAttribute("transform", `translate(0 ${((T * 40) % 24) - 6})`);
    o.anger.setAttribute("opacity", P.anger ? 0.6 + 0.4 * Math.sin(T * 26) : 0);
    o.bubble.textContent = P.bubble; o.bubble.setAttribute("opacity", P.bubble ? 1 : 0); o.bubble.setAttribute("transform", `translate(0 ${Math.sin(T * 10) * -5})`);
    // shovel is gripped at the front hand and points along shovelPhi (0 = straight down, positive = forward)
    const sv = P.hold === "shovel" && P.shovelPhi !== undefined;
    o.shovel.setAttribute("opacity", sv ? 1 : 0);
    if (sv) o.shovel.setAttribute("transform", `translate(${front.x} ${front.y}) rotate(${-P.shovelPhi})`);
    return { front, back, sc, x, y: y - lift + cr * sc, face, P };
  }

  // ---------------------------------------------------------------- props
  const SHW = { tree: 130, house: 210, ladder: 60, sign: 62, balloons: 44, disco: 90, chest: 85, pc: 120, computer: 100, server: 78, router: 90, cloud: 0, globe: 70, phone: 54, table: 124, bulb: 50, gear: 80, rocket: 50, book: 100, wifi: 0, chip: 70, lock: 66, folder: 96 };
  const CASTP = { table: 1, tree: 1, house: 1, ladder: 1, sign: 1, chest: 1, pc: 1, computer: 1, server: 1, router: 1, globe: 1, book: 1, folder: 1, disco: 1, lock: 1, chip: 1 };
  function buildProp(p) {
    const g = h("g", {}, propsG); const o = { g, p };
    if (CASTP[p.kind]) { const pid = "pc" + uid++; g.setAttribute("id", pid); o.cast = h("g", { opacity: 0 }, shadowG); h("use", { href: "#" + pid, filter: "url(#shdSil)" }, o.cast); }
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
    const root = document.getElementById("s"); root.innerHTML = ""; svg = root; locObjs = {}; actorObjs = {}; propObjs = {};
    h("defs", {}, svg, SHARED_DEFS + `<filter id="shdSil" color-interpolation-filters="sRGB" x="-20%" y="-10%" width="140%" height="120%"><feColorMatrix type="matrix" values="0 0 0 0 0.05  0 0 0 0 0.04  0 0 0 0 0.12  0 0 0 1 0"/><feGaussianBlur stdDeviation="1.6"/></filter><filter id="shdSoft" color-interpolation-filters="sRGB" x="-25%" y="-15%" width="150%" height="130%"><feColorMatrix type="matrix" values="0 0 0 0 0.05  0 0 0 0 0.04  0 0 0 0 0.12  0 0 0 1 0"/><feGaussianBlur stdDeviation="5"/></filter><filter id="camblur" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur id="camblurS" stdDeviation="0 0"/></filter>`);
    camG = h("g", {}, svg);
    locHost = h("g", {}, camG);
    for (const b of M.beats) {
      const key = b.loc + "|" + b.tod;
      if (!locObjs[key]) { const lo = A.makeLocation(locHost, A.locOf(b.loc, story.setting), b.tod); lo.g.setAttribute("display", "none"); locObjs[key] = lo; }
    }
    world = h("g", {}, camG); shadowG = h("g", {}, world); propsG = h("g", {}, world); actorsG = h("g", {}, world); heldG = h("g", {}, world); fxG = h("g", {}, world);
    fgHost = h("g", {}, camG);
    for (const k in locObjs) for (const f of locObjs[k].fg) { fgHost.appendChild(f.el); f.el.setAttribute("display", "none"); }
    gradeMul = rect(camG, -600, -600, 1920, 2600, "#ffffff", { style: "mix-blend-mode:multiply" });
    gradeWarm = rect(camG, -600, -600, 1920, 2600, "url(#warmG)", { style: "mix-blend-mode:screen", opacity: 0 });
    ovG = h("g", {}, svg);
    ovPov = rect(ovG, 0, 0, W, H, "url(#povG)", { opacity: 0 });
    ovBarT = rect(ovG, 0, 0, W, 0, "#000"); ovBarB = rect(ovG, 0, H, W, 0, "#000");
    ovOts = h("g", { opacity: 0 }, ovG);
    for (const p of M.props) propObjs[p.id] = buildProp(p);
    window.RIG = { propObjs, actorObjs };
    for (const a of M.actors) { a.shoes = a.shoes || "#3a2a1a"; actorObjs[a.id] = person(a); }
    M.pool = { dirt: [], crumb: [], spark: [], conf: [] };
    for (let i = 0; i < 60; i++) M.pool.dirt.push(circ(fxG, 0, 0, 7 + rnd(i) * 6, i % 2 ? "#8a5a2b" : "#6b4423", { opacity: 0 }));
    for (let i = 0; i < 60; i++) M.pool.crumb.push(circ(fxG, 0, 0, 4 + rnd(i) * 4, "#e9a317", { opacity: 0 }));
    for (let i = 0; i < 24; i++) M.pool.spark.push(h("path", { d: "M0 -16 L4 -4 L16 0 L4 4 L0 16 L-4 4 L-16 0 L-4 -4Z", fill: "#fff7a8", opacity: 0 }, fxG));
    for (let i = 0; i < 50; i++) M.pool.conf.push(rect(fxG, 0, 0, 14, 8, ["#ff4f9a", "#ffd23f", "#3fd0ff", "#7bff6b", "#fff"][i % 5], { opacity: 0 }));
    shownKey = null;
    if (window.OV) window.OV.init(M);
    return M;
  };
  const GROUND_Y = (z) => GY - z * 90;
  let shownKey = null;
  A.render2d = function (tReal) {
    const t = A.visT(M, tReal), tv = t; // a freeze frame holds the picture while time goes on
    M.t = tv; const st = A.stateAt(M, tv);
    const cam = st.cam, zoom = cam.zoom, fx = X(cam.focus);
    CAMZ = zoom; M.zoom = zoom;
    const cx = 360, cyS = 700, cyW = cam.fy || 860;
    // the place of this beat
    const key = st.loc + "|" + st.tod, lo = locObjs[key];
    if (key !== shownKey) { for (const k in locObjs) { const on = k === key; locObjs[k].g.setAttribute("display", on ? "" : "none"); locObjs[k].fg.forEach((f) => f.el.setAttribute("display", on ? "" : "none")); } shownKey = key; }
    const lf = lo ? A.lightFor(lo.L, st.tod) : { mult: "#fff", warm: 0, dx: 0.38, len: 1.1 };
    RIM = lf.rim || RIM; LF = lf; SHOP = st.tod === "night" ? 0.45 : st.tod === "storm" ? 0.5 : lo && !lo.L.o ? 0.7 : 1;
    OUTW = clamp(3.4 + zoom * 1.3, 4.6, 7.6); actorsG.style.strokeWidth = OUTW + "px";
    gradeMul.setAttribute("fill", lf.mult); gradeWarm.setAttribute("opacity", lf.warm);
    // camera on the whole picture: tilt (looking up or down), roll (dutch angle), shake, blur; a little overscan hides the corners
    const os = 1 + Math.min(0.28, Math.abs(cam.roll) * 0.014 + (Math.abs(cam.shx) + Math.abs(cam.shy)) * 0.0035);
    camG.setAttribute("transform", `translate(${360 + cam.shx} ${640 + cam.shy}) rotate(${cam.roll}) scale(${os} ${os * (cam.tilt || 1)}) translate(-360 -640)`);
    if (cam.blur > 0.4) { document.getElementById("camblurS").setAttribute("stdDeviation", `${cam.blur} 0`); camG.setAttribute("filter", "url(#camblur)"); } else camG.removeAttribute("filter");
    world.setAttribute("transform", `translate(${cx} ${cyS}) scale(${zoom}) translate(${-fx} ${-cyW})`);
    if (lo) {
      lo.layers.forEach(({ el, f }) => { const ff = Math.min(f, 1), z2 = 1 + (zoom - 1) * (f >= 1 ? 1 : 0.4 + f * 0.6), bx = (cam.bgShift || 0) * (1 - ff); el.setAttribute("transform", `translate(${cx} ${cyS}) scale(${z2}) translate(${-(cx + (fx - 360) * ff) + bx} ${-cyW})`); });
      lo.fg.forEach(({ el, f }) => { const z2 = 1 + (zoom - 1) * 1.2; el.setAttribute("transform", `translate(${cx} ${cyS}) scale(${z2}) translate(${-(cx + (fx - 360) * f) - (cam.bgShift || 0) * 0.6} ${-cyW})`); });
      lo.tick(tv);
    }
    // actors (draw order: far to near)
    const order = st.actors.slice().sort((p, q) => q.z - p.z);
    order.forEach((s) => actorsG.appendChild(actorObjs[s.id].g));
    const scr = (wx, wy) => { const px = cx + (wx - fx) * zoom, py = cyS + (wy - cyW) * zoom; const dx = (px - 360) * os, dy = (py - 640) * os * (cam.tilt || 1); const r = (cam.roll * Math.PI) / 180, c = Math.cos(r), s2 = Math.sin(r); return { x: 360 + cam.shx + dx * c - dy * s2, y: 640 + cam.shy + dx * s2 + dy * c }; };
    const anchors = {};
    for (const s of st.actors) { const r = applyPose(actorObjs[s.id], s); const sc = r.sc; const dir = s.camera ? 1 : s.facing; s.hand = { x: r.x + dir * r.front.x * sc, y: r.y + r.front.y * sc }; s.px = r.x; s.py = r.y; s.sc = r.sc; if (!s.a.crowd) { const hd = scr(r.x, r.y - (o0 => (o0.pup ? 312 : 330))(actorObjs[s.id]) * sc * r.P.sy), ft = scr(r.x, r.y); anchors[s.id] = { x: ft.x, y: ft.y, hx: hd.x, hy: hd.y, r: 68 * sc * zoom * os, top: hd.y - 70 * sc * zoom * os }; } }
    window.ANCHORS = anchors;
    const info = {};
    for (const s of st.props) {
      const o = propObjs[s.id], p = s.p; o.g.setAttribute("opacity", s.vis ? 1 : 0); if (o.sh) o.sh.setAttribute("opacity", 0); if (o.cast) o.cast.setAttribute("opacity", 0); if (!s.vis) { info[s.id] = { x: X(s.x), y: GROUND_Y(s.z) }; continue; }
      const px = X(s.x), py = GROUND_Y(s.z), sc = (1 - s.z * 0.25) * s.scale * ({ chest: 0.78, food: 0.8, hole: 0.85 }[p.kind] || 1);
      info[s.id] = { x: px, y: py };
      let tx = px + (s.shake || 0), ty = py + (s.shakeY || 0), ssc = sc;
      if (A.REAL_KINDS.includes(p.kind)) {
        // real size: drawn in character units, so one unit is the same size as one unit of a person; cartoon size (phone and cup a little bigger than real)
        ssc = (1 - s.z * 0.25) * 0.74 * s.scale;
        const tb = s.on ? st.props.find((q) => q.id === s.on) : null;
        if (tb && !s.hand2) { const tsc = (1 - tb.z * 0.25) * 0.74 * tb.scale; tx = X(tb.x) + (p.ox || 0) + (s.shake || 0); ty = GROUND_Y(tb.z) - 142 * tsc + (s.shakeY || 0); ssc = tsc; }
        const holder = s.hand2 ? st.actors.find((q) => q.id === s.hand2) : null;
        if (holder && holder.hand) { const gy = { mobile: 20, cup: 13 }[p.kind] || 15; ssc = holder.sc * 1.05; tx = holder.hand.x + (s.shake || 0); ty = holder.hand.y + gy * ssc + (s.shakeY || 0); }
        p.vibNow = s.vib || 0;
      }
      if (o.g) { const want = s.hand2 ? heldG : propsG; if (o.g.parentNode !== want) want.appendChild(o.g); }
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
      if (o.cast) { const lean = LF.dx === 0 ? 0.3 : Math.sign(LF.dx) * Math.max(Math.abs(LF.dx) * LF.len * 1.15, 0.3); o.cast.setAttribute("transform", `translate(${px} ${py + 2}) matrix(1 0 ${-lean} 0.2 0 0) translate(${-px} ${-py - 2})`); o.cast.setAttribute("opacity", SHOP * 0.3 * (p.kind === "chest" ? s.rise : Math.min(1, s.popAge * 3))); }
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
    // overlays that belong to the camera: over-the-shoulder, point of view, reveal curtain
    ovPov.setAttribute("opacity", cam.pov ? 1 : 0);
    const cv = cam.cover || 0; ovBarT.setAttribute("height", cv * 640); ovBarB.setAttribute("y", H - cv * 640); ovBarB.setAttribute("height", cv * 640);
    if (cam.ots) {
      const o2 = cam.ots, sd = o2.side; ovOts.setAttribute("opacity", 1); ovOts.innerHTML = "";
      const bx = sd < 0 ? 40 : 680;
      rect(ovOts, bx - 190, 1060, 380, 320, o2.shirt, { rx: 120, stroke: "#000", "stroke-width": 7 });
      circ(ovOts, bx + sd * 10, 960, 128, o2.skin, { stroke: "#000", "stroke-width": 7 });
      h("path", { d: `M${bx - 128 + sd * 10} 950 Q${bx + sd * 10} 790 ${bx + 128 + sd * 10} 950 Q${bx + sd * 10} 1010 ${bx - 128 + sd * 10} 950Z`, fill: o2.hair, stroke: "#000", "stroke-width": 6 }, ovOts);
    } else ovOts.setAttribute("opacity", 0);
    return st;
  };
  window.render = (t) => {
    const st = A.render2d(t); window.__lastState = st; window.__M = M;
    if (window.OV) window.OV.update(t, st, M);
    const tl = document.getElementById("title"); tl.style.opacity = String(Math.max(0, Math.min(1, t * 3)) * (1 - A.seg(t, (window.TITLE_T || 2.6) - 0.5, window.TITLE_T || 2.6)));
    return 0;
  };
  window.start = (story) => { A.init2d(story); document.getElementById("title").textContent = story.title || ""; window.TITLE_T = story.titleUntil ?? 2.6; };
})();
