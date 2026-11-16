import { SKY_STOPS, drawShapes, fillSky, group } from "../../worker/vector";

// Paints a drawing the same way the preview does and returns it as a small picture, so the AI can look at its own work.
export function drawingToJpeg(shapes: Record<string, unknown>[]): string {
  const W = 480, H = 360;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d");
  if (!ctx) return "";
  const buf = new Uint8ClampedArray(W * H * 4);
  fillSky(buf, W, H, SKY_STOPS.day);
  drawShapes(buf, W, H, group({ type: "group", x: 50, y: 52, size: 72, move: "none", shapes }, H / W, 0.6), 0.6);
  ctx.putImageData(new ImageData(buf, W, H), 0, 0);
  return cv.toDataURL("image/jpeg", 0.82);
}
