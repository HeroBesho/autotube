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
  const SPEC = { idle: 1, walk: 1, run: 1, wave: 1, jump: 1, dance: 1, cheer: 1, clap: 1, laugh: 1, surprised: 1, scared: 1, think: 1, point: 1, sad: 1, shrug: 1, dig: 1, eat: 1, lift: 1, carry: 1, climb: 1, fall: 1, sit: 1, give: 1, drop: 1, face: 1, grow: 1, open: 1, rise: 1, appear: 1, vanish: 1, shake: 1, confetti: 1, hold: 1, cry: 1, look: 1, angry: 1, smug: 1, tilt: 1, take: 1, put: 1, vibrate: 1 };
  A.ACTIONS = Object.keys(SPEC);
  A.LEGACY = { meadow: "meadow", town: "city_street", night: "city_street", room: "living_room" };
  A.FXDUR = { zoom: 1.1, shake: 0.55, freeze: 0.6, sweat: 1.3, question: 1.4, shock: 0.9, impact: 0.8, circle: 1.7, meanwhile: 1.8, speed: 1.0, flash: 0.25, bw: 0.8, anger: 1.2, slow: 1.0 };
  // The camera shot library: zoom, height (fy), tilt (looking up or down), roll (dutch angle) at the start and the end of a shot.
  A.SHOTS = {
    extreme_close: { z: [2.9, 3.3], fy: [748, 748] }, close: { z: [1.9, 2.0], fy: [775, 775] }, medium: { z: [1.45, 1.5], fy: [830, 830] },
    medium_wide: { z: [1.28, 1.33], fy: [860, 860] }, wide: { z: [1.1, 1.15], fy: [880, 880] }, extreme_wide: { z: [0.9, 0.86], fy: [900, 900] },
    low: { z: [1.45, 1.6], fy: [905, 885], tilt: [1.12, 1.14] }, high: { z: [1.25, 1.3], fy: [900, 930], tilt: [0.88, 0.86] },
    birds_eye: { z: [1.05, 1.1], fy: [1110, 1120], tilt: [0.56, 0.52] }, aerial: { z: [0.84, 1.18], fy: [1040, 885], tilt: [0.62, 1] },
    dutch: { z: [1.4, 1.5], fy: [830, 830], roll: [-11, -8] }, over_shoulder: { z: [1.55, 1.6], fy: [800, 800], ots: 1 }, pov: { z: [1.5, 1.65], fy: [820, 810], pov: 1 },
    tracking: { z: [1.4, 1.4], fy: [840, 840], track: 1 }, dolly_in: { z: [1.1, 1.75], fy: [860, 800] }, dolly_out: { z: [1.85, 1.1], fy: [800, 870] },
    whip_pan: { z: [1.3, 1.35], fy: [850, 850], whip: 1 }, orbit: { z: [1.5, 1.55], fy: [830, 830], orbit: 1 }, crane: { z: [1.2, 1.4], fy: [1000, 790] }, reveal: { z: [1.7, 1.15], fy: [820, 875], cover: 1 },
  };
  A.SHOT_IDS = Object.keys(A.SHOTS);
  // freeze frames hold the picture for a moment (the sound goes on)
  // slow motion: the picture runs at a fraction of the speed for a moment and stays a little behind until the beat ends (a cut hides the jump)
  A.visT = (M, t) => {
    for (const f of M.freezes || []) if (t >= f.t && t < f.t + f.dur) return f.t;
    for (const f of M.slows || []) if (t >= f.t && t < f.end) return t - (t < f.t + f.dur ? (t - f.t) : f.dur) * (1 - f.rate);
    return t;
  };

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
    // where and when every beat takes place (a beat keeps the place of the one before it unless it names a new one)
    let curLoc = S.loc || A.LEGACY[S.setting] || "meadow", curTod = S.tod || (S.setting === "night" ? "night" : "day");
    for (const b of M.beats) { if (b.loc) curLoc = b.loc; if (b.tod) curTod = b.tod; b.loc = curLoc; b.tod = curTod; b.vt = b.vt || { a: b.t0 + 0.3, b: b.t1 - 0.45 }; }
    // comedy effects and the times at which they happen
    M.fx = []; M.freezes = []; M.slows = [];
    for (const b of M.beats) for (const f of b.fx || []) {
      const e = { ...f, t: b.t0 + clamp(f.at ?? 0.5, 0, 0.95) * b.dur, dur: A.FXDUR[f.k] || 1, beat: b.i };
      if (e.k === "slow") {
        // only after the voice has finished, and inside the beat
        e.t = Math.max(e.t, b.vt.b - 0.05); e.end = b.t1; e.dur = Math.min(e.dur, b.t1 - 0.03 - e.t); e.rate = 0.3;
        if (e.dur < 0.25) continue;
        M.slows.push(e);
      }
      M.fx.push(e); if (e.k === "freeze") M.freezes.push(e);
    }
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
    const P = { legL: Math.sin(t * 0.9 + ph0) * 1.5, legR: -Math.sin(t * 0.9 + ph0) * 1.5, armL: 9 + Math.sin(t * 1.3 + ph0) * 5, armR: 9 + Math.sin(t * 1.1 + ph0 + 1) * 5, bob: Math.sin(t * 2 + ph0) * 1.1, hop: 0, lean: Math.sin(t * 0.8 + ph0) * 1.8, tilt: Math.sin(t * 0.6 + ph0 * 1.3) * 2.2, mouth: 0, smile: 1, eyes: 0, crouch: 0, flat: 0, spin: 0, bubble: "", hold: null, shovelAng: null, y: 0, mood: "", browA: 0, browY: 0, browR: 0, sy: 1, sx: 1, hair: 0, pupX: 0, pupY: 0, tears: 0, anger: 0, lid: 0, eyeH: 1, cheek: 0, vis: null };
    // a personality shows in how somebody stands and looks even when nothing special happens
    const tr = a.trait;
    if (tr === "nervous") { P.armL += Math.sin(t * 17 + ph0) * 5; P.tilt += Math.sin(t * 5 + ph0) * 1.6; P.pupX = Math.sin(t * 2.6 + ph0) * 5; P.browA = -9; P.smile = -0.15; P.bob += Math.sin(t * 9) * 0.3; }
    else if (tr === "overconfident") { P.lean -= 4; P.browR = -7; P.smile = 1.25; P.tilt += 3; P.armL = 20; }
    else if (tr === "serious") { P.smile = 0; P.armL = P.armR = 7; P.bob *= 0.4; P.browA = 8; P.tilt *= 0.4; }
    else if (tr === "dumb") { P.tilt += 9; P.mouth = 0.2; P.pupX = 3; P.pupY = -2; P.smile = 0.8; }
    else if (tr === "sarcastic") { P.browR = -9; P.smile = 0.45; P.eyes = 4; P.tilt += 4; }
    else if (tr === "dramatic") { P.armL += Math.max(0, Math.sin(t * 1.5 + ph0)) * 10; P.browY = -4; }
    { // facial expression of this moment (the actions below still win when they set the face themselves)
      const ex = A.exprAt(M, a, t);
      if (ex) {
        P.browA += ex.browA; P.browY += ex.browY; P.browR += ex.browR; P.smile = ex.smile === 0 && tr ? P.smile : ex.smile; P.lid = ex.lid; P.eyeH = ex.eyeH; P.cheek = ex.cheek;
        P.pupX += ex.pupX; P.pupY += ex.pupY; P.tilt += ex.tilt; P.lean += ex.lean; P.tears = Math.max(P.tears, ex.tears); P.anger = Math.max(P.anger, ex.anger);
        if (ex.mouth > 0.02 && P.mouth < ex.mouth) P.mouth = ex.mouth;
        if (ex.eyes) P.eyes = ex.eyes;
      }
    }
    const speak = () => {
      if (!speaking) return;
      if (tr === "dramatic") { P.armR += 18; P.armL += 12; }
      const lip = A.lipAt(M.curBeat, t);
      if (lip) {
        // real lip sync: the shape comes from the words and the audio; silence means a closed mouth
        if (P.mouth < 0.15) { P.mouth = lip.open; P.vis = lip; }
        P.browY -= lip.emph * 3; P.tilt += Math.sin(t * 3.4 + ph0) * 1.4 + lip.emph * 1.5; P.bob += lip.open * 1.2;
        return;
      }
      const e = Math.abs(Math.sin(t * 10.5 + ph0)) * (0.55 + 0.45 * Math.sin(t * 3.1));
      if (P.mouth < 0.15) P.mouth = 0.18 + 0.55 * e;
      P.tilt += Math.sin(t * 4.2) * 2.5; P.bob += Math.abs(Math.sin(t * 2.1)) * 1.6;
    };
    if (!act) {
      P.hair = -P.tilt * 0.6 - P.lean * 0.4 + Math.sin(t * 3.2 + ph0) * 2;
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
    else if (ty === "jump") {
      const ant = clamp(τ / 0.16);
      if (τ < 0.16) { P.crouch = 0.55 * ant; P.sy = 1 - 0.14 * ant; P.sx = 1 + 0.1 * ant; P.armL = P.armR = -10 * ant; }
      else { const jt = τ - 0.16; P.hop = Math.abs(Math.sin(jt * 5.2)) * 34; P.armL = P.armR = 150 + 20 * Math.min(1, jt * 5); P.legL = P.legR = 12; const h2 = P.hop; P.sy = h2 > 4 ? 1 + 0.09 * Math.min(1, h2 / 20) : 0.9; P.sx = 2 - P.sy - 0.02; P.browY = -8; }
      P.mouth = 0.9;
    }
    else if (ty === "cheer") { P.hop = Math.abs(Math.sin(τ * 6 + ph)) * 20; P.armL = 165 + Math.sin(t * 9) * 12; P.armR = 165 - Math.sin(t * 9) * 12; P.mouth = 0.9; }
    else if (ty === "dance") { const s2 = Math.sin(τ * 8 + ph); P.hop = Math.abs(s2) * 10; P.armL = 105 + s2 * 70; P.armR = 105 - s2 * 70; P.legL = s2 * 28; P.legR = -s2 * 28; P.tilt = s2 * 9; P.lean = Math.sin(τ * 4 + ph) * 6; P.mouth = 0.5; P.bob = Math.abs(s2) * 3; }
    else if (ty === "clap") { P.armL = P.armR = 82 + Math.sin(t * 14 + ph) * 14; P.mouth = 0.5; P.hop = Math.abs(Math.sin(t * 7 + ph)) * 5; }
    else if (ty === "laugh") { P.browY = -5; P.tilt = -12 + Math.sin(t * 22) * 4; P.lean = -8; P.mouth = 0.7 + Math.sin(t * 20) * 0.25; P.bob = Math.sin(t * 22) * 1.6; P.armL = P.armR = 48; P.eyes = 1; }
    else if (ty === "surprised") { P.browY = -14; P.eyes = 2; P.mouth = 0.85; P.armL = P.armR = 125; P.hop = Math.sin(Math.min(τ / 0.3, 1) * Math.PI) * 14; P.lean = -6; P.bubble = "!"; }
    else if (ty === "scared") { P.browA = -13; P.browY = -10; P.eyes = 2; P.mouth = 0.8; P.armL = P.armR = 150; P.tilt = Math.sin(t * 38) * 4; P.legL = Math.sin(t * 40) * 6; P.legR = -P.legL; P.lean = -8; P.bubble = "!"; P.smile = -1; }
    else if (ty === "think") { P.browR = -10; P.pupX = 5; P.pupY = -4; P.armR = 104; P.tilt = 9; P.mouth = 0.1; P.bubble = "?"; P.lean = 3; }
    else if (ty === "point") { P.armR = 88; P.mouth = 0.3; P.lean = 3; }
    else if (ty === "sad") { P.browA = -14; P.tilt = 15; P.lean = 9; P.armL = P.armR = 4; P.smile = -1; P.mouth = 0; P.bob = Math.sin(t * 1.5) * 1.2; P.eyes = 3; }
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
    else if (ty === "cry") { P.browA = -15; P.tilt = 14; P.lean = 8; P.eyes = 1; P.smile = -1; P.mouth = 0.45 + Math.sin(t * 18) * 0.2; P.bob = Math.sin(t * 14) * 1.8; P.armR = 118; P.armL = 40; P.tears = 1; }
    else if (ty === "look") { P.tilt = Math.sin(t * 1.5 + ph0) * 11; P.pupX = Math.sin(t * 1.5 + ph0) * 8; P.lean = Math.sin(t * 1.5 + ph0) * 3; P.browY = -4; }
    else if (ty === "angry") { P.browA = 17; P.lean = 9; P.smile = -1; P.mouth = 0.25; P.armL = P.armR = 28; P.bob = Math.sin(t * 22) * 1.3; P.anger = 1; P.tilt = Math.sin(t * 23) * 1.5; }
    else if (ty === "smug") { P.browR = -12; P.browA = 5; P.eyes = 4; P.smile = 1.3; P.lean = -5; P.tilt = 7; P.armL = P.armR = 18; }
    else if (ty === "tilt") { P.tilt = 17 * Math.min(1, τ * 3); P.browR = -9; P.bubble = "?"; P.pupX = 4; P.smile = -0.2; P.mouth = 0.1; }
    if (speaking && ["point", "think", "face", "shrug", "wave", "give", "surprised", "sad"].includes(ty)) { speak(); if (ty === "point") P.armL = 14 + 40 * Math.max(0, Math.sin(t * 2.3 + ph0)); }
    else if (speaking && ["walk", "run"].includes(ty)) speak();
    P.hair = -P.tilt * 0.6 - P.lean * 0.4 + Math.sin(t * 3.2 + ph0) * 2 - P.hop * 0.12;
    return P;
  }

  A.biteTimes = (act) => { const out = []; const n = act.bites || 4; for (let k = 0; k < n; k++) out.push(act.t0 + 0.7 + k * (Math.max(0.9, (act.t1 - act.t0 - 1.0) / n))); return out; };


  // ---------------------------------------------------------------- mouth shapes (lip sync) and facial expressions
  // one row per viseme, in the order of worker/animlip.ts (X A E I O U M F L T S R W): [width, height, teeth, tongue]
  A.VIS = [[1, 0, 0, 0], [0.95, 1, 0, 0.5], [1.15, 0.5, 0.6, 0.2], [1.2, 0.3, 1, 0], [0.55, 0.9, 0, 0.3], [0.42, 0.6, 0, 0.2], [0.9, 0, 0, 0], [1, 0.25, 1, 0], [0.95, 0.55, 0.5, 1], [1, 0.35, 0.7, 0.8], [1.05, 0.2, 1, 0], [0.6, 0.45, 0, 0.2], [0.38, 0.4, 0, 0]];
  // the mouth of a speaking beat at time t: blends from the previous shape to the current one in about 60 ms
  A.lipAt = function (beat, t) {
    const L = beat && beat.lip;
    if (!L || !L.length || !beat.vt) return null;
    const tt = t - beat.vt.a;
    if (tt < -0.05 || tt > beat.vt.b - beat.vt.a + 0.2) return { w: 1, h: 0, teeth: 0, tongue: 0, open: 0, rest: true, emph: 0 };
    let lo = 0, hi = L.length - 1, i = -1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (L[mid][0] <= tt) { i = mid; lo = mid + 1; } else hi = mid - 1; }
    const shape = (k) => { if (!k) return [1, 0, 0, 0]; const v = A.VIS[k[1]] || A.VIS[0]; return [v[0], v[1] * k[2], v[2], v[3]]; };
    const cur = i >= 0 ? L[i] : null, prev = i > 0 ? L[i - 1] : null;
    const b = cur ? ease(seg(tt, cur[0] - 0.015, cur[0] + 0.055)) : 1;
    const c = shape(cur), pv = shape(prev);
    const m = c.map((x, j) => lerp(pv[j], x, b));
    return { w: m[0], h: m[1], teeth: m[2], tongue: m[3], open: clamp(m[1] * 1.1), rest: !cur || cur[1] === 0, emph: cur && cur[2] > 0.85 ? 1 : 0 };
  };
  // face settings of every expression: brows (A slant, Y lift, R one brow), eyes (0 normal, 1 closed, 2 wide, 3 happy-closed), lid (upper lid down),
  // eyeH (eye height), smile, mouth (open), cheek (blush), pupil direction, head tilt, lean
  A.EXPR_NAMES = ["neutral", "happy", "very_happy", "sad", "angry", "furious", "confused", "curious", "surprised", "shocked", "scared", "nervous", "embarrassed", "suspicious", "disgusted", "laughing", "crying", "thinking", "bored", "sleepy", "excited", "sarcastic", "smug", "unimpressed"];
  A.EXPR = {
    neutral: {},
    happy: { smile: 1, browY: -3, cheek: 0.5 },
    very_happy: { smile: 1.3, browY: -6, mouth: 0.3, cheek: 1, lean: -2, eyeH: 1.05 },
    sad: { smile: -1, browA: -13, browY: -2, tilt: 9, lean: 5, lid: 0.25, eyeH: 0.92 },
    angry: { browA: 14, smile: -0.7, lid: 0.3, lean: 4 },
    furious: { browA: 19, smile: -1, lid: 0.4, lean: 8, mouth: 0.3, anger: 1 },
    confused: { browR: -11, browA: -4, smile: -0.2, tilt: 10, pupX: 4, pupY: -1 },
    curious: { browY: -6, browR: -4, tilt: 7, smile: 0.3, pupX: 4, eyeH: 1.1 },
    surprised: { browY: -14, eyes: 2, mouth: 0.6, lean: -4, eyeH: 1.2 },
    shocked: { browY: -18, eyes: 2, mouth: 0.95, lean: -8, eyeH: 1.3, tilt: -3 },
    scared: { browA: -14, browY: -10, eyes: 2, mouth: 0.5, smile: -0.6, tilt: -3, eyeH: 1.15 },
    nervous: { browA: -9, smile: -0.15, pupX: 5, lid: 0.1 },
    embarrassed: { browA: -8, smile: 0.35, tilt: 8, cheek: 1, pupX: -5, pupY: 4, lean: 4 },
    suspicious: { browA: 6, browR: -6, lid: 0.45, smile: -0.1, pupX: 6, eyeH: 0.85 },
    disgusted: { browA: 8, browY: 2, smile: -0.8, lid: 0.25, mouth: 0.12, tilt: -5, lean: -4 },
    laughing: { smile: 1.3, mouth: 0.7, eyes: 3, browY: -5, cheek: 1, lean: -5 },
    crying: { smile: -1, browA: -15, eyes: 1, mouth: 0.45, tears: 1, tilt: 12 },
    thinking: { browR: -9, pupX: 5, pupY: -4, tilt: 8, smile: -0.05 },
    bored: { lid: 0.55, smile: -0.2, browY: 3, tilt: 6, pupX: -3, eyeH: 0.8 },
    sleepy: { lid: 0.75, smile: 0, tilt: 10, lean: 5, eyeH: 0.75, browY: 3 },
    excited: { smile: 1.3, browY: -9, eyeH: 1.15, mouth: 0.3, cheek: 0.8, lean: -3 },
    sarcastic: { browR: -9, lid: 0.3, smile: 0.5, tilt: 5, pupX: -3 },
    smug: { lid: 0.35, smile: 0.9, browR: -5, tilt: 5, lean: -4 },
    unimpressed: { lid: 0.5, smile: -0.05, browY: 2, eyeH: 0.8 },
  };
  const EX_KEYS = ["browA", "browY", "browR", "smile", "mouth", "lid", "eyeH", "cheek", "pupX", "pupY", "tilt", "lean", "tears", "anger", "eyes"];
  const EX_DEF = { eyeH: 1, smile: 0.6 };
  // where the expression of one actor is at time t: it changes at the start of the beat that names it and slides over 0.25 s
  A.exprAt = function (M, a, t) {
    let cur = null, prev = null;
    for (const b of M.beats) {
      const e = b.emo && b.emo[a.id];
      if (!e || !A.EXPR[e]) continue;
      const t0 = b.t0 + 0.04;
      if (t0 <= t) { prev = cur; cur = { name: e, t0 }; } else break;
    }
    if (!cur) return null;
    const cv = A.EXPR[cur.name], pv = prev ? A.EXPR[prev.name] : A.EXPR.neutral;
    const k = ease(seg(t, cur.t0, cur.t0 + 0.25));
    const out = {};
    for (const key of EX_KEYS) { const d = EX_DEF[key] ?? 0; const x = pv[key] ?? d, y = cv[key] ?? d; out[key] = key === "eyes" ? (k > 0.5 ? y : x) : lerp(x, y, k); }
    return out;
  };


  // ---------------------------------------------------------------- objects in the hand (phone, cup, book), on tables, vibration
  // A handy object has a state that only depends on the actions that name it: "take" (reach, grab, lift), "hold", "put" (lower it onto a table or the floor).
  A.HANDY = ["mobile", "cup", "book"];
  A.REAL_KINDS = ["mobile", "cup", "table"];
  A.handy = function (M, p, t) {
    let last = null;
    for (const a of M.actors) for (const c of a.acts) if (c.prop === p.id && (c.type === "take" || c.type === "hold" || c.type === "put") && c.t0 <= t && (!last || c.t0 >= last.c.t0)) last = { a, c };
    const rest = { table: p.on || null, x: p.x, z: p.z };
    if (!last) return { by: null, mode: null, k: 0, rest, actor: null };
    const { a, c } = last, ty = c.type;
    if (ty === "take") { const k = seg(t, c.t0, c.t0 + 0.75); return { by: k >= 0.55 ? a.id : null, actor: a.id, mode: "take", k, rest }; }
    if (ty === "hold") return { by: a.id, actor: a.id, mode: "hold", k: seg(t, c.t0, c.t0 + 0.35), rest };
    const k = seg(t, c.t0, c.t0 + 0.8);
    if (k < 0.6) return { by: a.id, actor: a.id, mode: "put", k, rest };
    const tb = c.target && M.props.find((q) => q.id === c.target && q.kind === "table") ? c.target : null;
    const fc = A.xAtActor(a, t);
    return { by: null, actor: t < c.t0 + 1.1 ? a.id : null, mode: "put", k, rest: { table: tb, x: tb ? M.props.find((q) => q.id === tb).x : fc + 7, z: tb ? M.props.find((q) => q.id === tb).z : a.z } };
  };
  // the arm of the person who reaches for, carries or puts down an object
  A.heldPose = function (P, a, t, M) {
    for (const p of M.props) {
      if (!A.HANDY.includes(p.kind)) continue;
      const H = A.handy(M, p, t);
      if (H.actor !== a.id) continue;
      if (H.mode === "take") {
        const e = seg(H.k, 0, 0.55), g = ease(seg(H.k, 0.55, 1));
        P.reachF = { x: lerp(lerp(70, 128, ease(e)), 100, g), y: lerp(lerp(-150, -122, ease(e)), -190, g) }; P.lean += 7 * e * (1 - g);
      } else if (H.mode === "hold" && H.by === a.id) {
        P.reachF = { x: 100, y: lerp(-150, -190, ease(H.k)) };
        if (p.kind === "mobile") { P.pupY = Math.max(P.pupY || 0, 0.6); P.tilt += 4; }
      } else if (H.mode === "put") {
        const k = ease(seg(H.k, 0, 0.6));
        if (H.by === a.id) { P.reachF = { x: lerp(100, 128, k), y: lerp(-190, -120, k) }; P.lean += 6 * k; }
        else P.reachF = { x: 128, y: -120 };
      } else if (H.by === a.id) { P.reachF = { x: 100, y: -190 }; }
    }
    return P;
  };

  A.stateAt = function (M, t) {
    CUR = M;
    const S = M.S;
    const st = { t, actors: [], props: [], fx: [], bubble: [], cam: null, caption: "", beat: null };
    const beat = M.beats.find((b) => t >= b.t0 && t < b.t1) || M.beats[M.beats.length - 1];
    M.curBeat = beat; st.beat = beat; st.caption = beat.caption ?? beat.line ?? "";
    // actors
    const casts = M.actors.filter((q) => !q.crowd);
    const spkId = (() => { if (beat.speaker && casts.some((q) => q.id === beat.speaker)) return beat.speaker; const c = beat.cam || {}; if (typeof c.focus === "string" && casts.some((q) => q.id === c.focus)) return c.focus; return casts.length ? casts[(casts.length > 1 && typeof c.focus !== "string" ? beat.i : 0) % casts.length].id : null; })();
    if (beat.cut && A.ICON_KINDS.includes(beat.cut.kind)) { const a0 = beat.t0 + (beat.cut.at ?? 0.12) * beat.dur, a1 = beat.t0 + (beat.cut.until ?? 0.94) * beat.dur; if (t >= a0 && t < a1) st.cut = { ...beat.cut, k: Math.min(1, (t - a0) / 0.22, (a1 - t) / 0.18), age: t - a0 }; }
    st.speaker = spkId; const inVoice = t >= beat.vt.a - 0.05 && t <= beat.vt.b + 0.1;
    for (const a of M.actors) {
      let act = activeAct(a, t);
      const x = A.xAtActor(a, t), fc = facingAt(a, t);
      const pose = A.heldPose(poseOf(a, act, t, M, !a.crowd && a.id === spkId && inVoice), a, t, M);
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
        if (type === "vibrate" && t >= c.t0 && t < c.t1) { const env = Math.min(1, (t - c.t0) / 0.08, (c.t1 - t) / 0.12); s.vib = Math.max(s.vib || 0, env); s.shake = Math.sin(t * 78) * 2.6 * env; s.shakeY = Math.cos(t * 91) * 1.6 * env; }
      }
      if (t >= vanishT) s.vis = false;
      if (p.kind === "chest") { if (s.rise > 0 || p.rise === false) s.vis = s.vis && true; s.glow = s.open > 0.4 ? clamp(s.open) * (p.glow === false ? 0 : 1) : 0; }
      if (p.kind === "hole") { let first = 1e9, last = -1; for (const a of M.actors) for (const c of a.acts) if (c.type === "dig" && (c.target === p.id)) { first = Math.min(first, c.t0); last = Math.max(last, c.t1); } if (last > 0) s.size = ease(seg(t, first, last)); s.vis = true; }
      if (A.HANDY.includes(p.kind) || p.on) {
        const H = A.handy(M, p, t);
        s.hand2 = H.by; s.on = H.rest.table; s.x = H.rest.x; s.z = H.rest.z;
      }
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
    // ------------------------------------------------------------ camera
    // Every beat names a shot from the library (A.SHOTS), may add a move (push, pull, pan, tilt), a speed and an easing, and may cut to a second shot (a reaction).
    const focusOf = (b, tt, id) => {
      const c = b.cam || {}, f = id !== undefined ? id : c.focus;
      if (typeof f === "number") return f;
      if (f && f !== "all") {
        const a = M.actors.find((q) => q.id === f);
        if (a) return A.xAtActor(a, tt);
        const pr = M.props.find((q) => q.id === f);
        if (pr) return pr.x;
      }
      const cs = M.actors.filter((q) => !q.crowd);
      if (b.cam && (b.cam.shot === "wide" || b.cam.shot === "extreme_wide") && S.crowd) return 50;
      return cs.length ? cs.reduce((s2, q) => s2 + A.xAtActor(q, tt), 0) / cs.length : 50;
    };
    const otherCast = (id, tt) => { const me = M.actors.find((q) => q.id === id); const others = M.actors.filter((q) => !q.crowd && q.id !== id); if (!me || !others.length) return null; const mx = A.xAtActor(me, tt); return others.sort((p, q) => Math.abs(A.xAtActor(p, tt) - mx) - Math.abs(A.xAtActor(q, tt) - mx))[0]; };
    const camAt = (b, tt) => {
      tt = clamp(tt, b.t0, b.t1);
      const c = b.cam || {};
      let spec = c, t0 = b.t0, t1 = b.t1;
      if (c.then) { const tc = b.t0 + clamp(c.then.at ?? 0.6, 0.25, 0.85) * b.dur; if (tt >= tc) { spec = { ...c.then, move: c.then.move || "none", ease: c.ease }; t0 = tc; } else t1 = tc; }
      const shot = A.SHOTS[spec.shot] || A.SHOTS.medium;
      const dur = Math.max(0.3, t1 - t0), raw = clamp((tt - t0) / dur), speed = clamp(spec.speed || 1, 0.3, 3);
      const q = spec.ease === "abrupt" ? 1 - Math.pow(1 - raw, 4) : spec.ease === "linear" ? raw : ease(raw);
      let z = lerp(shot.z[0], shot.z[1], q), fy = lerp(shot.fy[0], shot.fy[1], q);
      const tilt = shot.tilt ? lerp(shot.tilt[0], shot.tilt[1], q) : 1;
      let roll = shot.roll ? lerp(shot.roll[0], shot.roll[1], q) * (b.i % 2 ? -1 : 1) : 0;
      const out = { f: 0, z, fy, tilt, roll, blur: 0, bgShift: 0, ots: null, pov: 0, cover: 0 };
      // optional move on top of the shot
      let mv = spec.move || "";
      if (!mv && shot.z[0] === shot.z[1]) mv = ["push", "drift", "pull", "drift"][b.i % 4];
      let dfoc = 0;
      if (mv === "push") z *= 1 + 0.16 * speed * q; else if (mv === "pull") z *= 1 + 0.16 * speed * (1 - q);
      else if (mv === "pan_left") dfoc = (0.5 - q) * 18 * speed; else if (mv === "pan_right") dfoc = (q - 0.5) * 18 * speed;
      else if (mv === "tilt_up") fy += lerp(40, -40, q) * speed; else if (mv === "tilt_down") fy += lerp(-40, 40, q) * speed;
      else if (mv === "drift") dfoc = 8 * (b.i % 2 ? -1 : 1) * (q - 0.5);
      let fid = spec.focus, base = focusOf(b, tt, fid);
      const focId = typeof fid === "string" ? fid : null;
      if (shot.ots && focId) { const o = otherCast(focId, tt); const me = M.actors.find((x) => x.id === focId); if (o && me) { const ox = A.xAtActor(o, tt), mx = A.xAtActor(me, tt); base = ox + (mx - ox) * 0.18; out.ots = { side: mx < ox ? -1 : 1, shirt: me.shirt, hair: me.hairColor || "#3a2412", skin: me.skin }; } }
      if (shot.track && focId) { const a = M.actors.find((x) => x.id === focId); if (a) { const mvg = a.moves.find((m2) => m2.t0 <= tt && tt <= m2.t1 + 0.3); if (mvg) base += Math.sign(mvg.xTo - mvg.xFrom) * 6; } }
      if (shot.whip) { const k = seg(tt, b.t0, b.t0 + 0.4), dir = b.i % 2 ? 1 : -1; dfoc += dir * 34 * (1 - ease(k)); out.blur = 16 * Math.sin(Math.PI * Math.min(1, k * 1.15)) * (k < 1 ? 1 : 0); }
      if (shot.orbit) { const ang = lerp(-1, 1, q); out.bgShift = ang * 110; roll += ang * 2.2; }
      if (shot.pov) { out.pov = 1; roll += Math.sin(tt * 4.3) * 0.7; dfoc += Math.sin(tt * 1.9) * 0.8; }
      if (shot.cover) out.cover = 1 - ease(seg(raw, 0.05, 0.6));
      out.f = clamp(base + dfoc, 20, 80); out.z = z; out.fy = fy; out.roll = roll;
      return out;
    };
    const cur = camAt(beat, t), pb = beat.i > 0 ? M.beats[beat.i - 1] : null, prev = pb ? camAt(pb, pb.t1) : cur;
    const thenCut = beat.cam && beat.cam.then && t >= beat.t0 + clamp(beat.cam.then.at ?? 0.6, 0.25, 0.85) * beat.dur;
    const glide = !thenCut && (!beat.trans || beat.trans === "cut") && !(beat.cam && beat.cam.ease === "abrupt") ? ease(seg(t, beat.t0, beat.t0 + 0.7)) : 1;
    const cam = { focus: lerp(prev.f, cur.f, glide), zoom: lerp(prev.z, cur.z, glide), fy: lerp(prev.fy, cur.fy, glide), tilt: lerp(prev.tilt, cur.tilt, glide), roll: lerp(prev.roll, cur.roll, glide), blur: cur.blur, bgShift: cur.bgShift, ots: cur.ots, pov: cur.pov, cover: cur.cover, shx: 0, shy: 0 };
    cam.focus += Math.sin(t * 0.7) * 0.6; cam.zoom *= 1 + 0.012 * Math.sin(t * 0.9); cam.yaw = Math.sin(t * 0.45) * 2.5 + (cur.f - 50) * 0.05; cam.roll += 0.5 * Math.sin(t * 0.6);
    // comedy effects that move the camera: a sudden zoom and shaking
    for (const f of M.fx) {
      const age = t - f.t;
      if (age < 0 || age > f.dur + 0.4) continue;
      if (f.k === "zoom" || f.k === "shock") cam.zoom *= 1 + (f.k === "shock" ? 0.3 : 0.4) * (1 - Math.pow(1 - clamp(age / 0.1), 3)) * (1 - ease(seg(age, f.dur * 0.7, f.dur + 0.3)));
      if (f.k === "shake" || f.k === "impact" || f.k === "shock") { const p = clamp(age / f.dur); if (p < 1) { const amp = (f.k === "shake" ? 16 : 11) * (1 - p), n = Math.floor(t * 34); cam.shx += (rnd(n) - 0.5) * 2 * amp; cam.shy += (rnd(n + 77) - 0.5) * 2 * amp; } }
    }
    st.cam = cam;
    st.loc = beat.loc; st.tod = beat.tod;
    st.fxList = M.fx.filter((f) => t >= f.t && t < f.t + f.dur).map((f) => ({ ...f, age: t - f.t, p: (t - f.t) / f.dur }));
    return st;
  };

  // ---------------------------------------------------------------- explainer props
  // Flat pictures that explain things (computers, servers, clouds...). One drawing is used by both looks: the 2D stage draws it as is,
  // the 3D stage stands it up as a standing board. Coordinates: the picture sits on the ground at (0,0), about 220 wide and 240 tall, y goes up as negative.
  A.ICON_KINDS = ["pc", "computer", "server", "router", "cloud", "globe", "phone", "bulb", "gear", "rocket", "book", "wifi", "chip", "lock", "folder", "mobile", "cup", "table", "motor", "bee"];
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
    } else if (kind === "mobile") {
      // real size (drawn in character units, 42 tall): a small phone; it lights up and buzzes when p.vibNow > 0
      const v = p.vibNow || 0;
      b = `<rect x="-11" y="-42" width="22" height="42" rx="5" fill="#2b3544" stroke="${S}" stroke-width="3"/><rect x="-8.5" y="-38.5" width="17" height="31" rx="2" fill="${v ? "#7dd3fc" : "#0d1b2a"}"/><circle cx="0" cy="-3.6" r="1.8" fill="#8d99aa"/><rect x="-2.5" y="-40.6" width="5" height="1.4" rx=".7" fill="#0d1b2a"/>`;
      if (v) b += `<g fill="none" stroke="#ffd23f" stroke-width="2.6" stroke-linecap="round" opacity="${a(0.5 + 0.5 * Math.abs(Math.sin(t * 38)))}"><path d="M-17 -32 q-5 11 0 22 M-23 -36 q-9 15 0 30 M17 -32 q5 11 0 22 M23 -36 q9 15 0 30"/></g>`;
    } else if (kind === "cup") {
      b = `<path d="M12 -21 q13 0 13 9 q0 9 -12 9" fill="none" stroke="${S}" stroke-width="3.4" stroke-linecap="round"/><path d="M-13 -28 H13 L10 -1 Q0 2 -10 -1Z" fill="#f8fafc" stroke="${S}" stroke-width="3" stroke-linejoin="round"/><ellipse cx="0" cy="-27" rx="12" ry="3.4" fill="#6b3f1d" stroke="${S}" stroke-width="2"/>` +
        [0, 1].map((i) => `<path d="M${-4 + i * 8} -33 q-4 -5 0 -10 q4 -5 0 -10" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity="${a(0.45 + 0.35 * Math.sin(t * 3 + i * 2))}" transform="translate(0 ${a(-((t * 9 + i * 6) % 10))})"/>`).join("");
    } else if (kind === "table") {
      b = `<rect x="-100" y="-122" width="12" height="122" rx="3" fill="#a06a38" stroke="${S}" stroke-width="3"/><rect x="88" y="-122" width="12" height="122" rx="3" fill="#a06a38" stroke="${S}" stroke-width="3"/><rect x="-96" y="-126" width="192" height="16" rx="2" fill="#b5793f" stroke="${S}" stroke-width="3"/><rect x="-112" y="-142" width="224" height="16" rx="5" fill="#d9a066" stroke="${S}" stroke-width="3.4"/><path d="M-100 -136 H100" stroke="#f0c48f" stroke-width="3" stroke-linecap="round"/>`;
    } else if (kind === "motor") {
      // the real mechanism of a phone buzz: a small motor with an off-centre weight; the weight spins and shakes the whole motor
      const sh = Math.sin(t * 34) * 2.4, sy = Math.cos(t * 41) * 1.6;
      b = `<g transform="translate(${a(sh)} ${a(sy)})"><rect x="-86" y="-156" width="122" height="84" rx="16" fill="#aab6c6" stroke="${S}" stroke-width="${W}"/><rect x="-86" y="-156" width="30" height="84" rx="14" fill="#8d99aa" stroke="${S}" stroke-width="${W}"/>` +
        `<rect x="36" y="-122" width="40" height="16" fill="#cbd5e1" stroke="${S}" stroke-width="5"/><g transform="translate(78 -114) rotate(${a((t * 720) % 360)})"><path d="M-30 0 A30 30 0 0 1 30 0 Z" fill="#f59e0b" stroke="${S}" stroke-width="6" stroke-linejoin="round"/><circle r="7" fill="#fff" stroke="${S}" stroke-width="4"/></g>` +
        `<path d="M-86 -100 H-110 M-86 -128 H-110" stroke="#ef4444" stroke-width="7" stroke-linecap="round"/></g>` +
        `<g fill="none" stroke="#ffd23f" stroke-width="7" stroke-linecap="round" opacity="${a(0.5 + 0.5 * Math.abs(Math.sin(t * 20)))}"><path d="M120 -150 q14 36 0 72 M146 -166 q22 52 0 104"/></g>`;
    } else if (kind === "bee") {
      // a cartoon bee: an imagined picture, not how the real thing works (the card around it says so)
      const fl = Math.cos(t * 44), bob = Math.sin(t * 3.4) * 7;
      b = `<g transform="translate(0 ${a(-110 + bob)})"><g opacity=".8"><ellipse cx="-18" cy="-52" rx="14" ry="${a(34 * (0.45 + 0.55 * Math.abs(fl)))}" fill="#dff3ff" stroke="${S}" stroke-width="5" transform="rotate(-24 -18 -52)"/><ellipse cx="18" cy="-52" rx="14" ry="${a(34 * (0.45 + 0.55 * Math.abs(fl)))}" fill="#dff3ff" stroke="${S}" stroke-width="5" transform="rotate(24 18 -52)"/></g>` +
        `<ellipse cx="0" cy="0" rx="62" ry="48" fill="#ffd23f" stroke="${S}" stroke-width="${W}"/><path d="M-16 -44 Q-28 0 -16 44 M18 -46 Q30 0 18 46" fill="none" stroke="${S}" stroke-width="16"/><path d="M62 0 l24 -6 l-10 18Z" fill="${S}"/>` +
        `<circle cx="-36" cy="-8" r="11" fill="#fff" stroke="${S}" stroke-width="4"/><circle cx="-33" cy="-7" r="5" fill="${S}"/><path d="M-50 14 q12 14 26 0" fill="none" stroke="${S}" stroke-width="5" stroke-linecap="round"/><path d="M-44 -38 q-8 -22 -22 -24 M-30 -42 q-2 -24 -14 -30" fill="none" stroke="${S}" stroke-width="5" stroke-linecap="round"/></g>`;
    }
    return `<g>${b}${kind === "cloud" || A.REAL_KINDS.includes(kind) ? "" : tag}</g>`;
  };

  // a cable runs along the ground from p.x to p.x2 with little blocks of data moving along it
  A.cablePulses = function (p, t) {
    const n = 5, out = [], sp = p.speed || 0.5;
    for (let i = 0; i < n; i++) out.push(((t * sp + i / n) % 1 + 1) % 1);
    return out;
  };
})();
