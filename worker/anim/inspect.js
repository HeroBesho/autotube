// Automatic picture check for the 2D look. window.inspect(t) looks at the frame that render(t) has just drawn and lists what is wrong:
// people cut by the edge of the picture, a caption or a cut-away card over a face, pictures that cover each other, a person standing in front of a picture,
// text outside the safe zone. The worker calls it on sample frames before the real render and repairs the storyboard (worker/animplan.ts fixLayout).
(function () {
  const SAFE = { x0: 24, x1: 696, y0: 110, y1: 1170 };
  const circleHitsRect = (c, r) => { const dx = Math.max(r.left - c.x, 0, c.x - r.right), dy = Math.max(r.top - c.y, 0, c.y - r.bottom); return dx * dx + dy * dy < c.r * c.r; };
  const area = (r) => Math.max(0, r.right - r.left) * Math.max(0, r.bottom - r.top);
  const inter = (a, b) => ({ left: Math.max(a.left, b.left), right: Math.min(a.right, b.right), top: Math.max(a.top, b.top), bottom: Math.min(a.bottom, b.bottom) });
  const BIG = ["tree", "house", "sign", "table"];
  window.inspect = function (t) {
    window.render(t);
    const issues = [], A = window.AN, M = window.__M;
    const beat = M.beats.find((b) => t >= b.t0 && t < b.t1) || M.beats[M.beats.length - 1];
    const anchors = window.ANCHORS || {};
    const shot = beat.cam && beat.cam.shot;
    const wide = ["wide", "extreme_wide", "medium_wide", "aerial", "birds_eye", "crane"].includes(shot);
    const heads = Object.keys(anchors).map((id) => ({ id, x: anchors[id].hx, y: anchors[id].hy, r: anchors[id].r * 0.95 }));
    // 1. people cut by the picture edge (the speaker always, everybody in a wide shot)
    for (const h of heads) {
      const must = wide || h.id === beat.speaker || h.id === beat.cam.focus;
      if (!must) continue;
      const closeUp = ["close", "extreme_close", "pov", "over_shoulder", "dolly_in"].includes(shot), rr = closeUp ? 0 : h.r; // a close-up may crop the head on purpose, but the face centre must be in the picture
      if (h.x - rr < SAFE.x0 - 10 || h.x + rr > SAFE.x1 + 10 || h.y - rr < SAFE.y0 - 40 || h.y + rr > SAFE.y1) issues.push({ kind: "actor_offscreen", who: h.id, beat: beat.i, t });
    }
    // 2. captions: inside the frame and not over a face
    const cb = document.getElementById("capbox");
    if (cb && cb.style.opacity !== "0" && cb.textContent.trim()) {
      const r = cb.getBoundingClientRect(), box = { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      const words = [...cb.querySelectorAll(".w")].map((w) => w.getBoundingClientRect());
      if (words.some((w) => w.left < 6 || w.right > 714 || w.bottom > 1274)) issues.push({ kind: "text_outside", beat: beat.i, t });
      for (const h of heads) if (h.id === beat.speaker || h.id === beat.cam.focus) if (words.some((w) => circleHitsRect(h, w))) { issues.push({ kind: "caption_covers_face", who: h.id, beat: beat.i, t }); break; }
      void box;
    }
    // 3. the cut-away card (fixed place 84..624 x 100..470)
    const st2 = window.__lastState;
    if (st2 && st2.cut && t >= (window.TITLE_T || 0)) { const card = { left: 84, right: 624, top: 100, bottom: 470 }; for (const h of heads) if (circleHitsRect(h, card)) { issues.push({ kind: "card_covers_face", who: h.id, beat: beat.i, t }); break; } }
    // 4. pictures that hide each other, and a person's head in front of a picture
    const rig = window.RIG || { propObjs: {} }, rects = [];
    for (const id of Object.keys(rig.propObjs)) {
      const o = rig.propObjs[id], p = o.p;
      if (!p || (!A.ICON_KINDS.includes(p.kind) && !BIG.includes(p.kind))) continue;
      if (o.g.getAttribute("opacity") === "0") continue;
      const on = st2 && st2.props && st2.props.find((q) => q.id === id);
      if (!on || !on.vis || on.hand2 || on.on) continue;
      const r = o.g.getBoundingClientRect();
      if (area(r) < 400) continue;
      rects.push({ id, kind: p.kind, r });
    }
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i], b = rects[j], ov = area(inter(a.r, b.r)), small = Math.min(area(a.r), area(b.r));
      if (small > 0 && ov / small > 0.4) issues.push({ kind: "props_overlap", a: a.id, b: b.id, beat: beat.i, t });
    }
    for (const h of heads) for (const q of rects) if (A.ICON_KINDS.includes(q.kind) && circleHitsRect({ x: h.x, y: h.y, r: h.r * 0.6 }, q.r)) issues.push({ kind: "person_in_front_of_picture", who: h.id, prop: q.id, beat: beat.i, t });
    return issues;
  };
})();
