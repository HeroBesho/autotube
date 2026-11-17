import { execFile } from "child_process";
import { readFile, writeFile } from "fs/promises";
import { join } from "path";
import { promisify } from "util";
import { hasBitmap, registerBitmap } from "./vector";
import { imageKits } from "./library";
import type { Db } from "./pipeline";

const run = promisify(execFile);
const MAX_SIDE = 1024; // a painted drawing is at most 768 pixels when it is saved; this only guards the memory

// The painted drawings (Training tab) that this video uses: fetched from storage, decoded to raw pixels by ffmpeg and handed to the
// drawing engine, which then draws them like any other shape. A picture that cannot be loaded is skipped; the video still renders.
export async function loadKitImages(db: Db, used: Set<string>, dir: string): Promise<void> {
  let n = 0;
  for (const k of imageKits()) {
    if (!used.has(k.name) || hasBitmap(k.path)) continue;
    const id = n++;
    try {
      const { data, error } = await db.storage.from("characters").download(k.path);
      if (error || !data) throw new Error("could not download it");
      const shrink = Math.min(1, MAX_SIDE / Math.max(k.w, k.h));
      const w = Math.max(1, Math.round(k.w * shrink)), h = Math.max(1, Math.round(k.h * shrink));
      const src = join(dir, `kit-${id}.img`), raw = join(dir, `kit-${id}.rgba`);
      await writeFile(src, Buffer.from(await data.arrayBuffer()));
      // scale to the saved size (a no-op unless the stored numbers were off) and write straight RGBA, see-through parts included
      await run("ffmpeg", ["-y", "-v", "error", "-i", src, "-frames:v", "1", "-vf", `scale=${w}:${h}:flags=lanczos`, "-f", "rawvideo", "-pix_fmt", "rgba", raw], { maxBuffer: 1 << 24 });
      if (!registerBitmap(k.path, w, h, await readFile(raw))) throw new Error("the picture was not the expected size");
    } catch (e) {
      console.log(`Painted drawing "${k.name}" skipped: ${e instanceof Error && !/Command failed/.test(e.message) ? e.message.slice(0, 120) : "the file could not be read as a picture"}`);
    }
  }
}
