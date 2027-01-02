// Draws an animated video: a headless Chrome shows the page in worker/anim, one exact frame at a time, and ffmpeg joins the frames with the sound.
// Frame by frame means it can never lag, however slow the computer is.
import { spawn } from "node:child_process";
import { join } from "node:path";
import { ANIM_DIR } from "./animsound";
import { fixLayout, type Board, type LayoutIssue } from "./animplan";

export const FPS = 30;

export async function renderAnimation(board: Board, opts: { audio: string; out: string; total: number; captions: boolean; log?: (s: string) => void }): Promise<void> {
  const log = opts.log ?? (() => undefined);
  let pw: typeof import("playwright-core");
  try {
    pw = await import("playwright-core");
  } catch {
    throw new Error("The animation engine (playwright-core) is not installed on this worker.");
  }
  const scale = Number(process.env.ANIM_SCALE) > 0 ? Number(process.env.ANIM_SCALE) : 1.5; // 720 x 1280 page at 1.5 = 1080 x 1920
  let browser;
  try {
    browser = await pw.chromium.launch({ channel: "chrome", args: ["--no-sandbox", "--font-render-hinting=none"] });
  } catch {
    browser = await pw.chromium.launch({ args: ["--no-sandbox", "--font-render-hinting=none"] });
  }
  try {
    const page = await browser.newPage({ viewport: { width: 720, height: 1280 }, deviceScaleFactor: scale });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto("file://" + join(ANIM_DIR, board.style === "roblox" ? "page3d.html" : "page2d.html"));
    await page.evaluate((s) => (window as unknown as { start: (b: unknown) => void }).start(s), board);
    await page.evaluate((c) => (window as unknown as { setCaptions: (on: boolean) => void }).setCaptions(c), opts.captions);
    const frames = Math.round(opts.total * FPS);
    const ff = spawn("ffmpeg", [
      "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-", "-i", opts.audio,
      "-map", "0:v:0", "-map", "1:a:0", "-vf", "scale=1080:1920:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-preset", "veryfast", "-crf", "21",
      "-c:a", "aac", "-b:a", "160k", "-t", opts.total.toFixed(2), "-movflags", "+faststart", opts.out,
    ]);
    let ffErr = "";
    ff.stderr.on("data", (d) => (ffErr += String(d)));
    const closed = new Promise<number>((res) => ff.on("close", (c) => res(c ?? 1)));
    ff.stdin.on("error", () => undefined);
    const started = Date.now();
    // real cross-fades: around the start of a beat with trans "crossfade" the other beat is photographed and laid over the picture
    const XW = 0.25;
    const xfAt = board.beats.filter((b, k) => k > 0 && b.trans === "crossfade" && typeof b.t0 === "number").map((b) => b.t0 as number);
    for (let i = 0; i < frames; i++) {
      const tt = i / FPS, x0 = xfAt.find((c) => Math.abs(tt - c) < XW);
      if (x0 !== undefined) {
        const before = tt < x0, u = (tt - (x0 - XW)) / (2 * XW);
        await page.evaluate((t) => (window as unknown as { render: (t: number) => void }).render(t), before ? x0 : x0 - 1 / FPS);
        const other = await page.screenshot({ type: "jpeg", quality: 85 });
        await page.evaluate(([url, a]) => (window as unknown as { OV: { setXfade: (u: string | null, a: number) => Promise<void> } }).OV.setXfade(url as string, a as number), ["data:image/jpeg;base64," + other.toString("base64"), before ? u : 1 - u] as const);
      } else await page.evaluate(() => (window as unknown as { OV: { setXfade: (u: string | null, a: number) => Promise<void> } }).OV.setXfade(null, 0));
      await page.evaluate((t) => (window as unknown as { render: (t: number) => void }).render(t), i / FPS);
      const jpg = await page.screenshot({ type: "jpeg", quality: 90 });
      if (!ff.stdin.write(jpg)) await new Promise<void>((r) => ff.stdin.once("drain", () => r()));
      if (i > 0 && i % 150 === 0) log(`drawn ${i} of ${frames} frames (${Math.round((Date.now() - started) / 1000)} s)`);
    }
    ff.stdin.end();
    const code = await closed;
    if (errors.length) log(`page notes: ${errors.slice(0, 2).join(" | ").slice(0, 200)}`);
    if (code !== 0) throw new Error(`The video encoder stopped: ${ffErr.slice(-200)}`);
  } finally {
    await browser.close().catch(() => undefined);
  }
}

/** Looks at sample frames of the 2D look before the real render: people cut by the edge, captions or cards over faces, pictures covering each other.
 *  What it finds is repaired in the storyboard (fixLayout) and checked again, at most twice. Returns what could not be fixed. */
export async function layoutCheck(board: Board, log: (s: string) => void = () => undefined): Promise<LayoutIssue[]> {
  if (board.style === "roblox") { log("layout check: skipped for the 3D look"); return []; }
  let pw: typeof import("playwright-core");
  try { pw = await import("playwright-core"); } catch { return []; }
  let browser;
  try { browser = await pw.chromium.launch({ channel: "chrome", args: ["--no-sandbox"] }); } catch { browser = await pw.chromium.launch({ args: ["--no-sandbox"] }); }
  try {
    const page = await browser.newPage({ viewport: { width: 720, height: 1280 } });
    let left: LayoutIssue[] = [];
    for (let round = 0; round < 3; round++) {
      await page.goto("file://" + join(ANIM_DIR, "page2d.html"));
      await page.evaluate((s) => (window as unknown as { start: (b: unknown) => void }).start(s), board);
      const total = board.total ?? 30;
      const found: LayoutIssue[] = [];
      for (let t = 0.2; t < total; t += 0.4) found.push(...(await page.evaluate((x) => (window as unknown as { inspect: (t: number) => LayoutIssue[] }).inspect(x), t)));
      left = found;
      log(`layout check round ${round + 1}: ${found.length} problem frame(s)${found.length ? " (" + Array.from(new Set(found.map((f) => f.kind))).join(", ") + ")" : ""}`);
      if (!found.length || round === 2) break;
      if (!fixLayout(board, found)) break;
    }
    return left;
  } finally {
    await browser.close().catch(() => undefined);
  }
}
