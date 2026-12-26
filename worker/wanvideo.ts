// "Real AI video" videos: every scene is a real generated video clip, not a picture with motion added.
//
// How it works (all free):
//  1. The writer makes the script as usual, plus for every scene a "place" (where it happens) and a "shot" (what the character does).
//  2. ONE private Kaggle GPU notebook is started on the person's own Kaggle account. In it: SDXL-Turbo paints an empty backdrop per scene, the
//     person's own character is placed on it (that is the first frame, so the character looks the same in every scene), and Wan 2.2 (TI2V-5B)
//     turns each first frame into a real moving clip. Every clip is saved the moment it is ready.
//  3. A free GitHub worker run only lasts about an hour, but the GPU needs longer, so the video waits (status "voicing") and every few
//     minutes the worker looks at the notebook. When it is finished the clips are downloaded and the video is assembled: voice, captions, music.
//  A scene whose clip did not come out is shown as its first frame with a slow camera move, so a video is never lost for one bad clip.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { kaggleOn, kernelFiles, kernelLogTail, kernelState, startKernel, type KaggleCreds } from "./kaggle";
import { FONTS_DIR, mapLimit, probeSeconds, setStatus, type Db } from "./pipeline";
import { MUSIC_NAMES, makeMusic } from "./audio";
import { ProviderError } from "./providers";
import type { Resolved } from "./config";
import { DEFAULT_WAN_STYLE, type StoryOptions } from "../src/lib/story";

const sh = promisify(execFile);
const run = (cmd: string, args: string[]) => sh(cmd, args, { maxBuffer: 1 << 26 });

export type WanState = { user: string; nb: string; at: number; shots: number; v: number };
export type WanScene = { narration: string; emote: string; side?: string; place?: string; shot?: string; outro?: boolean };
export type WanPlan = { title: string; description: string; tags: string[]; category: string; musicTrack: string; sources?: string[]; scenes: WanScene[]; wan?: WanState };
export type WanCtx = {
  db: Db; cfg: Resolved; video: { id: string; user_id: string }; plan: WanPlan; o: StoryOptions; dir: string; outPath: string;
  g: { W: number; H: number; capMarginH: number }; lang: { voice: string; code: string }; charUrl: string;
};
export type WanDeps = {
  sceneVoice: (cfg: Resolved, text: string, voice: string, code: string) => Promise<Buffer>;
  sceneAss: (text: string, voiceSec: number, o: StoryOptions, g: never, dark: boolean, place: { top: number | null; left: number; right: number }) => string;
};

const W = 480, H = 832; // Wan needs sizes that are a multiple of 32; this is the vertical size a free 16 GB GPU can do
const FRAMES = Math.max(25, Math.min(121, (Number(process.env.WAN_FRAMES) || 81) | 0)); // 4k+1 frames at 24 fps (81 = 3.4 s)
const STEPS = Math.max(10, Math.min(50, Number(process.env.WAN_STEPS) || 30));
const BUDGET_MIN = Number(process.env.WAN_BUDGET_MIN) || 170; // the notebook stops starting new clips after this many minutes
const GIVE_UP_MS = 6 * 3600 * 1000;
const NEG = "blurry, out of focus, distorted face, extra limbs, extra fingers, deformed, melting, morphing, flicker, text, subtitles, watermark, logo, static image, still frame, worst quality, low quality, jpeg artifacts, realistic photo, 3d render";

const FALLBACK_SHOT = "talks to the camera with lively hand gestures, bouncing a little and showing an exaggerated expression";
const OUTRO_SHOT = "waves at the camera cheerfully with a big smile, colourful sparkles float around";

