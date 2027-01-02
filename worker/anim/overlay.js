// Everything that is drawn on top of the picture, for both looks (2D and 3D): the captions, the transitions between beats and the
// comedy effects (sweat drops, question marks, impact stars...). It is a pure function of the time t, so every rendered frame is exact.
//   OV.init(M)            once, after the story was built
//   OV.update(t, st, M)   for every frame
(function () {
  const A = window.AN, { clamp, ease, seg, rnd } = A;
  const $ = (id) => document.getElementById(id);
  const st0 = document.createElement("style");
  st0.textContent = `
#capbox{position:absolute;left:46px;right:46px;bottom:200px;text-align:center;font-weight:900;font-family:"Open Sans",Inter,"DejaVu Sans",sans-serif;line-height:1.12;color:#fff;pointer-events:none;z-index:6}
#capbox .w{display:inline-block;white-space:nowrap;margin:0 .12em;-webkit-text-stroke:.19em #000;paint-order:stroke fill;text-shadow:0 .07em 0 #000,0 .12em .1em rgba(0,0,0,.55);will-change:transform}
#capbox .c{display:inline-block;white-space:pre}
#trn{position:absolute;inset:0;pointer-events:none;z-index:5;overflow:hidden}
#fxs{position:absolute;left:0;top:0;width:720px;height:1280px;pointer-events:none;z-index:4}
#scenewrap{position:absolute;inset:0;overflow:hidden}
#title{z-index:7}`;
  document.head.appendChild(st0);

  let M = null, capOn = true, capEl, trnEl, fxEl, wrap, built = -1, words = [], cap = null;
  const cache = {};
  const put = (el, prop, v) => { const k = prop; if (el._c === undefined) el._c = {}; if (el._c[k] !== v) { el.style[prop] = v; el._c[k] = v; } };
  const eob = (k) => { k = clamp(k); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); };
  const SAFE_ANIMS = ["pop", "fade", "typewriter", "words", "bounce", "shake", "slide"];

  function ensure() {
    const stage = $("stage");
    wrap = $("scenewrap");
    if (!$("fxs")) { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.id = "fxs"; s.setAttribute("viewBox", "0 0 720 1280"); stage.appendChild(s); }
    if (!$("trn")) { const d = document.createElement("div"); d.id = "trn"; stage.appendChild(d); }
    if (!$("capbox")) { const d = document.createElement("div"); d.id = "capbox"; stage.appendChild(d); }
    const old = $("cap"); if (old) old.style.display = "none";
    fxEl = $("fxs"); trnEl = $("trn"); capEl = $("capbox");
  }

  // ---------------------------------------------------------------- captions
  function buildCaption(b) {
    const text = String(b.caption ?? b.line ?? "").replace(/\s+/g, " ").trim();
    capEl.innerHTML = ""; words = []; cap = null; capEl._c = {};
    if (!text) return;
    const anim = SAFE_ANIMS.includes(b.capAnim) ? b.capAnim : ["pop", "bounce", "words", "slide", "pop", "typewriter", "fade"][b.i % 7];
    const casts = M.actors.filter((a) => !a.crowd);
    const spk = casts.findIndex((a) => a.id === (b.speaker || ""));
    const base = spk >= 0 && spk % 2 === 0 ? "#ffe83a" : "#ffffff";
    const ws = text.split(" ");
    const caps = ws.filter((w) => /[A-Z]{3,}/.test(w) && w === w.toUpperCase()).length;
    ws.forEach((w, i) => {
      const sp = document.createElement("span"); sp.className = "w";
      const emph = caps > 0 && caps < ws.length && /[A-Z]{3,}/.test(w) && w === w.toUpperCase();
      sp.style.color = emph ? "#ff5d73" : base;
      if (anim === "typewriter") for (const ch of w) { const c = document.createElement("span"); c.className = "c"; c.textContent = ch; sp.appendChild(c); }
      else sp.textContent = w;
      capEl.appendChild(sp); if (i < ws.length - 1) capEl.appendChild(document.createTextNode(" "));
      words.push(sp);
    });
    // font size: as large as fits in three lines inside the safe margins
    capEl.style.display = "block"; capEl.style.opacity = "0";
    let sz = 66;
    for (; sz >= 32; sz -= 2) { capEl.style.fontSize = sz + "px"; if (capEl.scrollHeight <= sz * 1.12 * 3 + 6) break; }
    const chars = text.replace(/ /g, "").length;
    capEl.style.bottom = b.capPos === "top" ? "auto" : "200px"; capEl.style.top = b.capPos === "top" ? "150px" : "auto"; capEl._c = {};
    cap = { anim, sz, start: Math.max(b.t0, b.vt.a - 0.15), end: b.t1 - 0.02, chars };
  }

  function drawCaption(t, b) {
    if (!capOn || !cap || t < cap.start || t >= cap.end) { put(capEl, "opacity", "0"); return; }
    const a = t - cap.start, vt = b.vt, span = Math.max(0.5, (vt.b - vt.a) * 0.85), n = words.length;
    let sc = 1, ty = 0, tx = 0, op = 1;
    const out = 1 - seg(t, cap.end - 0.12, cap.end); op *= out;
    switch (cap.anim) {
      case "pop": sc = 0.55 + 0.45 * eob(a / 0.24); op *= clamp(a / 0.07); break;
      case "bounce": sc = 0.55 + 0.45 * eob(a / 0.24) + 0.05 * Math.sin(a * 16) * Math.exp(-a * 4); ty = -Math.abs(Math.sin(a * 11)) * 16 * Math.exp(-a * 3.5); op *= clamp(a / 0.07); break;
      case "fade": op *= clamp(a / 0.3); break;
      case "slide": ty = (1 - ease(clamp(a / 0.28))) * 90; op *= clamp(a / 0.2); break;
      case "shake": sc = 0.6 + 0.4 * eob(a / 0.2); if (a < 0.7) { const k = Math.floor(a * 40); tx = (rnd(k) - 0.5) * 14 * (1 - a / 0.7); ty = (rnd(k + 9) - 0.5) * 10 * (1 - a / 0.7); } op *= clamp(a / 0.06); break;
      default: break;
    }
    put(capEl, "opacity", String(clamp(op)));
    put(capEl, "transform", `translate(${tx.toFixed(1)}px,${ty.toFixed(1)}px) scale(${sc.toFixed(3)})`);
    if (cap.anim === "typewriter") {
      const frac = clamp((t - vt.a) / span), total = cap.chars; let shown = Math.ceil(frac * total), k = 0;
      for (const w of words) for (const c of w.children) { c.style.opacity = k < shown ? "1" : "0"; k++; }
    } else if (cap.anim === "words") {
      words.forEach((w, i) => { const tw = vt.a + (i / n) * span, ag = t - tw; w.style.opacity = ag >= 0 ? "1" : "0"; const s = ag >= 0 ? 0.7 + 0.3 * eob(ag / 0.16) : 0.7; w.style.transform = `scale(${s.toFixed(3)})`; });
    }
  }

  // ---------------------------------------------------------------- transitions
  const TW = { fade_black: 0.22, fade: 0.2, swipe: 0.2, slide: 0.2, zoom: 0.18, whip: 0.16, blur: 0.2, glitch: 0.22, match: 0.14, reveal: 0.26 };
  function drawTransition(t, fl) {
    let tf = "", flt = fl, clip = "", op = "", html = "", bg = "";
    for (const b of M.beats) {
      if (b.i === 0 || !b.trans || b.trans === "cut") continue;
      const w = TW[b.trans] || 0.17, u = (t - b.t0) / w;
      if (u < -1 || u > 1) continue;
      const a = ease(1 - Math.abs(u)), s = u;
      switch (b.trans) {
        case "fade_black": bg = `rgba(0,0,0,${a.toFixed(3)})`; break;
        case "fade": bg = `rgba(255,255,255,${(a * 0.92).toFixed(3)})`; break;
        case "swipe": html = `<div style="position:absolute;top:0;height:100%;width:760px;left:${(s * 760).toFixed(1)}px;background:linear-gradient(90deg,#1b1630 0,#1b1630 93%,#ffd23f 93%,#ffd23f 96%,#ff5d73 96%)"></div>`; break;
        case "slide": tf = `translateX(${(u < 0 ? -(1 + u) * 720 : (1 - u) * 720).toFixed(1)}px)`; break;
        case "zoom": tf = `scale(${(1 + 1.6 * a * a).toFixed(3)})`; flt += ` blur(${(a * 7).toFixed(1)}px)`; bg = `rgba(255,255,255,${(a * 0.45).toFixed(3)})`; break;
        case "whip": tf = `translateX(${(u < 0 ? -(1 + u) * 520 : (1 - u) * 520).toFixed(1)}px)`; flt += ` blur(${(a * 16).toFixed(1)}px)`; break;
        case "blur": flt += ` blur(${(a * 20).toFixed(1)}px)`; bg = `rgba(255,255,255,${(a * 0.25).toFixed(3)})`; break;
        case "match": tf = `scale(${(1 + 0.1 * a).toFixed(3)})`; op = String(1 - 0.55 * a); break;
        case "reveal": clip = `circle(${(Math.pow(1 - a, 1.3) * 1100).toFixed(0)}px at 50% 55%)`; break;
        case "glitch": {
          const k = Math.floor(t * 30);
          tf = `translateX(${((rnd(k) - 0.5) * 60 * a).toFixed(1)}px)`; flt += ` hue-rotate(${Math.floor(rnd(k + 3) * 180 * a)}deg) saturate(${(1 + a * 1.5).toFixed(2)})`;
          for (let i = 0; i < 7; i++) { const y = rnd(k * 7 + i) * 1250, hh = 16 + rnd(k * 7 + i + 40) * 90, c = ["#00f0ff", "#ff2bd6", "#ffffff", "#111"][Math.floor(rnd(k + i * 5) * 4)]; if (rnd(k + i + 90) < a + 0.1) html += `<div style="position:absolute;left:${((rnd(k + i) - 0.5) * 120).toFixed(0)}px;width:760px;top:${y.toFixed(0)}px;height:${hh.toFixed(0)}px;background:${c};opacity:${(0.55 * a).toFixed(2)}"></div>`; }
          break;
        }
        default: break;
      }
    }
    put(wrap, "transform", tf); put(wrap, "filter", flt.trim()); put(wrap, "clipPath", clip); put(wrap, "opacity", op);
    put(trnEl, "background", bg);
    if (trnEl._h !== html) { trnEl.innerHTML = html; trnEl._h = html; }
  }

  // ---------------------------------------------------------------- comedy effects (original drawings, nothing is downloaded)
  const FONT = `font-family="Impact,'Arial Black','DejaVu Sans',sans-serif" font-weight="900" text-anchor="middle"`;
  const txt = (x, y, size, s, fill, rot = 0, sw = 0.2) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${size.toFixed(0)}" ${FONT} fill="${fill}" stroke="#000" stroke-width="${(size * sw).toFixed(1)}" stroke-linejoin="round" paint-order="stroke" transform="rotate(${rot} ${x.toFixed(1)} ${y.toFixed(1)})">${s}</text>`;
  const burst = (x, y, r, n, seed, fill, rot) => { let d = ""; for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2, rr = i % 2 ? r * 0.62 : r * (0.9 + rnd(seed + i) * 0.2); d += (i ? "L" : "M") + (x + Math.cos(a) * rr).toFixed(1) + " " + (y + Math.sin(a) * rr).toFixed(1); } return `<path d="${d}Z" fill="${fill}" stroke="#000" stroke-width="${(r * 0.07).toFixed(1)}" stroke-linejoin="round" transform="rotate(${rot} ${x.toFixed(1)} ${y.toFixed(1)})"/>`; };
  const esc = (s) => String(s).replace(/[<>&"]/g, "");

  function anchorOf(id, st) {
    const an = window.ANCHORS || {};
    return an[id] || an[st.speaker] || Object.values(an)[0] || { x: 360, y: 900, hx: 360, hy: 560, r: 80, top: 470 };
  }

  // the cut-away card: a picture of the thing the narrator explains (the real mechanism, or an imagined comparison that says so)
  function drawCut(st) {
    const c = st.cut; if (!c || st.t < (window.TITLE_T || 0)) return "";
    const k = eob(c.k), imagine = c.tag === "imagine", col = imagine ? "#f59e0b" : "#22c55e", label = imagine ? "IMAGINATION - NOT REAL" : c.tag === "real" ? "THE REAL THING" : "";
    let g = `<g transform="translate(360 285) scale(${Math.max(0.001, k).toFixed(3)}) translate(-360 -285)" opacity="${clamp(c.k * 3).toFixed(2)}">`;
    g += `<rect x="96" y="112" width="540" height="370" rx="32" fill="#000" opacity=".28"/><rect x="84" y="100" width="540" height="370" rx="32" fill="#fff8e7" stroke="${col}" stroke-width="10"/>`;
    g += `<g transform="translate(354 ${c.kind === "motor" || c.kind === "bee" ? 424 : 408}) scale(${c.kind === "motor" || c.kind === "bee" ? 1.45 : 1.12})">${A.iconSvg(c.kind, { id: "cut", text: c.text || "" }, c.age || 0)}</g>`;
    if (label) g += `<rect x="134" y="116" width="440" height="48" rx="24" fill="${col}"/><text x="354" y="150" font-size="28" ${FONT} fill="#fff" stroke="none">${esc(label)}</text>`;
    return g + "</g>";
  }
  function drawFx(t, st) {
    let s = drawCut(st), bw = false;
    for (const f of M.fx) {
      const age = t - f.t; if (age < 0 || age >= f.dur) continue;
      const p = age / f.dur, an = anchorOf(f.who, st), r = an.r, S = r / 68;
      switch (f.k) {
        case "sweat": for (let i = 0; i < 3; i++) { const x = an.hx + (i === 1 ? -1.25 : 1.2) * r + (i === 2 ? 0.45 * r : 0), y = an.top + r * 0.35 + ((age * 150 + i * 38) % 120) * S, o = clamp(1 - p * 0.6) * clamp(age * 6); s += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(0.9 * S).toFixed(2)})" opacity="${o.toFixed(2)}"><path d="M0 -26 Q22 6 0 20 Q-22 6 0 -26Z" fill="#7fd4ff" stroke="#000" stroke-width="5" stroke-linejoin="round"/><ellipse cx="-6" cy="2" rx="4" ry="7" fill="#fff" opacity=".7"/></g>`; } break;
        case "question": { const bob = Math.sin(age * 9) * 10 * S, k = eob(age / 0.25); s += txt(an.hx, an.top - 24 * S + bob, 150 * S * k + 1, "?", "#ffe83a", Math.sin(age * 6) * 8, 0.16); if (f.text) s += txt(an.hx + r * 1.7, an.top - 60 * S, 70 * S, "?", "#fff", 14, 0.18); break; }
        case "shock": { const o = 1 - seg(p, 0.55, 1); let ls = ""; for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2 + 0.2, r1 = r * (1.35 + 0.18 * Math.sin(age * 30 + i)), r2 = r * (2.1 + 0.3 * rnd(i)); ls += `<path d="M${(an.hx + Math.cos(a) * r1).toFixed(1)} ${(an.hy + Math.sin(a) * r1).toFixed(1)} L${(an.hx + Math.cos(a) * r2).toFixed(1)} ${(an.hy + Math.sin(a) * r2).toFixed(1)}" stroke="#000" stroke-width="${(9 * S).toFixed(1)}" stroke-linecap="round"/>`; } s += `<g opacity="${o.toFixed(2)}">${ls}</g>` + txt(an.hx, an.top - 20 * S, 150 * S * eob(age / 0.15) + 1, "!", "#ff4d4d", 0, 0.16); break; }
        case "impact": { const k = eob(age / 0.14), o = 1 - seg(p, 0.7, 1), cx = an.hx, cy = an.hy - r * 0.2; s += `<g opacity="${o.toFixed(2)}">${burst(cx, cy, r * 2.6 * k + 1, 9, f.beat * 3, "#ffe83a", age * 20)}${burst(cx, cy, r * 1.7 * k + 1, 8, f.beat * 3 + 50, "#ff5d3a", -age * 14)}${txt(cx, cy + r * 0.38, r * 1.1 * k + 1, esc(f.text || "BAM!").slice(0, 10), "#fff", -8, 0.16)}</g>`; break; }
        case "circle": { const k = seg(age, 0, 0.35), rx = r * 1.55, ry = r * 1.75, per = 2 * Math.PI * Math.sqrt((rx * rx + ry * ry) / 2), o = 1 - seg(p, 0.85, 1); s += `<g opacity="${o.toFixed(2)}"><ellipse cx="${an.hx.toFixed(1)}" cy="${an.hy.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="none" stroke="#e8202a" stroke-width="${(12 * S).toFixed(1)}" stroke-linecap="round" stroke-dasharray="${(per * k).toFixed(0)} ${per.toFixed(0)}" transform="rotate(-18 ${an.hx.toFixed(1)} ${an.hy.toFixed(1)})"/>`; const ka = ease(seg(age, 0.25, 0.6)); if (ka > 0) { const sx = an.hx + 330, sy = an.hy - 330 * 0.9 - 120, ex = an.hx + rx * 0.8, ey = an.hy - ry * 0.95, mx = sx + (ex - sx) * ka, my = sy + (ey - sy) * ka; s += `<path d="M${sx} ${sy} L${mx.toFixed(1)} ${my.toFixed(1)}" stroke="#e8202a" stroke-width="${(14 * S).toFixed(1)}" stroke-linecap="round"/><path d="M${mx.toFixed(1)} ${my.toFixed(1)} l${(40 * S).toFixed(1)} ${(-8 * S).toFixed(1)} M${mx.toFixed(1)} ${my.toFixed(1)} l${(10 * S).toFixed(1)} ${(-40 * S).toFixed(1)}" stroke="#e8202a" stroke-width="${(14 * S).toFixed(1)}" stroke-linecap="round"/>`; } if (f.text) s += txt(an.hx, an.hy + ry + 80 * S, 56 * S + 8, esc(f.text).slice(0, 14), "#fff", -4, 0.2); s += "</g>"; break; }
        case "meanwhile": { const k = ease(seg(age, 0, 0.25)) * (1 - ease(seg(age, f.dur - 0.3, f.dur))); s += `<g transform="translate(0 ${((k - 1) * 200).toFixed(1)})"><rect x="40" y="130" width="640" height="150" rx="18" fill="#17122a" stroke="#000" stroke-width="8"/><rect x="40" y="130" width="640" height="26" rx="12" fill="#ffd23f"/>${txt(360, 238, 74, esc(f.text || "MEANWHILE...").slice(0, 16), "#fff", 0, 0.12)}</g>`; break; }
        case "speed": { const o = 0.75 * Math.sin(Math.PI * p); for (let i = 0; i < 16; i++) { const y = rnd(i + f.beat * 11) * 1280, len = 160 + rnd(i + 30) * 360, x = (((age * 2400 * (0.7 + rnd(i + 5)) + rnd(i + 60) * 900) % 1300) - 300); s += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${len.toFixed(0)}" height="${(5 + rnd(i + 90) * 7).toFixed(0)}" rx="4" fill="#fff" opacity="${o.toFixed(2)}"/>`; } break; }
        case "flash": s += `<rect width="720" height="1280" fill="#fff" opacity="${(1 - p).toFixed(2)}"/>`; break;
        case "freeze": if (age < 0.14) s += `<rect width="720" height="1280" fill="#fff" opacity="${(0.5 * (1 - age / 0.14)).toFixed(2)}"/>`; s += `<rect x="14" y="14" width="692" height="1252" rx="26" fill="none" stroke="#fff" stroke-width="5" opacity=".55"/>`; break;
        case "bw": bw = true; break;
        case "slow": { const k = Math.sin(Math.PI * Math.min(1, p * 1.15)); s += `<defs><radialGradient id="slowG" cx=".5" cy=".5" r=".75"><stop offset=".5" stop-color="#0a1840" stop-opacity="0"/><stop offset="1" stop-color="#0a1840" stop-opacity=".75"/></radialGradient></defs><rect width="720" height="1280" fill="url(#slowG)" opacity="${k.toFixed(2)}"/><rect width="720" height="${(70 * k).toFixed(0)}" fill="#000"/><rect y="${(1280 - 70 * k).toFixed(0)}" width="720" height="${(70 * k).toFixed(0)}" fill="#000"/>`; break; }
        case "anger": { const pu = 0.5 + 0.5 * Math.sin(age * 22); s += `<rect width="720" height="1280" fill="#ff1f1f" opacity="${(0.16 * pu * Math.sin(Math.PI * p)).toFixed(3)}"/><g transform="translate(${(an.hx + r * 1.15).toFixed(1)} ${(an.top + r * 0.2).toFixed(1)}) scale(${(S * (0.9 + 0.2 * pu)).toFixed(2)})"><path d="M-30 -30 Q-8 -8 -30 14 M30 -30 Q8 -8 30 14 M-30 -30 Q-8 -8 30 -30 M-30 14 Q-8 -8 30 14" stroke="#e8202a" stroke-width="12" fill="none" stroke-linecap="round"/><path d="M-30 -30 Q-8 -8 -30 14 M30 -30 Q8 -8 30 14 M-30 -30 Q-8 -8 30 -30 M-30 14 Q-8 -8 30 14" stroke="#000" stroke-width="3" fill="none" stroke-linecap="round" opacity=".0"/></g>`; break; }
        default: break;
      }
    }
    if (fxEl._h !== s) { fxEl.innerHTML = s; fxEl._h = s; }
    return bw ? "grayscale(1) contrast(1.15)" : "";
  }

  window.OV = {
    init(m) { M = m; ensure(); built = -1; cap = null; words = []; capEl.innerHTML = ""; trnEl.innerHTML = ""; trnEl._h = ""; fxEl.innerHTML = ""; fxEl._h = ""; wrap._c = {}; trnEl._c = {}; capEl._c = {}; },
    update(t, st, m) {
      const b = M.beats.find((q) => t >= q.t0 && t < q.t1) || M.beats[M.beats.length - 1];
      if (built !== b.i) { built = b.i; buildCaption(b); }
      drawCaption(t, b);
      const fl = drawFx(t, st);
      drawTransition(t, fl);
    },
    setCaptions(on) { capOn = !!on; },
    // a real cross-fade: the worker takes a picture of the other beat and lays it over the scene with this opacity
    async setXfade(url, alpha) {
      let im = $("xf");
      if (!im) { im = document.createElement("img"); im.id = "xf"; im.style.cssText = "position:absolute;left:0;top:0;width:720px;height:1280px;z-index:3;pointer-events:none;opacity:0"; $("stage").insertBefore(im, $("fxs")); }
      if (!url) { if (im._u) { im.style.opacity = "0"; im._u = ""; } return; }
      if (im._u !== url) { im.src = url; im._u = url; try { await im.decode(); } catch (e) { /* the picture is drawn when it is ready */ } }
      im.style.opacity = String(Math.max(0, Math.min(1, alpha)));
    },
  };
  window.setCaptions = (on) => window.OV.setCaptions(on);
})();
