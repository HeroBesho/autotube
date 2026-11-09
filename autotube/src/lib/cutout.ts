// Removes a plain white (or near white) background in the browser. Only white that touches the edge of the picture
// is removed, so white eyes, teeth or clothes inside the character stay. The result is trimmed to the character.
export async function cutout(file: File, tolerance: number, maxHeight = 900): Promise<{ canvas: HTMLCanvasElement; hadAlpha: boolean }> {
  const url = URL.createObjectURL(file);
  const img = await new Promise<HTMLImageElement>((ok, bad) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => bad(new Error("That image could not be read."));
    i.src = url;
  });
  URL.revokeObjectURL(url);

  const k = Math.min(1, maxHeight / img.naturalHeight);
  const w = Math.max(1, Math.round(img.naturalWidth * k));
  const h = Math.max(1, Math.round(img.naturalHeight * k));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, w, h);
  const data = g.getImageData(0, 0, w, h);
  const px = data.data;

  // Already transparent: keep it as it is.
  let hadAlpha = false;
  for (let i = 3; i < px.length; i += 4 * 17) if (px[i] < 250) { hadAlpha = true; break; }

  if (!hadAlpha) {
    const lim = 255 - tolerance;
    const near = (i: number) => px[i] >= lim && px[i + 1] >= lim && px[i + 2] >= lim;
    const seen = new Uint8Array(w * h);
    const stack: number[] = [];
    const push = (x: number, y: number) => {
      const p = y * w + x;
      if (!seen[p] && near(p * 4)) {
        seen[p] = 1;
        stack.push(p);
      }
    };
    for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
    for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
    while (stack.length) {
      const p = stack.pop()!;
      px[p * 4 + 3] = 0;
      const x = p % w;
      const y = (p - x) / w;
      if (x > 0) push(x - 1, y);
      if (x < w - 1) push(x + 1, y);
      if (y > 0) push(x, y - 1);
      if (y < h - 1) push(x, y + 1);
    }
    // Soften the edge: light pixels touching the removed area become half see-through.
    const soft = 255 - tolerance * 2.2;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const p = y * w + x;
        if (seen[p] || px[p * 4 + 3] === 0) continue;
        if ((seen[p - 1] || seen[p + 1] || seen[p - w] || seen[p + w]) && px[p * 4] >= soft && px[p * 4 + 1] >= soft && px[p * 4 + 2] >= soft) {
          px[p * 4 + 3] = 110;
        }
      }
    }
  }

  removeStray(px, w, h);

  // Trim empty space around the character.
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (px[(y * w + x) * 4 + 3] > 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  g.putImageData(data, 0, 0);
  if (maxX < 0) return { canvas: c, hadAlpha };
  const out = document.createElement("canvas");
  out.width = maxX - minX + 1;
  out.height = maxY - minY + 1;
  out.getContext("2d")!.drawImage(c, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
  return { canvas: out, hadAlpha };
}

// Removes pieces that are not part of the character: thin lines (a stray shadow or ground line left in the picture)
// and tiny specks. Anything that touches the main drawing, and bigger separate pieces such as sparkles or marks, is kept.
export function removeStray(px: Uint8ClampedArray, w: number, h: number): void {
  const label = new Int32Array(w * h);
  type Part = { id: number; area: number; minX: number; maxX: number; minY: number; maxY: number };
  const parts: Part[] = [];
  const stack: number[] = [];
  for (let start = 0; start < w * h; start++) {
    if (label[start] || px[start * 4 + 3] <= 20) continue;
    const part: Part = { id: parts.length + 1, area: 0, minX: w, maxX: 0, minY: h, maxY: 0 };
    label[start] = part.id;
    stack.push(start);
    while (stack.length) {
      const p = stack.pop()!;
      const x = p % w;
      const y = (p - x) / w;
      part.area++;
      if (x < part.minX) part.minX = x;
      if (x > part.maxX) part.maxX = x;
      if (y < part.minY) part.minY = y;
      if (y > part.maxY) part.maxY = y;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const n = ny * w + nx;
          if (!label[n] && px[n * 4 + 3] > 20) {
            label[n] = part.id;
            stack.push(n);
          }
        }
      }
    }
    parts.push(part);
  }
  if (parts.length < 2) return;
  const biggest = parts.reduce((a, b) => (b.area > a.area ? b : a));
  const drop = new Set<number>();
  for (const q of parts) {
    if (q === biggest) continue;
    const bw = q.maxX - q.minX + 1;
    const bh = q.maxY - q.minY + 1;
    const thinLine = (bw >= 10 * bh && bh <= Math.max(6, h * 0.03)) || (bh >= 10 * bw && bw <= Math.max(6, w * 0.03));
    const speck = q.area < biggest.area * 0.002;
    if (thinLine || speck) drop.add(q.id);
  }
  if (drop.size === 0) return;
  for (let i = 0; i < label.length; i++) if (drop.has(label[i])) px[i * 4 + 3] = 0;
}

// Cleans a picture that is already a cutout (used for emotes saved earlier) and trims the empty space.
export function cleanCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const g = src.getContext("2d", { willReadFrequently: true })!;
  const data = g.getImageData(0, 0, w, h);
  removeStray(data.data, w, h);
  g.putImageData(data, 0, 0);
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data.data[(y * w + x) * 4 + 3] > 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return src;
  const out = document.createElement("canvas");
  out.width = maxX - minX + 1;
  out.height = maxY - minY + 1;
  out.getContext("2d")!.drawImage(src, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}