// ------------------------------------------------------------------ the Kaggle notebook
const PY = String.raw`
import base64, gc, io, json, os, subprocess, sys, time, traceback
os.environ.setdefault("PYTORCH_CUDA_ALLOC_CONF", "expandable_segments:True")
t0 = time.time()
def log(*a):
    print("[%5ds]" % (time.time() - t0), *a, flush=True)
subprocess.run([sys.executable, "-m", "pip", "install", "-q", "-U", "git+https://github.com/huggingface/diffusers", "transformers", "accelerate", "imageio", "imageio-ffmpeg", "ftfy", "sentencepiece", "requests"], check=False)
import numpy as np, requests, torch
from PIL import Image, ImageDraw, ImageFilter
CFG = json.loads(base64.b64decode("__CFG__").decode("utf-8"))
OUT = "/kaggle/working"
os.makedirs(OUT, exist_ok=True)
W, H = CFG["w"], CFG["h"]
log("gpu", torch.cuda.get_device_name(0), "x", torch.cuda.device_count(), "vram MB", torch.cuda.get_device_properties(0).total_memory // 2**20, "shots", len(CFG["shots"]))
def free():
    gc.collect()
    torch.cuda.empty_cache()
try:
    # ---- the character (the person's own picture, with a see-through background)
    ch = Image.open(io.BytesIO(requests.get(CFG["char"], timeout=90).content)).convert("RGBA")
    box = ch.getchannel("A").getbbox()
    if box:
        ch = ch.crop(box)
    log("character", ch.size)

    def compose(bg, side):
        bg = bg.convert("RGBA")
        ch_h = int(H * 0.52)
        sc = ch_h / ch.height
        cw = int(ch.width * sc)
        if cw > W * 0.78:
            sc = W * 0.78 / ch.width
            cw, ch_h = int(ch.width * sc), int(ch.height * sc)
        c = ch.resize((cw, ch_h), Image.LANCZOS)
        cx = {"left": 0.36, "right": 0.64}.get(side, 0.5)
        x = int(W * cx - cw / 2)
        y = int(H * 0.80 - ch_h)
        shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        ImageDraw.Draw(shadow).ellipse([x + cw * 0.08, y + ch_h - ch_h * 0.025, x + cw * 0.92, y + ch_h + ch_h * 0.045], fill=(0, 0, 0, 95))
        bg = Image.alpha_composite(bg, shadow.filter(ImageFilter.GaussianBlur(5)))
        bg.alpha_composite(c, (x, y))
        return bg.convert("RGB")

    # ---- step 1: an empty backdrop per scene (SDXL-Turbo), the character placed on it = the first frame of the clip
    from diffusers import AutoPipelineForText2Image
    bp = AutoPipelineForText2Image.from_pretrained("stabilityai/sdxl-turbo", torch_dtype=torch.float16, variant="fp16").to("cuda")
    for i, s in enumerate(CFG["shots"]):
        try:
            img = bp(prompt=s["bg"], num_inference_steps=4, guidance_scale=0.0, width=576, height=1024).images[0]
            nh = int(img.width * H / W)
            top = max(0, (img.height - nh) // 2)
            img = img.crop((0, top, img.width, top + nh)).resize((W, H), Image.LANCZOS)
        except Exception:
            traceback.print_exc()
            img = Image.new("RGB", (W, H), (130, 180, 230))
        compose(img, s.get("side", "center")).save("%s/start%d.jpg" % (OUT, i), quality=93)
        log("first frame", i)
    del bp
    free()
    log("gpu memory free after the backdrops, MB", torch.cuda.mem_get_info()[0] // 2**20)

    # ---- step 2: Wan 2.2 turns every first frame into a real video clip
    from diffusers import AutoencoderKLWan, WanImageToVideoPipeline
    from diffusers.utils import export_to_video
    MID = "Wan-AI/Wan2.2-TI2V-5B-Diffusers"
    cap = torch.cuda.get_device_capability(0)
    dtype = torch.bfloat16 if cap[0] >= 8 else torch.float16
    log("loading Wan 2.2", MID, str(dtype))
    vae = AutoencoderKLWan.from_pretrained(MID, subfolder="vae", torch_dtype=torch.float32)
    wp = WanImageToVideoPipeline.from_pretrained(MID, vae=vae, torch_dtype=dtype)
    wp.enable_model_cpu_offload()
    for fn in ("enable_tiling", "enable_slicing"):
        try:
            getattr(wp.vae, fn)()
        except Exception:
            pass
    log("Wan ready, gpu memory free MB", torch.cuda.mem_get_info()[0] // 2**20)
    seq = False

    def go_sequential():
        # Last resort for a card that is too small: every layer is moved to the GPU only while it runs. Slower, but it fits.
        global_note = "switching to layer-by-layer offload (slower, needs very little GPU memory)"
        log(global_note)
        for fn in (lambda: wp.remove_all_hooks(), lambda: wp.to("cpu")):
            try:
                fn()
            except Exception:
                traceback.print_exc()
        free()
        wp.enable_sequential_cpu_offload()

    def blank(frames):
        a = np.asarray(frames[len(frames) // 2], dtype=np.float32)
        if a.max() > 1.5:
            a = a / 255.0
        return (not np.isfinite(a).all()) or float(a.std()) < 0.01

    made, times = 0, []
    for i, s in enumerate(CFG["shots"]):
        if time.time() - t0 > CFG["budget"] * 60:
            log("time budget reached, the rest keep their first frame")
            break
        frames_n = CFG["frames"]
        for attempt in range(4):
            try:
                t1 = time.time()
                g = torch.Generator("cpu").manual_seed(777 + i)
                frames = wp(image=Image.open("%s/start%d.jpg" % (OUT, i)), prompt=s["prompt"], negative_prompt=CFG["neg"], height=H, width=W,
                            num_frames=frames_n, guidance_scale=5.0, num_inference_steps=CFG["steps"], generator=g).frames[0]
                if blank(frames):
                    if dtype == torch.float16:
                        log("clip", i, "came out blank in fp16, switching to bfloat16")
                        dtype = torch.bfloat16
                        wp.transformer.to(torch.bfloat16)
                        wp.text_encoder.to(torch.bfloat16)
                        continue
                    raise RuntimeError("blank clip")
                export_to_video(frames, "%s/clip%d.mp4" % (OUT, i), fps=24)
                dt = time.time() - t1
                times.append(dt)
                made += 1
                log("clip", i, "done in %ds (%d frames, %d/%d)" % (dt, frames_n, made, len(CFG["shots"])))
                break
            except torch.cuda.OutOfMemoryError as e:
                log("out of memory on clip", i, "|", str(e).replace("\n", " ")[:260], "| allocated MB", torch.cuda.memory_allocated() // 2**20)
                free()
                if not seq:
                    seq = True
                    try:
                        go_sequential()
                    except Exception:
                        traceback.print_exc()
                else:
                    frames_n = max(25, ((frames_n - 1) // 8) * 4 + 1)
                    log("trying", frames_n, "frames")
            except Exception:
                traceback.print_exc()
                free()
                break
        free()
        if times and time.time() - t0 + (sum(times) / len(times)) > CFG["budget"] * 60:
            log("not enough time for another clip")
            break
    log("finished: %d of %d clips" % (made, len(CFG["shots"])))
except Exception:
    traceback.print_exc()
    log("stopped early (the clips that were finished are kept)")
log("ALL DONE")
`;

