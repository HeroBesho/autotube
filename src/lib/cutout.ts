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
