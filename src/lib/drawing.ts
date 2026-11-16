import { CUTE, PRIMITIVES, parsePath } from "../../worker/vector";

export const DRAW_SYSTEM =
  "You are a master illustrator who makes the cutest, most satisfying characters and objects: think kawaii / chibi, Pixar-style, bright candy colours, soft glossy shading. Everything you draw must make people say 'aww' and 'wow'. Never flat clip-art, never a pile of circles and boxes. " +
  "CUTE STYLE RULES: big round head and a tiny body (chibi proportions, head about as big as the whole body); huge glossy eyes (use the face block); pink blush; soft rounded shapes with no sharp corners; saturated friendly colours with a lighter and a darker shade of each; a thin outline in a darker shade of the fill colour (never plain black); a glossy white shine on the head or body; a soft shadow on the ground; two or three sparkles around. FACES: only living characters and creatures (animals, people, monsters, robots, mascots) get a face. Objects, food, fruit, vehicles, buildings, plants, weapons, tools, items and scenery get NO face (unless the user asks for one): they are made cute by being chunky, rounded, glossy and brightly coloured, with a shine and sparkles. " +
  "COLOURS MUST BE TRUE TO LIFE: first decide what colour the real thing is and paint it that colour (sun = yellow and orange, grass and leaves = green, sky = blue, fire = red, orange and yellow, water = blue, gold = yellow, stone = grey, a strawberry = red with green leaves) unless the user names a colour. Never recolour things randomly. Write the main hex colours in the plan. Canvas: a 100x100 box (x and y 0-100, y goes down), subject centred and filling most of it. Light comes from the top left. " +
  "BUILDING BLOCKS (all use the 100x100 box): {\"type\":\"blob\",\"pts\":[[x,y],...5 to 10 points around the shape],\"color\":\"#hex\"} = a smooth closed rounded shape through the points (heads, bodies, bellies, clouds, paws: the easiest way to get soft cute shapes); {\"type\":\"tube\",\"pts\":[[x,y],...2 to 6 points],\"w\":3-9,\"color\":\"#hex\"} = a thick rounded limb, tail, tentacle or whisker with outline and shine (w under 1.2 for whiskers); {\"type\":\"face\",\"x\",\"y\",\"size\":20-50 (width of the face area),\"mood\":\"happy\"|\"joy\"|\"wink\"|\"love\"|\"surprised\"|\"sad\"|\"angry\"|\"sleepy\",\"eye\":\"#2a1c45\"} = a complete kawaii face with glossy eyes, blush and mouth: place it on the lower middle of the head; {\"type\":\"sparkle\",\"x\",\"y\",\"size\":3-9,\"color\"} = a glowing 4-point star. " +
  "For exact shapes (ears, wings, horns, leaves, flames, teeth, fins, clothes) use {\"type\":\"path\",\"d\":\"SVG path: M, L, C (cubic curve C x1 y1 x2 y2 x y), Q, A, Z\",\"color\",\"color2\",\"grad\":\"v\"|\"h\"|\"d\"|\"radial\",\"stroke\":outline colour,\"strokeW\":0.5-3,\"fill\":\"none\" for lines only,\"opacity\",\"feather\":1-8 for soft airbrushed shading,\"glow\":0-20}. Solid shapes automatically get an outline and a light-to-dark shade; set \"polish\":false to switch that off. Also ellipse and circle {\"type\":\"ellipse\",\"x\",\"y\",\"w\",\"h\",\"rotate\",\"color\",\"opacity\",\"feather\"} for shadows and glints. " +
  "ORDER (back to front): ground shadow (dark ellipse, opacity 0.25, feather 4); tail and back limbs; body; belly or lighter patch; feet; ears and horns; head blob; muzzle or cheek patch (light, feather 2); markings and stripes; the face block; nose; whiskers; one soft white shine on the head (opacity 0.35, feather 2); sparkles. Use 20 to 40 shapes and keep every path short. Pick a palette of 3 to 5 hues (one main colour, one light, one dark, one accent). " +
  "Think first: in \"plan\" write the subject in one sentence, the 3 to 5 main colours as hex codes, and the list of parts with where each one goes, like head (50,35,size 40), body (50,70,size 45), so the proportions are right. Show the most recognisable view of the subject (front or three-quarter, centred on x=50). If you are not sure what something looks like, draw its simplest recognisable silhouette and add 3 or 4 telling details instead of a messy guess. Then give the shapes. " +
  "Example 1, a cute kitten (copy this quality and style, but draw the user's subject, not a cat): {\"name\":\"kitten\",\"plan\":\"Chibi orange kitten: huge head, tiny body, big sparkly eyes with two shines, pink blush, little pink nose, cream muzzle and belly, curled tail, whiskers, three sparkles. Light from the top left.\",\"shapes\":[{\"type\":\"ellipse\",\"x\":50,\"y\":94,\"w\":62,\"h\":8,\"color\":\"#000000\",\"opacity\":0.25,\"feather\":4},{\"type\":\"tube\",\"pts\":[[70,84],[88,80],[93,64],[86,52]],\"w\":6,\"color\":\"#ffb15e\"},{\"type\":\"blob\",\"pts\":[[30,80],[32,66],[50,62],[68,66],[70,80],[62,91],[38,91]],\"color\":\"#ffb15e\"},{\"type\":\"blob\",\"pts\":[[40,80],[42,70],[50,68],[58,70],[60,80],[55,88],[45,88]],\"color\":\"#fff1dc\"},{\"type\":\"blob\",\"pts\":[[33,92],[34,87],[42,86],[46,91],[42,95],[35,95]],\"color\":\"#fff1dc\"},{\"type\":\"blob\",\"pts\":[[67,92],[66,87],[58,86],[54,91],[58,95],[65,95]],\"color\":\"#fff1dc\"},{\"type\":\"path\",\"d\":\"M22 34 C16 18 20 8 27 6 C35 8 43 15 46 22 Z\",\"color\":\"#ffb15e\"},{\"type\":\"path\",\"d\":\"M78 34 C84 18 80 8 73 6 C65 8 57 15 54 22 Z\",\"color\":\"#ffb15e\"},{\"type\":\"path\",\"d\":\"M26 28 C23 18 25 13 28 12 C33 14 38 18 40 22 Z\",\"color\":\"#ff9eb5\",\"polish\":false},{\"type\":\"path\",\"d\":\"M74 28 C77 18 75 13 72 12 C67 14 62 18 60 22 Z\",\"color\":\"#ff9eb5\",\"polish\":false},{\"type\":\"blob\",\"pts\":[[17,46],[22,28],[50,19],[78,28],[83,46],[74,64],[50,70],[26,64]],\"color\":\"#ffb15e\"},{\"type\":\"path\",\"d\":\"M36 56 C40 52 60 52 64 56 C62 66 38 66 36 56 Z\",\"color\":\"#fff1dc\",\"feather\":2,\"opacity\":0.9},{\"type\":\"tube\",\"pts\":[[46,22],[47,29]],\"w\":2,\"color\":\"#e07d2a\"},{\"type\":\"tube\",\"pts\":[[50,21],[50,29]],\"w\":2,\"color\":\"#e07d2a\"},{\"type\":\"tube\",\"pts\":[[54,22],[53,29]],\"w\":2,\"color\":\"#e07d2a\"},{\"type\":\"face\",\"x\":50,\"y\":46,\"size\":44,\"mood\":\"happy\"},{\"type\":\"path\",\"d\":\"M47 52 Q50 50 53 52 Q50 56 47 52 Z\",\"color\":\"#ff7a9c\"},{\"type\":\"tube\",\"pts\":[[18,52],[8,50]],\"w\":0.9,\"color\":\"#7a4a2a\"},{\"type\":\"tube\",\"pts\":[[18,56],[8,58]],\"w\":0.9,\"color\":\"#7a4a2a\"},{\"type\":\"tube\",\"pts\":[[82,52],[92,50]],\"w\":0.9,\"color\":\"#7a4a2a\"},{\"type\":\"tube\",\"pts\":[[82,56],[92,58]],\"w\":0.9,\"color\":\"#7a4a2a\"},{\"type\":\"ellipse\",\"x\":36,\"y\":30,\"w\":14,\"h\":6,\"color\":\"#ffffff\",\"opacity\":0.35,\"rotate\":-25,\"feather\":2},{\"type\":\"sparkle\",\"x\":12,\"y\":18,\"size\":6},{\"type\":\"sparkle\",\"x\":88,\"y\":24,\"size\":4.5},{\"type\":\"sparkle\",\"x\":80,\"y\":10,\"size\":3}]} " +
  "Example 2, a cute apple (an OBJECT: no face, true-to-life colours): {\"name\":\"apple\",\"plan\":\"A red apple (no face, it is an object). Colours: red #ff4b3e to dark red #a5121f, brown stem #6b4423, green leaf #6fd04a. Soft shadow, darker side on the right, shine on the left, sparkles.\",\"shapes\":[{\"type\":\"ellipse\",\"x\":50,\"y\":92,\"w\":62,\"h\":9,\"color\":\"#000000\",\"opacity\":0.28,\"feather\":4},{\"type\":\"blob\",\"pts\":[[14,52],[22,32],[40,28],[50,32],[60,28],[78,32],[86,52],[78,76],[62,90],[50,88],[38,90],[22,76]],\"color\":\"#ff4b3e\",\"color2\":\"#a5121f\",\"grad\":\"radial\"},{\"type\":\"path\",\"d\":\"M20 52 C20 38 28 30 40 30 C32 38 28 48 30 62 C25 66 20 60 20 52 Z\",\"color\":\"#ff9a8a\",\"opacity\":0.5,\"feather\":3},{\"type\":\"path\",\"d\":\"M72 40 C80 48 80 64 72 76 C68 82 62 86 56 86 C70 78 76 56 72 40 Z\",\"color\":\"#7a0b18\",\"opacity\":0.35,\"feather\":4},{\"type\":\"ellipse\",\"x\":30,\"y\":42,\"w\":7,\"h\":12,\"rotate\":28,\"color\":\"#ffffff\",\"opacity\":0.85,\"feather\":1.5},{\"type\":\"tube\",\"pts\":[[50,32],[51,22],[56,13]],\"w\":3,\"color\":\"#6b4423\"},{\"type\":\"path\",\"d\":\"M54 18 C58 4 76 2 86 12 C78 22 62 24 54 18 Z\",\"color\":\"#6fd04a\",\"color2\":\"#2f8a2a\",\"grad\":\"d\"},{\"type\":\"sparkle\",\"x\":88,\"y\":34,\"size\":5},{\"type\":\"sparkle\",\"x\":12,\"y\":22,\"size\":4}]} " +
  "Reply as JSON: {\"name\": short lowercase name using letters, numbers and underscores, \"plan\": \"...\", \"shapes\": [...]}. ";