// ------------------------------------------------------------------ helpers
const oneLine = (t: string, n: number) => t.replace(/[\r\n"'\\`]+/g, " ").replace(/\s+/g, " ").trim().slice(0, n);

function notebookSource(plan: WanPlan, charUrl: string, look: string): string {
  const STYLE = oneLine(look || DEFAULT_WAN_STYLE, 900);
  const shots = plan.scenes.map((s, i) => {
    const place = oneLine(s.place || plan.title || "a colourful cartoon world", 110);
    const shot = oneLine(s.shot || (s.outro ? OUTRO_SHOT : FALLBACK_SHOT), 230);
    const feel = /^[a-z ]{3,20}$/i.test(s.emote) ? `looking ${s.emote.toLowerCase()}` : "";
    return {
      side: s.side ?? "center",
      bg: `${place}, an empty scene with open floor in the middle, no people, no characters, no animals in the middle, no text, polished colourful 2D cartoon illustration, modern animated series look, clean smooth outlines, vibrant saturated colours, rich cheerful detailed environment`,
      prompt: `${STYLE}. The cartoon character in the middle of the picture ${shot}${feel ? `, ${feel}` : ""}. Setting: ${place}. Lively natural motion, the character keeps the same design, gentle camera movement.`,
      n: i,
    };
  });
  const cfg = { char: charUrl, w: W, h: H, frames: FRAMES, steps: STEPS, budget: BUDGET_MIN, neg: NEG, shots };
  return PY.replace("__CFG__", Buffer.from(JSON.stringify(cfg), "utf8").toString("base64"));
}

const note = (db: Db, id: string, text: string) => db.from("videos").update({ status: "voicing", error: text, updated_at: new Date().toISOString() }).eq("id", id);

// ------------------------------------------------------------------ the two phases
/** "waiting": the Kaggle GPU is busy, the video is parked and looked at again later. "done": the finished file is at ctx.outPath. */
export async function renderWanVideo(ctx: WanCtx, deps: WanDeps): Promise<"waiting" | "done"> {
  const { db, cfg, video, plan, dir } = ctx;
  const creds = cfg.kaggle as KaggleCreds | undefined;
  if (!creds || !kaggleOn(creds)) throw new ProviderError("Real AI video runs on your free Kaggle GPU. Add your Kaggle token (and username) in the Kaggle card on the API keys tab.");
  const wan = plan.wan;

  // phase 1: start the notebook
  if (!wan) {
    if (!ctx.charUrl) throw new ProviderError("Real AI video needs your full-body character picture. Upload it on the Character tab.");
    const { user, nb } = await startKernel(creds, notebookSource(plan, ctx.charUrl, ctx.o.wanStyle), "wan");
    const state: WanState = { user, nb, at: Date.now(), shots: plan.scenes.length, v: 1 };
    await db.from("videos").update({ plan: { ...plan, wan: state } }).eq("id", video.id);
    await note(db, video.id, `Making ${state.shots} real AI video clips on your free Kaggle GPU. This takes about ${Math.round(state.shots * 6)} to ${Math.round(state.shots * 10)} minutes; the video continues by itself.`);
    console.log(`[video ${video.id}] Wan notebook ${nb} started for ${state.shots} clips`);
    return "waiting";
  }

  // phase 2: look at the notebook
  const st = await kernelState(creds, wan.user, wan.nb);
  const finished = /complete/.test(st.state);
  const failed = /error|cancel/.test(st.state);
  if (!finished && !failed) {
    if (Date.now() - wan.at > GIVE_UP_MS) throw new ProviderError("The free Kaggle GPU took more than 6 hours for this video, so it was stopped. Your credits were returned.");
    const mins = Math.round((Date.now() - wan.at) / 60000);
    await note(db, video.id, `Making real AI video clips on your free Kaggle GPU (${st.state || "waiting"}, ${mins} min so far). It continues by itself.`);
    return "waiting";
  }

  // phase 3: collect the clips and put the video together
  await setStatus(db, video.id, "rendering");
  const got = await kernelFiles(creds, wan.user, wan.nb, { clip: /clip(\d+)\.mp4$/, start: /start(\d+)\.jpg$/ }, dir);
  console.log(`[video ${video.id}] Kaggle ${st.state}: ${got.clip.size} clips, ${got.start.size} first frames of ${wan.shots}`);
  if (got.clip.size === 0) console.log(`[video ${video.id}] the end of the Kaggle notebook's printout:\n${kernelLogTail()}`);
  if (got.clip.size === 0 && got.start.size === 0) throw new Error(`The Kaggle notebook ${failed ? `stopped (${st.state} ${st.fail.slice(0, 160)})` : "returned nothing"}. Check that your Kaggle account is phone-verified and has free GPU time left.`);
  if (got.clip.size === 0) throw new ProviderError("Kaggle finished but made no video clips (the GPU could not run Wan 2.2 this time). Press retry to try again.");

  const { g, o } = ctx;
  const scenes = plan.scenes;
  const voices = await mapLimit(scenes, 3, async (s, i) => {
    const f = join(dir, `voice${i}.mp3`);
    await writeFile(f, await deps.sceneVoice(cfg, s.narration, ctx.lang.voice, ctx.lang.code));
    return { file: f, sec: (await probeSeconds(f)) || Math.max(1.5, s.narration.length / 14) };
  });

  const rendered: { file: string; sec: number }[] = [];
  const how: string[] = [];
  for (let i = 0; i < scenes.length; i++) {
    const sec = voices[i].sec + 0.2 + 0.35;
    const out = join(dir, `wscene${i}.mp4`);
    const clip = got.clip.get(i);
    const still = got.start.get(i);
    const inputs: string[] = [];
    const chain: string[] = [];
    const fin = `scale=${g.W}:${g.H}:flags=lanczos,unsharp=5:5:0.5:5:5:0.0,fps=30,tpad=stop_mode=clone:stop_duration=4,trim=duration=${sec.toFixed(2)},setpts=PTS-STARTPTS`;
    if (clip) {
      const len = (await probeSeconds(clip)) || FRAMES / 24;
      inputs.push("-i", clip);
      // longer than the clip: play it forward and back (a "boomerang"), then slow it slightly; shorter: only slow it down a little
      const boom = sec > len * 1.6;
      const base = boom ? len * 2 : len;
      const k = Math.min(1.5, Math.max(1, sec / base));
      chain.push(`[0:v]crop=floor(ih*${g.W}/${g.H}/2)*2:ih,fps=24${boom ? ",split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1:a=0" : ""},setpts=PTS*${k.toFixed(3)},${fin}[v0]`);
      how.push(`clip${boom ? " (forward and back)" : ""}`);
    } else if (still) {
      inputs.push("-loop", "1", "-framerate", "30", "-t", sec.toFixed(2), "-i", still);
      const n = Math.ceil(sec * 30);
      chain.push(`[0:v]scale=${g.W}:${g.H}:flags=lanczos,zoompan=z='min(1.0+0.0007*on,1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${n}:s=${g.W}x${g.H}:fps=30,trim=duration=${sec.toFixed(2)},setpts=PTS-STARTPTS[v0]`);
      how.push("first frame only (its clip was not made)");
    } else {
      throw new Error(`Scene ${i + 1} has neither a clip nor a first frame from Kaggle.`);
    }
    let cur = "[v0]";
    if (o.captions !== "none") {
      const ass = join(dir, `wcap${i}.ass`);
      await writeFile(ass, deps.sceneAss(scenes[i].narration, voices[i].sec, o, g as never, false, { top: null, left: g.capMarginH, right: g.capMarginH }));
      chain.push(`${cur}subtitles=${ass}${existsSync(FONTS_DIR) ? `:fontsdir=${FONTS_DIR}` : ""},format=yuv420p[v]`);
    } else chain.push(`${cur}format=yuv420p[v]`);
    inputs.push("-i", voices[i].file);
    chain.push(`[1:a]adelay=200:all=1,apad=whole_dur=${sec.toFixed(2)},aresample=44100,aformat=channel_layouts=stereo[a]`);
    await run("ffmpeg", ["-y", ...inputs, "-filter_complex", chain.join(";"), "-map", "[v]", "-map", "[a]", "-t", sec.toFixed(2), "-r", "30", "-c:v", "libx264", "-preset", "faster", "-crf", "18", "-profile:v", "high", "-movflags", "+faststart", "-pix_fmt", "yuv420p", "-c:a", "aac", "-ar", "44100", "-ac", "2", "-b:a", "128k", out]);
    rendered.push({ file: out, sec });
  }

  const listPath = join(dir, "wlist.txt");
  await writeFile(listPath, rendered.map((r) => `file '${r.file}'`).join("\n"));
  const joined = join(dir, "wjoined.mp4");
  await run("ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", listPath, "-c", "copy", joined]);
  const total = rendered.reduce((a, r) => a + r.sec, 0);

  // soft music under the voice (it ducks while someone speaks), then brought to YouTube's loudness
  let musicUsed = "none";
  const mixArgs = ["-y", "-i", joined];
  const f: string[] = ["[0:a]highpass=f=70,acompressor=threshold=0.125:ratio=3:attack=5:release=120:makeup=2,asplit=2[vo][vk]"];
  if (o.music !== "none") {
    const want = o.music.startsWith("lib:") ? o.music.slice(4) : plan.musicTrack;
    const name = MUSIC_NAMES.find((n) => n.toLowerCase() === String(want).toLowerCase()) ?? MUSIC_NAMES[0];
    try {
      const mp = await makeMusic(name, dir);
      musicUsed = `built-in: ${name}`;
      const vol = { low: 0.16, medium: 0.3, high: 0.5 }[o.musicVolume];
      mixArgs.push("-stream_loop", "-1", "-i", mp);
      f.push(`[1:a]aresample=44100,aformat=channel_layouts=stereo,volume=${vol},afade=t=in:d=1.5,afade=t=out:st=${Math.max(0, total - 3).toFixed(2)}:d=3[mu0]`);
      f.push("[mu0][vk]sidechaincompress=threshold=0.02:ratio=10:attack=15:release=450:makeup=1[mu]");
      f.push("[vo][mu]amix=inputs=2:duration=first:normalize=0:dropout_transition=0[mixed]");
    } catch {
      f.push("[vk]anullsink", "[vo]anull[mixed]");
    }
  } else f.push("[vk]anullsink", "[vo]anull[mixed]");
  f.push("[mixed]loudnorm=I=-14:TP=-1.5:LRA=9,alimiter=limit=0.95[aout]");
  mixArgs.push("-filter_complex", f.join(";"), "-map", "0:v", "-map", "[aout]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "44100", "-t", total.toFixed(2), ctx.outPath);
  await run("ffmpeg", mixArgs);

  // what went into this video (shown on its Details page) and a copy for the library
  try {
    const details = {
      version: 1, madeAt: new Date().toISOString(), pictures: "wan", format: o.format, language: ctx.lang.code, voice: `voice ${ctx.lang.voice}`, music: musicUsed, musicVolume: o.musicVolume,
      title: plan.title, description: plan.description, tags: plan.tags, category: plan.category, sources: plan.sources ?? [],
      wan: { notebook: wan.nb, model: "Wan 2.2 TI2V-5B on Kaggle free GPU", clips: got.clip.size, ofShots: scenes.length, frames: FRAMES, steps: STEPS, size: `${W}x${H}`, minutes: Math.round((Date.now() - wan.at) / 60000) },
      scenes: scenes.map((s, i) => ({
        n: i + 1, used: true, narration: s.narration, emotion: s.emote, subject: s.shot ?? null, backdropPrompt: s.place ?? null, voiceSeconds: Math.round(voices[i].sec * 10) / 10,
        pictures: [{ role: "video", source: "Kaggle free GPU", provider: "Wan 2.2 (TI2V-5B)", note: how[i] }],
      })),
    };
    await db.from("videos").update({ details }).eq("id", video.id);
  } catch (e) {
    console.log(`Could not save the video details: ${e instanceof Error ? e.message.slice(0, 100) : "error"}`);
  }
  try {
    const path = `${video.user_id}/${video.id}.mp4`;
    const { error } = await db.storage.from("renders").upload(path, await readFile(ctx.outPath), { contentType: "video/mp4", upsert: true });
    if (!error) await db.from("videos").update({ render_path: path }).eq("id", video.id);
  } catch {
    /* keeping a copy is a convenience only */
  }
  return "done";
}
