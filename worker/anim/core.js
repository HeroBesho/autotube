// Animation core: turns a storyboard (cast, props, beats with actions) into the exact state of the stage at any time t.
// Both the flat 2D renderer (rig2d.js) and the blocky 3D renderer (rig3d.js) draw this same state, so the same story works in both.
(function () {
  const A = (window.AN = {});
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, k) => a + (b - a) * k;
  const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const rnd = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  Object.assign(A, { clamp, lerp, ease, seg, rnd });

  const CROWD_SHIRTS = ["#e8531f", "#7b3fe0", "#2fb35a", "#e8c21f", "#d93a7b", "#1f9fe8", "#ff8a2b", "#14b8a6", "#c44ce0", "#e84a4a"];
  const CROWD_PANTS = ["#2f5fb3", "#2b2b57", "#3a3a3a", "#6b4a2a", "#1d6b4a", "#5a2d82"];
  const SKINS = ["#f2b98a", "#e9a77a", "#c98b5e", "#8d5a3b", "#ffd2b0", "#b9794f"];
  const HAIRS = ["cap", "pony", "short", "long", "bald", "beanie"];
  const SPEC = { idle: 1, walk: 1, run: 1, wave: 1, jump: 1, dance: 1, cheer: 1, clap: 1, laugh: 1, surprised: 1, scared: 1, think: 1, point: 1, sad: 1, shrug: 1, dig: 1, eat: 1, lift: 1, carry: 1, climb: 1, fall: 1, sit: 1, give: 1, drop: 1, face: 1, grow: 1, open: 1, rise: 1, appear: 1, vanish: 1, shake: 1, confetti: 1, hold: 1 };
  A.ACTIONS = Object.keys(SPEC);

  A.build = function (S) {
    const M = { S, beats: S.beats.map((b, i) => ({ ...b, i, dur: b.t1 - b.t0 })), actors: [], props: [], total: S.total || S.beats[S.beats.length - 1].t1 };
    M.face = S.face || null; M.puppet = S.puppet || null;
    for (const c of S.cast) M.actors.push({ ...c, hero: Boolean(S.face || S.puppet) && M.actors.length === 0, crowd: false, x0: c.start ?? 50, z: c.z ?? 0.12, phase: rnd(M.actors.length + 3) * 3 });
    if (S.crowd && S.crowd.count > 0) {
      const n = Math.min(12, S.crowd.count);
      for (let i = 0; i < n; i++) {
        const row = i % 2, col = Math.floor(i / 2), per = Math.ceil(n / 2);
        const x = lerp(8, 74, per > 1 ? col / (per - 1) : 0.5) + (row ? 4 : -2);
        M.actors.push({ id: "crowd" + i, name: "", crowd: true, idx: i, x0: x, z: row ? 0.62 : 0.34, skin: SKINS[i % SKINS.length], shirt: CROWD_SHIRTS[(i * 3 + 1) % CROWD_SHIRTS.length], pants: CROWD_PANTS[i % CROWD_PANTS.length], hair: HAIRS[(i * 5) % HAIRS.length], hairColor: ["#2b1b0e", "#6b3d1a", "#e8c21f", "#1f1f1f", "#c44ce0", "#d93a7b"][i % 6], phase: rnd(i + 11) * 4, face: "camera" });
      }
    }
    for (const a of M.actors) { a.acts = []; a.moves = []; }
    M.props = S.props.map((p) => ({ ...p, acts: [], x: p.x ?? 50, z: p.z ?? 0.1 }));
    const byId = (id) => M.actors.find((a) => a.id === id) || M.props.find((p) => p.id === id);
    const stageActs = [];
    for (const b of M.beats) {
      for (const act of b.acts || []) {
        const t0 = b.t0 + clamp(act.from ?? 0) * b.dur, t1 = b.t0 + clamp(act.until ?? 1) * b.dur;
        const base = { ...act, type: act.do, t0, t1: Math.max(t1, t0 + 0.2), beat: b.i };
        if (act.who === "stage") { stageActs.push(base); continue; }
        const targets = act.who === "crowd" ? M.actors.filter((a) => a.crowd) : act.who === "all" ? M.actors : [byId(act.who)].filter(Boolean);
        targets.forEach((tg, k) => {
          const copy = { ...base };
          if (tg.crowd) { copy.offset = tg.phase; copy.jitter = (k % 3) * 0.12; }
          tg.acts.push(copy);
          if (tg.moves && (copy.type === "walk" || copy.type === "run" || copy.type === "climb") && copy.to !== undefined) tg.moves.push(copy);
        });
      }
    }
    M.stageActs = stageActs;
    // movement tracks
    const targetX = (to) => {
      if (typeof to === "number") return to;
      const o = byId(to);
      return o ? (o.x0 ?? o.x ?? 50) : 50;
    };
    for (const a of M.actors) {
      a.acts.sort((p, q) => p.t0 - q.t0);
      a.moves.sort((p, q) => p.t0 - q.t0);
      let x = a.x0;
      for (const m of a.moves) {
        m.xFrom = x;
        let to = m.to;
        if (typeof to === "string") { const o = byId(to); to = o ? (o.crowd !== undefined && o.moves ? A.xAtActor(o, m.t0) : o.x ?? o.x0 ?? 50) : 50; if (o && m.gap) to += ((o.x0 ?? o.x) < x ? 1 : -1) * m.gap; }
        m.xTo = to + (m.offsetX || 0);
        x = m.xTo;
      }
    }
    M.sound = null;
    return M;
  };
  A.xAtActor = function (a, t) {
    let x = a.x0;
    for (const m of a.moves) {
      if (t < m.t0) break;
      x = t >= m.t1 ? m.xTo : lerp(m.xFrom, m.xTo, ease(seg(t, m.t0, m.t1)));
    }
    return x;
  };
  const activeAct = (a, t) => { let r = null; for (const c of a.acts) { if (c.t0 <= t && t < c.t1) r = c; } return r; };
  A.activeAct = activeAct;

  function facingAt(a, t) {
    let f = a.face === "left" ? -1 : a.face === "right" ? 1 : a.x0 < 50 ? 1 : -1, away = false, camera = a.face === "camera";
    let last = -1;
    for (const m of a.moves) if (m.t0 <= t && m.t0 >= last && m.xTo !== m.xFrom) { f = m.xTo > m.xFrom ? 1 : -1; camera = false; last = m.t0; }
    for (const c of a.acts) if (c.t0 <= t && c.t0 >= last) {
      if (c.face === "left") { f = -1; camera = false; away = false; last = c.t0; }
      else if (c.face === "right") { f = 1; camera = false; away = false; last = c.t0; }
      else if (c.face === "camera") { camera = true; away = false; last = c.t0; }
      else if (c.face === "away") { away = true; last = c.t0; }
      else if (typeof c.face === "string") { const o = M_ACTOR(a, c.face); const ox = o ? A.xAtActor(o, t) : (() => { const pr = CUR.props.find((q) => q.id === c.face); return pr ? pr.x : null; })(); if (ox !== null) { f = ox >= A.xAtActor(a, t) ? 1 : -1; camera = false; away = false; last = c.t0; } }
    }
    return { f, camera, away };
  }
  let CUR = null;
  const M_ACTOR = (a, id) => CUR.actors.find((x) => x.id === id);

  // the pose of one actor (everything the rigs need to draw it) at time t
  function poseOf(a, act, t, M, speaking) {
    const ph0 = a.phase;
    const P = { legL: Math.sin(t * 0.9 + ph0) * 1.5, legR: -Math.sin(t * 0.9 + ph0) * 1.5, armL: 9 + Math.sin(t * 1.3 + ph0) * 5, armR: 9 + Math.sin(t * 1.1 + ph0 + 1) * 5, bob: Math.sin(t * 2 + ph0) * 1.1, hop: 0, lean: Math.sin(t * 0.8 + ph0) * 1.8, tilt: Math.sin(t * 0.6 + ph0 * 1.3) * 2.2, mouth: 0, smile: 1, eyes: 0, crouch: 0, flat: 0, spin: 0, bubble: "", hold: null, shovelAng: null, y: 0, mood: "" };
    const speak = () => {
      if (!speaking) return;
      const e = Math.abs(Math.sin(t * 10.5 + ph0)) * (0.55 + 0.45 * Math.sin(t * 3.1));
      if (P.mouth < 0.15) P.mouth = 0.18 + 0.55 * e;
      P.tilt += Math.sin(t * 4.2) * 2.5; P.bob += Math.abs(Math.sin(t * 2.1)) * 1.6;
    };
    if (!act) {
      if (speaking) { speak(); P.armR = 14 + 46 * Math.max(0, Math.sin(t * 2.1 + ph0)); P.armL = 14 + 38 * Math.max(0, Math.sin(t * 1.7 + 1.5 + ph0)); P.lean += Math.sin(t * 1.4) * 2; }
      return P;
    }
    const ty = act.type, τ = t - act.t0 + (act.offset || 0), d = act.t1 - act.t0, p = clamp((t - act.t0) / d);
    const ph = a.phase + (act.jitter || 0);
    const sw = Math.sin(t * 9.5 + a.phase);
    const holdProp = act.prop ? M.props.find((q) => q.id === act.prop) : null;
    if (ty === "walk" || ty === "run" || ty === "carry") {
      const moving = act.xTo !== undefined && act.xTo !== act.xFrom;
      const run = ty === "run", spd = run ? 14 : 9.5, amp = run ? 55 : 34, s = Math.sin(t * spd + a.phase) * (moving || ty !== "carry" ? 1 : 0);
      P.legL = s * amp; P.legR = -s * amp; P.armL = -s * amp * 0.9; P.armR = s * amp * 0.9; P.bob = Math.abs(s) * (run ? 4 : 2.4); P.lean = run ? 10 : 0;
      if (holdProp && holdProp.kind === "shovel") { P.armR = 60; P.hold = "shovel"; P.shovelAng = 60; P.shovelPhi = -160; P.armL = -s * amp * 0.9; }
      else if (holdProp && (holdProp.kind === "food" || holdProp.kind === "chest")) { P.reach = { x: 64, y: -150 }; P.hold = "front"; }
      if (ty === "carry") { P.reach = { x: 64, y: -150 }; P.hold = "front"; }
      P.mouth = 0; P.smile = 1;
    } else if (ty === "wave") { P.armR = 150 + Math.sin(t * 12) * 18; P.mouth = 0.35; P.tilt = Math.sin(t * 3) * 4; }
    else if (ty === "jump") { P.hop = Math.abs(Math.sin(τ * 5.2)) * 34; P.armL = P.armR = 170; P.mouth = 0.9; P.legL = P.legR = 12; }
    else if (ty === "cheer") { P.hop = Math.abs(Math.sin(τ * 6 + ph)) * 20; P.armL = 165 + Math.sin(t * 9) * 12; P.armR = 165 - Math.sin(t * 9) * 12; P.mouth = 0.9; }
    else if (ty === "dance") { const s2 = Math.sin(τ * 8 + ph); P.hop = Math.abs(s2) * 10; P.armL = 105 + s2 * 70; P.armR = 105 - s2 * 70; P.legL = s2 * 28; P.legR = -s2 * 28; P.tilt = s2 * 9; P.lean = Math.sin(τ * 4 + ph) * 6; P.mouth = 0.5; P.bob = Math.abs(s2) * 3; }
    else if (ty === "clap") { P.armL = P.armR = 82 + Math.sin(t * 14 + ph) * 14; P.mouth = 0.5; P.hop = Math.abs(Math.sin(t * 7 + ph)) * 5; }
    else if (ty === "laugh") { P.tilt = -12 + Math.sin(t * 22) * 4; P.lean = -8; P.mouth = 0.7 + Math.sin(t * 20) * 0.25; P.bob = Math.sin(t * 22) * 1.6; P.armL = P.armR = 48; P.eyes = 1; }
    else if (ty === "surprised") { P.eyes = 2; P.mouth = 0.85; P.armL = P.armR = 125; P.hop = Math.sin(Math.min(τ / 0.3, 1) * Math.PI) * 14; P.lean = -6; P.bubble = "!"; }
    else if (ty === "scared") { P.eyes = 2; P.mouth = 0.8; P.armL = P.armR = 150; P.tilt = Math.sin(t * 38) * 4; P.legL = Math.sin(t * 40) * 6; P.legR = -P.legL; P.lean = -8; P.bubble = "!"; P.smile = -1; }
    else if (ty === "think") { P.armR = 104; P.tilt = 9; P.mouth = 0.1; P.bubble = "?"; P.lean = 3; }
    else if (ty === "point") { P.armR = 88; P.mouth = 0.3; P.lean = 3; }
    else if (ty === "sad") { P.tilt = 15; P.lean = 9; P.armL = P.armR = 4; P.smile = -1; P.mouth = 0; P.bob = Math.sin(t * 1.5) * 1.2; P.eyes = 3; }
    else if (ty === "shrug") { P.armL = P.armR = 60; P.smile = -0.4; P.tilt = Math.sin(t * 3) * 5; P.bob = Math.abs(Math.sin(t * 4)) * 3; }
    else if (ty === "sit") { P.crouch = 1; P.legL = P.legR = 86; P.armL = P.armR = 20; P.smile = a.mood === "sad" ? -1 : 1; if (act.mood === "sad") { P.smile = -1; P.tilt = 12; } }
    else if (ty === "dig") {
      const f = ((t - act.t0) / 0.8) % 1;
      const L = f < 0.5 ? ease(f / 0.5) : f < 0.62 ? 1 - ease((f - 0.5) / 0.12) : 0;
      const ang = 49 + 52 * L; P.armL = ang * 0.8; P.armR = ang; P.shovelAng = ang; P.shovelPhi = 28 + 32 * L; P.hold = "shovel"; P.lean = 8 * (1 - L); P.mouth = f > 0.5 && f < 0.7 ? 0.4 : 0;
    }
    else if (ty === "eat") {
      const pr = holdProp; let lifted = 0, chew = 0;
      const times = A.biteTimes(act);
      for (const b of times) { const dd = t - b; if (dd > -0.3 && dd < 0.5) lifted = Math.max(lifted, Math.sin(Math.PI * clamp((dd + 0.3) / 0.8))); if (dd >= 0 && dd < 0.9) chew = Math.max(chew, dd < 0.18 ? dd / 0.18 : 0.5 + 0.5 * Math.sin((dd - 0.18) * 26)); }
      const grab = ease(seg(t, act.t0, act.t0 + 0.5));
      P.armL = P.armR = lerp(30, 82, grab); P.reach = { x: lerp(110, lerp(66, 46, lifted), grab), y: lerp(-110, -150 - lifted * 108, grab) }; P.hold = "front"; P.mouth = clamp(chew); P.eyes = lifted > 0.6 ? 1 : 0; P.heldLift = lifted; P.bubble = "";
    }
    else if (ty === "lift") { const k = Math.sin(Math.PI * p); P.armL = P.armR = lerp(12, 72, k); P.lean = 16 * k; P.mouth = 0.2; }
    else if (ty === "climb") { const s = Math.sin(t * 8 + a.phase); P.legL = 28 + s * 32; P.legR = 28 - s * 32; P.armL = 150 + s * 26; P.armR = 150 - s * 26; P.bob = Math.abs(s) * 1.5; P.mouth = 0.2; }
    else if (ty === "fall") { const k = ease(seg(t, act.t0, act.t0 + 0.35)); P.spin = k * 95 * (a.fallDir || 1); P.armL = P.armR = 170 - k * 100; P.flat = k; P.mouth = 0.9; P.eyes = 2; P.bubble = "!"; }
    else if (ty === "give") { P.armR = 90; P.mouth = 0.3; }
    if (speaking && ["point", "think", "face", "shrug", "wave", "give", "surprised", "sad"].includes(ty)) { speak(); if (ty === "point") P.armL = 14 + 40 * Math.max(0, Math.sin(t * 2.3 + ph0)); }
    else if (speaking && ["walk", "run"].includes(ty)) speak();
    return P;
  }

  A.biteTimes = (act) => { const out = []; const n = act.bites || 4; for (let k = 0; k < n; k++) out.push(act.t0 + 0.7 + k * (Math.max(0.9, (act.t1 - act.t0 - 1.0) / n))); return out; };

  A.stateAt = function (M, t) {
    CUR = M;
    const S = M.S;
    const st = { t, actors: [], props: [], fx: [], bubble: [], cam: null, caption: "", beat: null };
    const beat = M.beats.find((b) => t >= b.t0 && t < b.t1) || M.beats[M.beats.length - 1];
    st.beat = beat; st.caption = beat.caption ?? beat.line ?? "";
    // actors
    const casts = M.actors.filter((q) => !q.crowd);
    const spkId = (() => { const c = beat.cam || {}; if (typeof c.focus === "string" && casts.some((q) => q.id === c.focus)) return c.focus; return casts.length ? casts[(casts.length > 1 && typeof c.focus !== "string" ? beat.i : 0) % casts.length].id : null; })();
    for (const a of M.actors) {
      let act = activeAct(a, t);
      const x = A.xAtActor(a, t), fc = facingAt(a, t);
      const pose = poseOf(a, act, t, M, !a.crowd && a.id === spkId);
      // climbing / falling height
      let y = 0;
      for (const c of a.acts) {
        if (c.type === "climb" && c.t0 <= t) { const lad = M.props.find((q) => q.id === c.prop); const h = lad ? lad.h || 150 : 150; const pp = ease(seg(t, c.t0, c.t1)); y = c.dir === "down" ? h * (1 - pp) : h * pp; }
        if (c.type === "fall" && c.t0 <= t) { const pp = seg(t, c.t0, c.t0 + 0.5); const y0 = c.fromY ?? y; y = y0 * (1 - pp * pp) + (pp >= 1 ? Math.abs(Math.sin((t - c.t0 - 0.5) * 9)) * 6 * Math.exp(-(t - c.t0 - 0.5) * 3) : 0); }
        if (c.type === "dig" && c.t0 <= t) { /* stays on ground */ }
      }
      // holding
      const heldProps = [];
      st.actors.push({ id: a.id, a, x, z: a.z, y, facing: fc.f, camera: fc.camera, away: fc.away, pose, act: act ? act.type : "idle", hop: pose.hop });
    }
    // props
    for (const p of M.props) {
      const s = { id: p.id, kind: p.kind, x: p.x, z: p.z, p, vis: !p.hidden, scale: p.scale ?? 1, open: 0, rise: p.kind === "chest" ? 0 : 1, glow: 0, size: 1, held: null, bites: 0, bitesTotal: 0, popAge: 9 };
      let appearT = -1, vanishT = 1e9;
      for (const c of M.beats.flatMap((b) => (b.acts || []).filter((q) => q.who === p.id).map((q) => ({ ...q, t0: b.t0 + clamp(q.from ?? 0) * b.dur, t1: b.t0 + clamp(q.until ?? 1) * b.dur })))) {
        const type = c.do;
        if (type === "appear" && t >= c.t0) { s.vis = true; appearT = c.t0; s.popAge = t - c.t0; }
        if (type === "vanish" && t >= c.t0) { vanishT = c.t0; }
        if (type === "open") s.open = Math.max(s.open, ease(seg(t, c.t0, c.t1)));
        if (type === "rise" && t >= c.t0) s.rise = Math.max(s.rise, ease(seg(t, c.t0, c.t1)));
        if (type === "grow") s.size = ease(seg(t, c.t0, c.t1));
        if (type === "shake") s.shake = Math.sin(t * 40) * 3 * (t >= c.t0 && t < c.t1 ? 1 : 0);
      }
      if (t >= vanishT) s.vis = false;
      if (p.kind === "chest") { if (s.rise > 0 || p.rise === false) s.vis = s.vis && true; s.glow = s.open > 0.4 ? clamp(s.open) * (p.glow === false ? 0 : 1) : 0; }
      if (p.kind === "hole") { let first = 1e9, last = -1; for (const a of M.actors) for (const c of a.acts) if (c.type === "dig" && (c.target === p.id)) { first = Math.min(first, c.t0); last = Math.max(last, c.t1); } if (last > 0) s.size = ease(seg(t, first, last)); s.vis = true; }
      // who holds it?
      let holder = null;
      for (const a of M.actors) for (const c of a.acts) if (c.prop === p.id && c.t0 <= t && (!holder || c.t0 >= holder.c.t0)) holder = { a, c };
      if (holder && ["shovel", "food"].includes(p.kind)) {
        const ht = holder.c.type;
        if (ht === "drop" || (ht !== "eat" && p.kind === "food" && t >= holder.c.t1 && holder.c.type !== "carry" && holder.c.type !== "walk")) s.held = null, s.dropAt = holder.a.id;
        else s.held = { by: holder.a.id, mode: ht, act: holder.c };
        if (ht === "drop") s.x = A.xAtActor(holder.a, t) + 14, s.dropped = true;
        if (p.kind === "shovel" && holder.c.type === "drop") { s.held = null; }
      }
      if (p.kind === "shovel" && !s.held && !holder) s.vis = !!p.onGround;
      if (p.kind === "food") {
        const eatActs = []; for (const a of M.actors) for (const c of a.acts) if (c.type === "eat" && c.prop === p.id) eatActs.push({ a, c });
        let bt = 0, total = 0; const list = [];
        for (const e of eatActs) { const times = A.biteTimes(e.c); total += times.length; for (const b of times) { const v = ease(seg(t, b, b + 0.22)); list.push(v); bt += v; } }
        s.bites = bt; s.bitesTotal = total || 1; s.biteList = list;
        if (eatActs.length && total && bt >= total - 0.001) s.vis = false;
        if (eatActs.length) { const first = eatActs[0]; s.eaterAct = first.c; if (p.from) { const fa = M.actors.find((q) => q.id === p.from); s.flight = ease(seg(t, first.c.t0 - 0.1, first.c.t0 + 0.7)); s.fromX = fa ? A.xAtActor(fa, first.c.t0) : s.x; } }
        if (p.hidden && !eatActs.length && !(M.beats.some((b) => (b.acts || []).some((q) => q.who === p.id && q.do === "appear")))) s.vis = false;
      }
      st.props.push(s);
    }
    // effects
    for (const a of M.actors) for (const c of a.acts) {
      if (c.type === "dig" && t >= c.t0 && t < c.t1 + 1) { for (let k = 0; k < 8; k++) { const T = c.t0 + 0.8 * k + 0.496; if (T < c.t1 + 0.2) { const age = t - T; if (age >= 0 && age < 0.9) for (let j = 0; j < 6; j++) st.fx.push({ kind: "dirt", at: c.target || a.id, x: a.x0 && 0, from: a.id, age, seed: k * 7 + j, life: 0.9 }); } } }
      if (c.type === "eat") for (const b of A.biteTimes(c)) { const age = t - b - 0.05; if (age >= 0 && age < 0.8) for (let j = 0; j < 6; j++) st.fx.push({ kind: "crumb", from: a.id, age, seed: j + Math.floor(b * 10), life: 0.8 }); }
    }
    for (const s of st.props) if (s.kind === "chest" && s.glow > 0) for (let i = 0; i < 9; i++) { const ph = (((t - 12) * 1.2 + i * 0.11) % 1 + 1) % 1; st.fx.push({ kind: "spark", at: s.id, age: ph, seed: i, strength: s.glow }); }
    for (const c of M.stageActs) if (c.type === "confetti" && t >= c.t0 && t < c.t1 + 2.5) for (let i = 0; i < 46; i++) { const age = t - c.t0 - A.rnd(i) * 0.6; if (age >= 0 && age < 3) st.fx.push({ kind: "confetti", age, seed: i }); }
    // camera: every beat has its own slow move (push in, drift sideways, pull out), blended smoothly from the last beat, plus a little handheld sway
    const focusOf = (b, tt) => {
      const c = b.cam || {};
      if (typeof c.focus === "number") return c.focus;
      if (c.focus && c.focus !== "all") {
        const a = M.actors.find((q) => q.id === c.focus);
        if (a) return A.xAtActor(a, tt);
        const pr = M.props.find((q) => q.id === c.focus);
        if (pr) return pr.x;
      }
      const cs = M.actors.filter((q) => !q.crowd);
      if (b.cam && b.cam.shot === "wide" && S.crowd) return 50;
      return cs.length ? cs.reduce((s2, q) => s2 + A.xAtActor(q, tt), 0) / cs.length : 50;
    };
    const camAt = (b, tt) => {
      tt = clamp(tt, b.t0, b.t1);
      const c = b.cam || {}, shot = c.shot === "close" ? 2 : c.shot === "medium" ? 1 : 0;
      const q = ease(seg(tt, b.t0, b.t1)), mode = b.i % 4, dir = b.i % 2 ? -1 : 1;
      let z = [1.1, 1.45, 1.9][shot], df = 0, yaw = 0;
      if (mode === 0) { z *= 1 + 0.15 * q; yaw = -6 + 8 * q; }
      else if (mode === 1) { z *= 1.1 - 0.04 * q; df = 8 * dir * (q - 0.5); yaw = 6 * dir * (q - 0.5) * 2; }
      else if (mode === 2) { z *= 1.16 - 0.16 * q; yaw = 5 - 9 * q; }
      else { z *= 1 + 0.08 * q; df = -7 * dir * (q - 0.5); yaw = -4 * dir * (q - 0.5) * 2; }
      const f = clamp(focusOf(b, tt) + df, 22, 78);
      return { f, z, fy: [880, 845, 800][shot], yaw };
    };
    const cur = camAt(beat, t), prev = beat.i > 0 ? camAt(M.beats[beat.i - 1], M.beats[beat.i - 1].t1) : cur, k = ease(seg(t, beat.t0, beat.t0 + 0.9));
    st.cam = { focus: lerp(prev.f, cur.f, k) + Math.sin(t * 0.7) * 0.6, zoom: lerp(prev.z, cur.z, k) * (1 + 0.012 * Math.sin(t * 0.9)), fy: lerp(prev.fy, cur.fy, k), yaw: lerp(prev.yaw, cur.yaw, k) + 2.5 * Math.sin(t * 0.45) };
    return st;
  };

  // ---------------------------------------------------------------- explainer props
  // Flat pictures that explain things (computers, servers, clouds...). One drawing is used by both looks: the 2D stage draws it as is,
  // the 3D stage stands it up as a standing board. Coordinates: the picture sits on the ground at (0,0), about 220 wide and 240 tall, y goes up as negative.
  A.ICON_KINDS = ["pc", "computer", "server", "router", "cloud", "globe", "phone", "bulb", "gear", "rocket", "book", "wifi", "chip", "lock", "folder"];
  A.iconSvg = function (kind, p, t) {
    const S = "#26303f", W = 7, a = (v) => v.toFixed(1);
    const label = p.text ? String(p.text).slice(0, 12) : "";
    const tag = label ? `<g transform="translate(0 28)"><rect x="-90" y="-4" width="180" height="40" rx="12" fill="#fff" stroke="${S}" stroke-width="5"/><text x="0" y="25" text-anchor="middle" font-size="26" font-weight="800" font-family="sans-serif" fill="${S}">${label.replace(/[<>&]/g, "")}</text></g>` : "";
    let b = "";
    if (kind === "pc") {
      const txt = label ? `<text x="-30" y="-142" text-anchor="middle" font-size="26" font-weight="800" font-family="monospace" fill="#7dffb0">${label.replace(/[<>&]/g, "")}</text>` : "";
      const bars = label ? "" : `<rect x="-80" y="-170" width="${a(50 + 40 * ((t * 0.7) % 1))}" height="8" rx="4" fill="#38bdf8"/><rect x="-80" y="-150" width="${a(70 + 20 * Math.sin(t * 2))}" height="8" rx="4" fill="#7dffb0"/><rect x="-80" y="-130" width="${a(40 + 30 * Math.sin(t * 1.3 + 1))}" height="8" rx="4" fill="#f59e0b"/>`;
      b = `<rect x="-36" y="-92" width="22" height="30" fill="#8d99aa" stroke="${S}" stroke-width="${W}"/><rect x="-62" y="-66" width="76" height="14" rx="7" fill="#aab6c6" stroke="${S}" stroke-width="${W}"/>` +
        `<rect x="-106" y="-204" width="160" height="118" rx="12" fill="#c9d3e0" stroke="${S}" stroke-width="${W}"/><rect x="-92" y="-190" width="132" height="90" rx="5" fill="#0d1b2a"/>${txt}${bars}` +
        `<rect x="-98" y="-40" width="116" height="18" rx="7" fill="#aab6c6" stroke="${S}" stroke-width="${W - 2}"/>` + [0, 1, 2, 3, 4, 5, 6].map((i) => `<rect x="${-88 + i * 15}" y="-35" width="10" height="7" rx="2" fill="#6b7a90"/>`).join("") +
        `<rect x="62" y="-198" width="50" height="170" rx="9" fill="#8d99aa" stroke="${S}" stroke-width="${W}"/><rect x="72" y="-182" width="30" height="8" rx="3" fill="#3b475a"/><circle cx="87" cy="-130" r="17" fill="#3b475a" stroke="#26303f" stroke-width="4"/><circle cx="87" cy="-130" r="${a(6 + 3 * Math.sin(t * 9))}" fill="#aab6c6"/><circle cx="87" cy="-52" r="7" fill="${Math.sin(t * 3) > -0.3 ? "#4ade80" : "#14532d"}"/>`;
    } else if (kind === "computer") {
      const txt = label ? `<text x="0" y="-128" text-anchor="middle" font-size="30" font-weight="800" font-family="monospace" fill="#7dffb0">${label.replace(/[<>&]/g, "")}</text>` : "";
      b = `<rect x="-24" y="-30" width="48" height="30" fill="#8d99aa" stroke="${S}" stroke-width="${W}"/><rect x="-60" y="-12" width="120" height="14" rx="7" fill="#aab6c6" stroke="${S}" stroke-width="${W}"/>` +
        `<rect x="-96" y="-200" width="192" height="148" rx="14" fill="#c9d3e0" stroke="${S}" stroke-width="${W}"/><rect x="-80" y="-186" width="160" height="116" rx="6" fill="#0d1b2a"/>${txt}` +
        `<rect x="-60" y="${a(-96 + Math.sin(t * 3) * 0)}" width="${a(40 + 40 * ((t * 0.7) % 1))}" height="8" rx="4" fill="#38bdf8" opacity="${label ? 0 : 1}"/><rect x="-60" y="-80" width="${a(70 + 20 * Math.sin(t * 2))}" height="8" rx="4" fill="#7dffb0" opacity="${label ? 0 : 1}"/>`;
    } else if (kind === "server") {
      for (let i = 0; i < 3; i++) { const y = -190 + i * 62; b += `<rect x="-70" y="${y}" width="140" height="52" rx="8" fill="#6b7a90" stroke="${S}" stroke-width="${W}"/>`; for (let j = 0; j < 3; j++) b += `<circle cx="${-46 + j * 22}" cy="${y + 26}" r="7" fill="${Math.sin(t * 6 + i * 2 + j * 1.3) > 0 ? "#4ade80" : "#14532d"}"/>`; b += `<rect x="14" y="${y + 18}" width="44" height="14" rx="5" fill="#3b475a"/>`; }
    } else if (kind === "router") {
      b = `<rect x="-85" y="-60" width="170" height="52" rx="14" fill="#e8edf5" stroke="${S}" stroke-width="${W}"/>` + [0, 1, 2, 3].map((i) => `<circle cx="${-48 + i * 32}" cy="-34" r="7" fill="${Math.sin(t * 7 + i * 1.9) > 0 ? "#38bdf8" : "#0b3b57"}"/>`).join("") + `<path d="M-55 -60 L-70 -150 M55 -60 L70 -150" stroke="${S}" stroke-width="10" stroke-linecap="round"/>`;
      for (let k = 0; k < 3; k++) { const r = ((t * 0.9 + k / 3) % 1); b += `<path d="M${a(-26 - r * 40)} ${a(-170 - r * 10)} Q0 ${a(-215 - r * 55)} ${a(26 + r * 40)} ${a(-170 - r * 10)}" fill="none" stroke="#38bdf8" stroke-width="7" stroke-linecap="round" opacity="${a(1 - r)}"/>`; }
    } else if (kind === "cloud") {
      b = `<g transform="translate(0 ${a(Math.sin(t * 1.5) * 6)})"><path d="M-80 -70 Q-110 -70 -108 -100 Q-106 -128 -76 -126 Q-70 -170 -24 -168 Q18 -166 26 -134 Q70 -146 84 -112 Q112 -108 108 -84 Q104 -62 80 -66 Z" fill="#fff" stroke="${S}" stroke-width="${W}" stroke-linejoin="round"/><text x="0" y="-96" text-anchor="middle" font-size="30" font-weight="800" font-family="sans-serif" fill="${S}">${label.replace(/[<>&]/g, "")}</text></g>`;
      return `<g>${b}</g>`;
    } else if (kind === "globe") {
      const rot = (t * 40) % 360;
      b = `<circle cx="0" cy="-110" r="86" fill="#3b9cff" stroke="${S}" stroke-width="${W}"/><clipPath id="gc${p.id}"><circle cx="0" cy="-110" r="82"/></clipPath><g clip-path="url(#gc${p.id})">` +
        [[-60, -140, 40], [30, -100, 46], [-20, -60, 30], [74, -150, 28]].map(([x, y, r], i) => `<ellipse cx="${a(((x + 100 + rot * 0.7) % 200) - 100)}" cy="${y}" rx="${r}" ry="${r * 0.6}" fill="#4ade80"/>`).join("") + `</g><path d="M-86 -110 H86 M0 -196 V-24" stroke="#ffffff" stroke-opacity=".35" stroke-width="4"/><rect x="-30" y="-22" width="60" height="22" rx="8" fill="#8d99aa" stroke="${S}" stroke-width="${W}"/>`;
    } else if (kind === "phone") {
      b = `<rect x="-52" y="-200" width="104" height="196" rx="20" fill="#2b3544" stroke="${S}" stroke-width="${W}"/><rect x="-42" y="-182" width="84" height="150" rx="8" fill="#0d1b2a"/><circle cx="0" cy="-18" r="7" fill="#8d99aa"/>` + (label ? `<text x="0" y="-100" text-anchor="middle" font-size="22" font-weight="800" font-family="sans-serif" fill="#7dffb0">${label.replace(/[<>&]/g, "")}</text>` : `<rect x="-30" y="-166" width="60" height="30" rx="8" fill="#38bdf8" opacity="${a(0.5 + 0.5 * Math.sin(t * 4))}"/>`);
    } else if (kind === "bulb") {
      const on = 0.6 + 0.4 * Math.sin(t * 5);
      b = `<circle cx="0" cy="-130" r="${a(100 + on * 20)}" fill="#ffe66d" opacity=".25"/><path d="M-50 -130 Q-50 -196 0 -196 Q50 -196 50 -130 Q50 -96 24 -74 L24 -58 L-24 -58 L-24 -74 Q-50 -96 -50 -130Z" fill="#ffe66d" stroke="${S}" stroke-width="${W}" stroke-linejoin="round"/><rect x="-26" y="-58" width="52" height="16" rx="6" fill="#8d99aa" stroke="${S}" stroke-width="${W - 2}"/><rect x="-18" y="-42" width="36" height="14" rx="6" fill="#8d99aa" stroke="${S}" stroke-width="${W - 2}"/>`;
    } else if (kind === "gear") {
      const teeth = 10; let d = "";
      for (let i = 0; i < teeth; i++) { const a0 = (i / teeth) * 6.2832, a1 = a0 + 0.3, a2 = a0 + 0.42 + 0.1, a3 = a0 + 0.62; const pt = (ang, r) => `${a(Math.cos(ang) * r)} ${a(Math.sin(ang) * r)}`; d += `${i ? "L" : "M"}${pt(a0, 66)} L${pt(a1, 66)} L${pt(a1 + 0.05, 92)} L${pt(a3 - 0.05, 92)} L${pt(a3, 66)} `; }
      b = `<g transform="translate(0 -100) rotate(${a(t * 40)})"><path d="${d}Z" fill="#f59e0b" stroke="${S}" stroke-width="${W}" stroke-linejoin="round"/><circle r="26" fill="#fff" stroke="${S}" stroke-width="${W}"/></g>`;
    } else if (kind === "rocket") {
      const f = 0.7 + 0.3 * Math.sin(t * 18);
      b = `<g transform="translate(0 ${a(-Math.sin(t * 2) * 6)})"><path d="M0 -210 Q50 -160 44 -70 L-44 -70 Q-50 -160 0 -210Z" fill="#f1f5f9" stroke="${S}" stroke-width="${W}" stroke-linejoin="round"/><circle cx="0" cy="-140" r="20" fill="#38bdf8" stroke="${S}" stroke-width="${W - 2}"/><path d="M-44 -90 L-78 -50 L-44 -60Z M44 -90 L78 -50 L44 -60Z" fill="#ef4444" stroke="${S}" stroke-width="${W - 2}" stroke-linejoin="round"/><path d="M-26 -68 Q0 ${a(-68 + 70 * f)} 26 -68Z" fill="#fb923c"/></g>`;
    } else if (kind === "book") {
      b = `<path d="M-96 -150 Q-48 -170 0 -146 Q48 -170 96 -150 V-30 Q48 -50 0 -26 Q-48 -50 -96 -30Z" fill="#fff" stroke="${S}" stroke-width="${W}" stroke-linejoin="round"/><path d="M0 -146 V-26" stroke="${S}" stroke-width="5"/>` + [0, 1, 2].map((i) => `<path d="M-78 ${-124 + i * 26} Q-44 ${-136 + i * 26} -14 ${-120 + i * 26} M14 ${-120 + i * 26} Q44 ${-136 + i * 26} 78 ${-124 + i * 26}" stroke="#94a3b8" stroke-width="5" fill="none" stroke-linecap="round"/>`).join("");
    } else if (kind === "wifi") {
      for (let k = 0; k < 3; k++) { const on = ((t * 1.4) % 3) > k ? 1 : 0.25; const r = 40 + k * 38; b += `<path d="M${a(-r * 0.8)} ${a(-70 - r * 0.6)} Q0 ${a(-70 - r * 1.3)} ${a(r * 0.8)} ${a(-70 - r * 0.6)}" fill="none" stroke="#38bdf8" stroke-width="14" stroke-linecap="round" opacity="${on}"/>`; }
      b += `<circle cx="0" cy="-60" r="14" fill="#38bdf8"/>`;
    } else if (kind === "chip") {
      b = `<rect x="-66" y="-170" width="132" height="132" rx="14" fill="#1e3a2f" stroke="${S}" stroke-width="${W}"/><rect x="-36" y="-140" width="72" height="72" rx="8" fill="#0f2a22" stroke="#4ade80" stroke-width="4"/>` + [0, 1, 2, 3].map((i) => `<path d="M${-48 + i * 32} -170 v-18 M${-48 + i * 32} -38 v18 M-66 ${-150 + i * 32} h-18 M66 ${-150 + i * 32} h18" stroke="#cbd5e1" stroke-width="7" stroke-linecap="round"/>`).join("") + `<circle cx="0" cy="-104" r="${a(10 + 4 * Math.sin(t * 6))}" fill="#4ade80"/>`;
    } else if (kind === "lock") {
      b = `<path d="M-40 -110 V-140 a40 40 0 0 1 80 0 V-110" fill="none" stroke="${S}" stroke-width="14" stroke-linecap="round"/><rect x="-62" y="-116" width="124" height="96" rx="14" fill="#fbbf24" stroke="${S}" stroke-width="${W}"/><circle cx="0" cy="-76" r="12" fill="${S}"/><rect x="-5" y="-72" width="10" height="26" rx="4" fill="${S}"/>`;
    } else if (kind === "folder") {
      b = `<path d="M-90 -150 H-30 L-10 -130 H90 V-30 H-90Z" fill="#fbbf24" stroke="${S}" stroke-width="${W}" stroke-linejoin="round"/><rect x="-90" y="-116" width="180" height="86" rx="8" fill="#fcd34d" stroke="${S}" stroke-width="${W}"/>`;
    }
    return `<g>${b}${kind === "cloud" ? "" : tag}</g>`;
  };

  // a cable runs along the ground from p.x to p.x2 with little blocks of data moving along it
  A.cablePulses = function (p, t) {
    const n = 5, out = [], sp = p.speed || 0.5;
    for (let i = 0; i < n; i++) out.push(((t * sp + i / n) % 1 + 1) % 1);
    return out;
  };
})();