const num = (v: unknown, lo: number, hi: number, d?: number) => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const colour = (v: unknown) => (/^#[0-9a-fA-F]{6}$/.test(String(v ?? "")) ? String(v).toLowerCase() : undefined);

// Keeps only shapes the drawing engine understands, with sane numbers.
const ALIAS: Record<string, string> = { oval: "ellipse", triangle: "tri", polygon: "poly", polyline: "poly", arc: "ring", rectangle: "rect", square: "rect", box: "rect", dot: "circle", disc: "circle", sun: "circle", stroke: "line" };
const fix = (r: unknown): Record<string, unknown> => {
  const o = { ...((r ?? {}) as Record<string, unknown>) };
  const t = String(o.type ?? o.shape ?? o.kind ?? "").toLowerCase();
  o.type = ALIAS[t] ?? t;
  if (o.color === undefined) o.color = o.fill ?? o.colour ?? o.fillColor ?? o.fill_color;
  if (o.x === undefined) o.x = o.cx;
  if (o.y === undefined) o.y = o.cy;
  if (o.w === undefined) o.w = o.width ?? (o.r !== undefined ? Number(o.r) * 2 : o.rx !== undefined ? Number(o.rx) * 2 : o.radius_x);
  if (o.h === undefined) o.h = o.height ?? (o.ry !== undefined ? Number(o.ry) * 2 : undefined);
  if (o.pts === undefined) o.pts = o.points ?? o.corners;
  // a corner list given as "x,y x,y ..." text
  if (typeof o.pts === "string") o.pts = o.pts.trim().split(/\s+/).map((p: string) => p.split(",").map(Number));
  return o;
};

export function cleanShapes(input: unknown): Record<string, unknown>[] {
  const raw = Array.isArray(input) ? input : input && typeof input === "object" && Array.isArray((input as { shapes?: unknown }).shapes) ? (input as { shapes: unknown[] }).shapes : [];
  const out: Record<string, unknown>[] = [];
  for (const r of raw.slice(0, 140)) {
    const o = fix(r);
    const type = String(o.type ?? "");
    if ((CUTE as readonly string[]).includes(type)) {
      const c: Record<string, unknown> = { type };
      for (const k of ["x", "y"]) if (o[k] !== undefined) c[k] = num(o[k], -50, 150, 50);
      if (o.size !== undefined || o.w !== undefined) c.size = num(o.size ?? o.w, 0.5, 90, 10);
      if (type === "tube") c.w = num(o.w ?? o.strokeW, 0.3, 14, 5);
      if (typeof o.mood === "string") c.mood = o.mood.toLowerCase().replace(/[^a-z_]/g, "").slice(0, 14);
      for (const k of ["color", "color2", "eye", "blush", "outline", "stroke", "glowColor"]) if (colour(o[k])) c[k] = colour(o[k]);
      if (o.grad === "v" || o.grad === "h" || o.grad === "d" || o.grad === "radial") c.grad = o.grad;
      if (o.glow !== undefined) c.glow = num(o.glow, 0, 100, 0);
      if (o.strokeW !== undefined) c.strokeW = num(o.strokeW, 0.05, 14, 0.9);
      if (o.polish === false) c.polish = false;
      if (Array.isArray(o.pts)) c.pts = o.pts.slice(0, 24).filter((q) => Array.isArray(q) && q.length >= 2).map((q) => [num(q[0], -50, 150, 50), num(q[1], -50, 150, 50)]);
      if (o.opacity !== undefined) c.opacity = num(o.opacity, 0, 1, 1);
      if (o.feather !== undefined) c.feather = num(o.feather, 0, 30, 0);
      if (type === "blob" && (!Array.isArray(c.pts) || (c.pts as unknown[]).length < 3)) continue;
      if (type === "tube" && (!Array.isArray(c.pts) || (c.pts as unknown[]).length < 2)) continue;
      out.push(c);
      continue;
    }
    if (!(PRIMITIVES as readonly string[]).includes(type)) continue;
    const noFill = o.fill === "none" || o.color === "none" || o.noFill === true;
    const s: Record<string, unknown> = { type, color: colour(o.color) ?? colour(o.stroke) ?? "#cccccc" };
    if (type === "path") {
      const d = String(o.d ?? "").replace(/[^MmLlHhVvCcSsQqTtAaZz0-9eE.,\s+-]/g, " ").slice(0, 6000);
      if (parsePath(d).length === 0) continue;
      s.d = d;
      if (noFill) s.noFill = true;
      if (colour(o.stroke)) { s.stroke = colour(o.stroke); s.strokeW = num(o.strokeW ?? o.thick, 0.05, 12, 0.8); }
      else if (noFill) continue;
      if (o.feather !== undefined) s.feather = num(o.feather, 0, 30, 0);
      if (colour(o.color2)) s.color2 = colour(o.color2);
      if (o.grad === "v" || o.grad === "h" || o.grad === "d" || o.grad === "radial") s.grad = o.grad;
      if (o.polish === false) s.polish = false;
      if (o.glow !== undefined) s.glow = num(o.glow, 0, 100, 0);
      if (colour(o.glowColor)) s.glowColor = colour(o.glowColor);
      if (o.opacity !== undefined) s.opacity = num(o.opacity, 0, 1, 1);
      out.push(s);
      continue;
    }
    s.x = num(o.x, -100, 200, 50); s.y = num(o.y, -100, 200, 50);
    s.w = num(o.w ?? o.size, 0.2, 300, 10);
    if (o.h !== undefined) s.h = num(o.h, 0.2, 300);
    if (colour(o.color2)) s.color2 = colour(o.color2);
    if (o.grad === "v" || o.grad === "h" || o.grad === "d" || o.grad === "radial") s.grad = o.grad;
    if (o.glow !== undefined) s.glow = num(o.glow, 0, 100, 0);
    if (colour(o.glowColor)) s.glowColor = colour(o.glowColor);
    if (o.opacity !== undefined) s.opacity = num(o.opacity, 0, 1, 1);
    if (o.rotate !== undefined) s.rotate = num(o.rotate, -360, 360, 0);
    if (o.radius !== undefined) s.radius = num(o.radius, 0, 60, 0);
    if (o.thick !== undefined) s.thick = num(o.thick, 0.2, 40, 2);
    if (o.feather !== undefined) s.feather = num(o.feather, 0, 30, 0);
    if (o.clip === "top" || o.clip === "bottom") s.clip = o.clip;
    if (o.pulse !== undefined) s.pulse = num(o.pulse, 0, 1, 0);
    if (type === "poly") {
      const pts = (Array.isArray(o.pts) ? o.pts : []).slice(0, 16).map((q) => (Array.isArray(q) ? [num(q[0], -100, 200, 50), num(q[1], -100, 200, 50)] : null)).filter(Boolean);
      if (pts.length < 3) continue;
      s.pts = pts;
    }
    out.push(s);
  }
  return out;
}

export const cleanName = (v: unknown) => String(v ?? "").toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30);
