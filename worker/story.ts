import { failOrPause } from "./limits";
import { BACKDROPS, EFFECTS, PIECES, clearBitmaps } from "./vector";
import { allKitNames, setUserKits } from "./library";
import { loadKitImages } from "./kitimages";
import { MUSIC_NAMES, SFX_NAMES, makeMusic, makeSfxFile, musicMenu, sfxMenu } from "./audio";
import { normCodeArt, renderCodeArt, SKIES, GROUNDS, type CodeArt, type PixelArt } from "./codeart";
import { SPRITE_NAMES } from "./sprites";
import { ACTIONS, EMOTIONS, prepareAnimScene, type Action } from "./animate";
import { buildFaceTrack } from "./talk";
import { limitWaitMs } from "./limits";
import { blackShare, finalProblems, judgeScenes, sceneFrame, type QcItem, type QcReport, type Verdict } from "./qc";
import { MOTIONS, MOTION_ACTION, type Motion } from "./motion";
import { buildRig, buildPartsRig, type Rig, type RigInput } from "./rig";
import { PART_KEYS, type PartKey } from "./parts-layout";
import { execFile } from "child_process";
import { existsSync } from "fs";
import { mkdtemp, readFile, rm, stat, writeFile } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import { promisify } from "util";
import {
  ProviderError, apiImage, chatJson, edgeVoice, freeImage, hordeImage, pexelsPhotoUrl, pixabayPhotoUrl, unsplashPhotoUrl, webPhotoUrl, safetyCheck,
  youtubeAccessToken, youtubeThumbnailFile, youtubeUpload,
} from "./providers";
import { paintArt } from "./artpaint";
import { loadLessons, lessonsPrompt, reviewVideo } from "./learn";
import { animatePicture } from "./i2v";
import { designFx, makeFxClip } from "./motionfx";
import { kaggleAnimate, kaggleOn } from "./kaggle";
import { renderWanVideo, type WanPlan } from "./wanvideo";
import { groundTopic } from "./facts";
import { makeVectorScene, motionEvents, MOTION_STYLE, STILL_TYPES, pickVectors, VECTOR_IS_SUBJECT, VECTOR_TYPES, type VectorSpec, type VectorType } from "./cartoonscene";
import { cutForeground, makeOutroBackdrop, makeOutroSticker, makeSticker, type Sticker } from "./sticker";
import { loadConfig, type Resolved, type VoiceCfg } from "./config";
import { FONT, FONTS_DIR, STEP_LABEL, blocked, clean, download, makeVoice, mapLimit, probeSeconds, pruneRenders, setStatus, type Db } from "./pipeline";
import { TONES, languageFor } from "../src/lib/languages";
import { LONG_CATEGORIES, SHORT_CATEGORIES, ytCategoryFor, type StoryOptions } from "../src/lib/story";
import { fetchTrends } from "../src/lib/trends";
import { fitBackgroundPhoto, makeBackground, type BgStyle } from "./background";

const run = promisify(execFile);

// Limits a query to one channel when the video belongs to one.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function scoped<T extends { eq: (c: string, v: string) => T }>(q: T, channelId?: string | null): T {
  return channelId ? q.eq("channel_id", channelId) : q;
}

export type StoryVideo = {
  id: string;
  user_id: string;
  channel_id?: string | null;
  prompt: string | null;
  duration_sec: number;
  story?: unknown;
  plan?: unknown;
  render_path?: string | null;
  thumbnail_url?: string | null;
};

type Sfx = string; // "none" or a name from the sound effect library
type Visual = "photo" | "ai" | "graphic" | "character" | "card" | "pixel" | "shapes";
type GraphicKind = "stat" | "bars" | "timeline" | "versus" | "list";
type Graphic = { kind: GraphicKind; title: string; items: { label: string; value: string }[] };
type PicLog = { role: string; source: string; provider?: string; url?: string; note?: string };
type Scene = { idx?: number; role?: "subject" | "backdrop"; narration: string; emote: string; side: "left" | "right" | "center"; visual: Visual; search: string; prompt: string; text: string; sfx: Sfx; graphic?: Graphic; art?: CodeArt; action?: Action; point?: { x: number; y: number }; subject?: string; motion?: Motion; outro?: boolean; loopSlide?: number; mark?: "x" | "circle" | "arrow"; camera?: "push" | "pull" | "pan" | "punch"; vector?: VectorSpec; trans?: "cut" | "flash" | "whip"; shot?: string; place?: string };
type EmoteInfo = { name: string; description: string };
type StoryPlan = { kind: "story"; title: string; description: string; tags: string[]; category: string; musicTrack: string; look?: string; sources?: string[]; scenes: Scene[] };

const isSavedStory = (p: unknown): p is StoryPlan => {
  const o = p as StoryPlan | null;
  return Boolean(o && typeof o === "object" && o.kind === "story" && typeof o.title === "string" && Array.isArray(o.scenes) && o.scenes.length > 0);
};

// ------------------------------------------------------------------ layout
type Box = { w: number; h: number };
type Geo = {
  W: number; H: number;
  photo: Box & { x: number; y: number }; // inner picture size; x is used by vertical videos, y is the top of the frame
  withPhoto: Box; // character box when a picture or graphic is shown (the lower part is hidden below the video edge)
  big: Box; // character box when the character talks alone
  margin: number;
  capTopPhoto: number | null; capTopBig: number; // caption top edge (null = captions sit at the bottom)
  font: number; outline: number; capMarginV: number; capMarginH: number; pageWords: number;
};

// The character always sits on the bottom edge of the video: this much of its height is cut off by the frame.
const HIDE = 0.14;

export const GEO: Record<"short" | "long", Geo> = {
  short: { W: 1080, H: 1920, photo: { w: 950, h: 760, x: 52, y: 80 }, withPhoto: { w: 840, h: 920 }, big: { w: 1000, h: 1300 }, margin: 20, capTopPhoto: 905, capTopBig: 130, font: 96, outline: 8, capMarginV: 110, capMarginH: 60, pageWords: 4 },
  long: { W: 1920, H: 1080, photo: { w: 1080, h: 620, x: 0, y: 60 }, withPhoto: { w: 740, h: 900 }, big: { w: 900, h: 1000 }, margin: 20, capTopPhoto: null, capTopBig: 60, font: 78, outline: 7, capMarginV: 55, capMarginH: 140, pageWords: 8 },
};

// cut a prompt at a clean word/clause end (never mid-word); the "same art style as: ..." tail is dropped, the style is added separately
const cutClean = (t: string, n: number) => {
  const x = t.replace(/,?\s*same art style as:?.*$/i, "").trim();
  if (x.length <= n) return x;
  const h = x.slice(0, n);
  const k = Math.max(h.lastIndexOf(","), h.lastIndexOf(" "));
  return (k > n * 0.5 ? h.slice(0, k) : h).replace(/[,\s]+$/, "");
};
const lum = (hex: string) => {
  const n = parseInt(hex.replace("#", ""), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
};
const ffColor = (hex: string) => `0x${hex.replace("#", "")}`;
const assColor = (hex: string) => {
  const h = hex.replace("#", "");
  return `&H00${h.slice(4, 6)}${h.slice(2, 4)}${h.slice(0, 2)}&`.toUpperCase();
};

// ------------------------------------------------------------------ script
const SFX_LIST: Sfx[] = ["none", ...SFX_NAMES];
const SIDES = ["left", "right", "center"] as const;

const GRAPHIC_KINDS: GraphicKind[] = ["stat", "bars", "timeline", "versus", "list"];

function normGraphic(raw: unknown): Graphic | undefined {
  const g = raw as { kind?: string; title?: string; items?: { label?: unknown; value?: unknown }[] } | null | undefined;
  const kind = GRAPHIC_KINDS.find((k) => k === g?.kind);
  if (!g || !kind || !Array.isArray(g.items)) return undefined;
  const items = g.items
    .map((i) => ({ label: clean(String(i?.label ?? ""), 28), value: clean(String(i?.value ?? ""), 90) }))
    .filter((i) => i.label)
    .slice(0, kind === "stat" ? 1 : kind === "versus" ? 2 : 5);
  if (kind === "stat" && !items[0]?.value) return undefined;
  if (kind === "bars") {
    const nums = items.map((i) => parseFloat(i.value.replace(/[^0-9.]/g, "")));
    if (items.length < 2 || nums.some((n) => !isFinite(n) || n <= 0)) return { kind: "list", title: clean(String(g.title ?? ""), 40), items: items.map((i) => ({ label: `${i.label}: ${i.value}`, value: "" })) };
  }
  if (kind === "versus" && items.length < 2) return undefined;
  if ((kind === "timeline" || kind === "list") && items.length < 2) return undefined;
  return { kind, title: clean(String(g.title ?? ""), 40), items };
}

function normScene(raw: Partial<Scene> | undefined, emotes: string[], i: number): Scene | null {
  const narration = clean(String(raw?.narration ?? ""), 280);
  if (!narration) return null;
  const want = String(raw?.emote ?? "").toLowerCase().trim();
  const emote = emotes.find((e) => e === want) ?? emotes.find((e) => want && (e.includes(want) || want.includes(e))) ?? emotes[i % emotes.length];
  const graphic = normGraphic(raw?.graphic);
  let visual = (["photo", "ai", "graphic", "character", "card", "pixel", "shapes"] as const).find((v) => v === raw?.visual) ?? "character";
  if (visual === "graphic" && !graphic) visual = "character";
  const art = visual === "pixel" || visual === "shapes" ? normCodeArt((raw as { art?: unknown })?.art, visual, narration) : undefined;
  if ((visual === "pixel" || visual === "shapes") && !art) visual = graphic ? "graphic" : "character";
  const side = SIDES.find((s) => s === raw?.side) ?? (i % 2 ? "left" : "right");
  const sfx = SFX_LIST.find((s) => s === raw?.sfx) ?? "none";
  const action = ACTIONS.find((a) => a === String((raw as { action?: unknown })?.action ?? "").toLowerCase()) ?? "none";
  const motion = MOTIONS.find((m) => m === String((raw as { motion?: unknown })?.motion ?? "").toLowerCase());
  const pt = (raw as { point?: { x?: unknown; y?: unknown } })?.point;
  const px = Number(pt?.x), py = Number(pt?.y);
  const point = isFinite(px) && isFinite(py) ? { x: Math.min(95, Math.max(5, px)), y: Math.min(85, Math.max(8, py)) } : undefined;
  const subjectText = clean(String((raw as { subject?: unknown })?.subject ?? ""), 120) || undefined;
  // what the character does with the thing follows its movement, unless the writer chose another action
  const act0 = action === "point" && !point ? "none" : action;
  const act = act0 === "none" && subjectText && motion ? MOTION_ACTION[motion] ?? "none" : act0;
  const markRaw = String((raw as { mark?: unknown })?.mark ?? "").toLowerCase();
  const mark = act === "no" || markRaw === "x" ? ("x" as const) : markRaw === "circle" || markRaw === "arrow" ? (markRaw as "circle" | "arrow") : undefined;
  const camRaw = String((raw as { camera?: unknown })?.camera ?? "").toLowerCase();
  const camera = camRaw === "push" || camRaw === "pull" || camRaw === "pan" || camRaw === "punch" ? (camRaw as "push" | "pull" | "pan" | "punch") : undefined;
  const trRaw = String((raw as { transition?: unknown })?.transition ?? "").toLowerCase();
  const trans = trRaw === "cut" || trRaw === "flash" || trRaw === "whip" ? (trRaw as "cut" | "flash" | "whip") : undefined;
  const vr = (raw as { vector?: { type?: unknown; text?: unknown; text2?: unknown } | null })?.vector;
  const vector: VectorSpec | undefined = vr && typeof vr === "object" && VECTOR_TYPES.includes(String(vr.type) as VectorType) ? { type: String(vr.type) as VectorType, text: clean(String(vr.text ?? ""), 10) || undefined, text2: clean(String(vr.text2 ?? ""), 10) || undefined } : undefined;
  return { shot: clean(String((raw as { shot?: unknown })?.shot ?? ""), 260) || undefined, place: clean(String((raw as { place?: unknown })?.place ?? ""), 120) || undefined, vector, camera, trans, narration, emote, side, visual, search: clean(String(raw?.search ?? ""), 80), prompt: clean(String(raw?.prompt ?? ""), 400), text: clean(String(raw?.text ?? ""), 60), sfx: sfx === "none" && mark === "x" ? "error" : sfx, mark, graphic, art, action: mark === "x" && act === "none" ? "no" : act, point, motion: subjectText ? motion : undefined, subject: clean(String((raw as { subject?: unknown })?.subject ?? ""), 120) || undefined };
}

// How the thing in the picture moves, and what the character does with it. Calm and smooth, never every scene.
const MOTION_RULES =
  'The "subject" moves to match what the line says, in a calm, smooth way: "motion": "kick" (a ball or object is kicked away: also action "kick"), "throw" (thrown and caught: action "throw"), "roll" (rolls along the ground), "bounce" (a ball bouncing), "walk" (an animal or person walks toward the narrator), "hop" (jumps up and down happily), "hold" (the character holds it up: action "hold"), "pet" (a cat or dog or small animal is petted: action "pet"), "fall" (drops from above), "spin" (turns around), or "float" (hovers softly, the default for things that do not act). ' +
  'Choose the verb that the line really describes (for example "he kicks the ball" = kick, "a cat sits there" = pet, "the ball rolls" = roll); use float for ideas, places, machines and facts. Keep the object simple and cartoon-like so it reads clearly while it moves.';

// Smooth code-drawn pieces (glowing sun, planets, fire...) that sit next to the pixel sprites. The picture must be built from THE TOPIC of the line.
const vectorHelp = () =>
  `YOU design every picture from scratch for what that exact line talks about, so no two scenes look alike; there are no templates. Draw with "objects" (back to front), each one of: ` +
  `(1) a ready piece: {"type": one of ${PIECES.join(", ")}, "x": 0-100, "y": 0-100 from the top, "size": 3-60, "color": optional} which glows and moves by itself; ` +
  `(1b) a ready-drawn thing from the library, used the same way: {"type": one of ${allKitNames().join(", ")}, "x","y","size","flip","move","to"}; use these first when they fit the topic; ` +
  `(2) a single shape: {"type": circle|rect|ellipse|tri|star|ring|line|poly, "x","y","w","h","color","color2","grad":"v"|"radial","glow":0-30,"glowColor","opacity","rotate","radius" (rounded corners)}; ` +
  `(3) a group, which is how you draw ANY thing (a car, a person, a controller, a house, an animal, a tower, a ship, a robot, a book): {"type":"group","x","y" (its centre),"size": its width 6-60,"flip":true|false,"move":"none"|"walk"|"slide"|"fly"|"bob"|"jump","to": end x,"shapes":[...]} where the shapes use a 100x100 box (x and y 0-100 inside the box, w and h in the same units, poly has "pts":[[x,y],...] of 3 to 12 corners). Use 8 to 30 shapes per group: a body, a darker part or highlight, details, windows, wheels, eyes, with gradients and a little glow. ` +
  `For the best art, draw inside a group with CURVED PATHS: {"type":"path","d":"M50 30 C38 18 14 24 12 50 C10 76 28 94 40 92 Z" (SVG path: M, L, C, Q, A, Z in the 100x100 box),"color","color2","grad":"v"|"h"|"d"|"radial","stroke":outline colour,"strokeW":0.5-3,"fill":"none" for lines only,"opacity","feather":1-8 for soft airbrushed shading and highlights}. Even easier and cuter: inside a group use {"type":"blob","pts":[[x,y],...5-10 points]} for smooth rounded bodies and heads, {"type":"tube","pts":[[x,y],...],"w":3-9} for limbs and tails, {"type":"face","x","y","size":20-50,"mood":"happy"|"joy"|"wink"|"love"|"surprised"|"sad"|"angry"|"sleepy"} for a glossy kawaii face (put one on living characters and creatures only; objects, food, vehicles, buildings and scenery get no face; colours must be true to life), {"type":"sparkle","x","y","size":3-9}. Keep the style cute: big head, tiny body, saturated colours, glossy shine. Flowing curves, a darker outline, soft shadow shapes on the side away from the light and small white highlights look far better than circles and boxes, so use paths for animals, people, creatures, vehicles and objects. ` +
  'Example, a car: {"type":"group","x":30,"y":74,"size":30,"move":"slide","to":75,"shapes":[{"type":"rect","x":50,"y":62,"w":96,"h":26,"color":"#e53935","color2":"#a02020","grad":"v","radius":10},{"type":"poly","pts":[[22,50],[34,28],[66,28],[80,50]],"color":"#e53935"},{"type":"poly","pts":[[30,48],[38,32],[62,32],[72,48]],"color":"#bfe8ff"},{"type":"circle","x":24,"y":78,"w":22,"color":"#15151a"},{"type":"circle","x":24,"y":78,"w":10,"color":"#bbbbbb"},{"type":"circle","x":76,"y":78,"w":22,"color":"#15151a"},{"type":"circle","x":76,"y":78,"w":10,"color":"#bbbbbb"},{"type":"circle","x":94,"y":62,"w":7,"color":"#fff6a0","glow":14,"glowColor":"#ffe066"}]}. ' +
  `Also set "backdrop": one of ${BACKDROPS.join("|")} (smooth far scenery), "sky" and "ground" to match the place and time, and "fx": up to 2 of ${EFFECTS.join("|")}. ` +
  "Make things big enough to read (size 15 to 40 for the main thing), put what the line is about in the middle, keep it uncluttered, use rich gradients, glow and layered shapes so it looks like a clean modern illustration. " +
  "Use the pixel sprites ONLY when the topic is a retro game (Mario, coins, blocks) and even then add smooth objects around them; everything else is drawn with groups and pieces. " +
  'Ideas, not templates: the sun = a sun piece plus hills and godrays; Mario = plumber, blocks and pipe sprites on a sunny sky; GTA = a city backdrop, a road, groups for cars and a person, an explosion in front; a controller = a group with a body, sticks and buttons; the sea = ocean backdrop and a ship; a storm = sky storm, rain and lightning.';

const codeHelp = () =>
  "Pictures are drawn by code, in two styles. visual pixel = a retro pixel-art scene like an old Mario game: " +
  `"art": {"sky": one of ${SKIES.join("|")}, "ground": one of ${GROUNDS.join("|")}, "items": [{"sprite": one of ${SPRITE_NAMES.join(", ")}, "x": 0-100 across (centre), "y": optional 0-100 from the top for the bottom of the sprite (leave out to stand on the ground, or float for coins, stars, clouds), "scale": 1 or 2, "flip": true|false}]} with 2 to 8 items. ` +
  'You may add up to 3 "custom" sprites in the art: {"name": lowercase word, "rows": up to 16 strings of up to 16 characters, one per pixel row, "." is empty, letters are k black, w white, r red, d dark red, o orange, s skin, b brown, B dark brown, y yellow, Y dark yellow, g green, G dark green, u blue, U light blue, p pink, P purple, e gray, E dark gray, c cream, n tan, t cyan, m silver}, then use its name as a sprite. ' +
  "visual shapes = a flat picture made only of circles, rectangles, triangles and ellipses: " +
  '"art": {"bg": colour, "shapes": [{"type": "circle"|"rect"|"tri"|"ellipse", "x": centre, "y": centre, "w": width, "h": height, "color": colour name or #rrggbb, "rotate": degrees}]} with 6 to 25 shapes drawn back to front, on a canvas 100 wide and 80 tall in a Short or 57 tall in a long video; a tri has its point on top. ' +
  "Use pixel for game, retro, adventure, space and nature scenes (pick the sprites that really match the subject, such as the plumber, mushroom, pipe or enemy for Mario) and shapes for simple objects, logos, diagrams and symbols. Never put text in the picture. " + vectorHelp();

const animHelp = () =>
  "This video is an animated cartoon drawn by code, and every single thing in it is drawn with smooth shapes, never pixel sprites. The character is a full-body figure that stands on the ground in every scene, at x 27 (side left), 50 (center) or 73 (side right) of the picture, so keep big things at least 24 away from that x or high up in the sky. " +
  `Every scene is visual pixel with an "art": {"sky": one of ${SKIES.join("|")}, "ground": one of ${GROUNDS.join("|")}, "backdrop": ..., "fx": [...], "objects": [...]} and NO "items". Build the picture from the topic of the line with the objects described below, 3 to 8 per scene, and make them animate (things slide, walk, fly, bob, glow). ` +
  "The character's emotion is one of the emote names; choose the one that matches the exact feeling of the line, vary it, and never use one emotion more than twice in a row (a drawn emoji face pops up beside him showing it). Change the side now and then so the character walks to a new place. Never put text in the picture. " +
  'The character acts, he never just stands: give every scene an "action": "enter" (he pops in small and waves hello: use it in the first scene only), "wave" (waves his hand: greetings and the goodbye in the last scene), "point" (he points a finger at something in the picture; also give "point": {"x": 0-100, "y": 0-100} = where that thing is in the picture, for example the centre of the object you drew; use it whenever the line talks about something you drew), "present" (he shrinks and steps to the corner so the picture is big while he explains a topic; use it for 1 scene in 4), or "none". Mix them, and prefer point and present for explaining. ' + vectorHelp();

const sceneShape = (mode: StoryOptions["pictures"]) =>
  '{"narration": string (spoken aloud, no stage directions), "feeling": string (one or two words: the feeling the character shows), "emote": one of the emote names that matches that feeling, "side": "left"|"right"|"center", ' +
  (mode === "drawn" ? '"visual": "ai"|"photo", "subject": string (when visual is ai: the one main thing, see the picture rules), "prompt": string (when visual is ai: the backdrop only), "search": string (when visual is photo: 2 to 5 English words naming the EXACT real thing, like "Eiffel Tower Paris" or "Nintendo Switch console"), "action": "none"|"enter"|"wave"|"point"|"present"|"kick"|"throw"|"hold"|"pet"|"jump"|"no", "vector": null | {"type": "landscape"|"stage"|"sunburst"|"questions"|"numbers"|"globe"|"vs", "text": "", "text2": ""} (a backdrop DRAWN BY CODE in the cute flat cartoon style: free, never wrong; see VECTOR SCENES), "camera": "push"|"pull"|"pan"|"punch" (push = slow zoom in, pull = slow zoom out for a big or dramatic moment, pan = sideways drift to reveal, punch = a fast zoom-in for a shock or reveal), "transition": "cut"|"flash"|"whip" (how this scene is entered: cut = hard cut for fast facts, flash = a white flash for a reveal, whip = a fast whip-pan blur for energy or a change of place), "mark": "x"|"circle"|"arrow"|"none" (x = a big red X, only on the line that says something is wrong, false or a myth, together with action no; circle = a red circle drawn around the subject and arrow = a red arrow pointing at it, for the line that tells the viewer to look at a detail), "motion": "float"|"bounce"|"kick"|"throw"|"roll"|"walk"|"hop"|"hold"|"pet"|"fall"|"spin" (how the subject moves), "point": {"x": number, "y": number} (only when action is point), ' : mode === "animated" ? '"visual": "pixel", "art": object (see the picture rules), "action": "none"|"enter"|"wave"|"point"|"present", "point": {"x": number, "y": number} (only when action is point), ' : `"visual": ${mode === "stock" ? '"photo"' : mode === "mix" ? '"ai"|"photo"' : mode === "code" ? '"pixel"|"shapes"' : '"ai"'}|"graphic"|"character"|"card", `) +
  (mode === "code" ? '"art": object (when visual is pixel or shapes, see the picture rules), ' : "") +
  (mode === "stock" || mode === "mix" ? '"search": string (2 to 5 English words naming the EXACT real subject for a real photo, like "Eiffel Tower Paris", "Nintendo Switch console", "Tokyo street night", "Super Mario Bros game", never abstract words, when visual is photo), ' : "") +
  (mode === "wan" ? '"place": string (where this shot happens: only the empty location, 3 to 9 English words, no people), "shot": string (one English sentence: what the character visibly does in this shot while telling the line, with the topic of the line appearing next to him), ' : "") +
  (mode !== "code" && mode !== "drawn" && mode !== "wan" ? '"prompt": string (when visual is ai: a vivid English description of exactly what to draw, which MUST name the specific subject, no text in the picture), ' : "") +
  (mode === "animated" || mode === "drawn" || mode === "wan" ? "" : '"graphic": {"kind": "stat"|"bars"|"timeline"|"versus"|"list", "title": string (max 5 words), "items": [{"label": string, "value": string}]} (only when visual is graphic), ' +
    '"text": string (at most 6 words shown big, when visual is card), ') +
  '"sfx": a sound effect name from the library or "none"}';

const GRAPHIC_HELP =
  "Graphic kinds: stat = one item, label says what the number is and value is the number text, like 40 million; bars = 3 to 5 items, each value a plain number in the same unit; " +
  "timeline = 3 to 5 items, label is the year and value is what happened in at most 6 words; versus = exactly 2 items, label is the name and value is up to 3 short points separated by semicolons; " +
  "list = 3 to 5 items with only a label.";

const CRAFT =
  "Write like a top YouTube Shorts storyteller. Scene 1 is a hook of at most 12 words that makes the viewer need the answer (a surprising fact, a bold claim, a question or a tiny cliffhanger), never 'Hello' or 'Today we'. " +
  "Use concrete details: real names, numbers, places and dates instead of vague words. Short punchy sentences, spoken like a friend, no filler like 'basically' or 'in this video'. " +
  "Open a question early and pay it off near the end; every second or third scene adds a twist, a surprising detail or a change of pace so attention never drops. " +
  "Only state facts you are sure are true; if unsure, leave the claim out. The last content scene delivers the payoff or a memorable closing thought. ";

// Shorts replay by themselves, so the last line should lead straight back into the first one.
const LOOP_RULE =
  "The Short LOOPS: it replays instantly, so the LAST scene must flow into scene 1 like one endless circle. Give the real payoff first (in the scene before the last), then the LAST scene is a NEW short closing line (max 10 words) that is NOT the hook and does not repeat or quote it, and that ends open so the hook can follow it, for example: last line 'So now you know...' then the hook 'Can the Great Wall be seen from space?' replays; or last: 'And that is exactly why...' then the hook: 'Octopuses have three hearts.'. Never end with a goodbye, a thank you or a farewell, and never reuse the words of scene 1. ";

// The creative director: a good idea, a hook that stops the scroll, and a story with a beginning, a middle and a payoff.
const DIRECTOR =
  " YOU ARE THE CREATIVE DIRECTOR, NOT A TEMPLATE. First understand exactly what the title is about and find the single most surprising, little-known or contrarian angle inside it; build the whole video around that ONE central idea instead of listing loose facts, and never explain the title literally if a better story is hidden in it (e.g. 'the first computer bug' is the true story of the moth found in a relay in 1947 and where the word really comes from). " +
  "Give the video its own mood that fits the subject (space = cosmic, history = old and dusty, tech = glitchy and digital, science = lab, mystery = dark), never force one theme on every topic. " +
  "THE HOOK (scene 1, first 3 seconds) must stop the scroll. Never open with 'Today we', 'Did you know', 'Have you ever wondered' or 'Let me tell you'. Privately write 3 hooks of different kinds (a claim that contradicts what people believe, a curiosity gap that delays the answer, an impossible-sounding but true fact, a mystery) and use the best one for curiosity, clarity, surprise and truth. It must deliver what it promises later in the video, no fake clickbait. " +
  "Structure: hook, build curiosity, then evidence and unexpected details, then the payoff and a memorable ending; every scene must add something new, no filler. " +
  "Only state facts you are sure of; separate proven facts from guesses and say 'scientists think' for guesses; never invent numbers, names, quotes or discoveries. " +
  "Use the character like a presenter: vary emotes and actions to match each line (shocked, confused, laughing, thinking, pointing, suspicious), and use mark circle or arrow when the viewer should look at one detail. Vary the side and the pictures from scene to scene. " +
  "DIRECT IT LIKE AN ANIMATED SHORT FILM, NOT A SLIDESHOW: give every scene one emotional goal (curiosity, surprise, confusion, fear of the unknown, wonder, humour, disbelief, satisfaction) and match emote, action and sound to it; never repeat the same emote or action in two scenes in a row; every scene must show something new on screen that the line is about, so the picture changes the story, and the character reacts or interacts with it instead of just standing. " +
  "Build curiosity gaps: raise a question early and answer it later; put a short, punchy line right before the big reveal and use a strong sound on the reveal itself (boom, tada, gasp, drumroll or suspense before it); alternate fast moments with one quiet beat. Do not make every scene chaotic. " +
  "The character is a curious presenter who discovers things together with the viewer: in about two scenes (never the first or the last) he asks the viewer one short, relevant question aloud (like 'Wait... how is that even possible?', 'Can you guess what happens next?' or 'Would you have noticed this?') and the very next scene answers it with a reveal; use different questions in every video and never more than two. Reveal information step by step with a surprising connection in each scene, tell it as a story and not as a list of facts. The ending connects back to the idea of the hook with a NEW memorable line or a thought-provoking question, never a generic call to action. ";

// The pictures must tell the story in order, like a mini movie, with the exact thing and the changes that the lines talk about.
// The backdrop of a scene whose subject is painted and cut out separately must show the empty PLACE only. Otherwise the picture holds the
// subject (and the people, tools, screens the writer listed) twice: once in the backdrop and once as the pop-in cut-out on top of it.
function placeOnly(prompt: string, subject: string): string {
  const drop = new Set((subject.toLowerCase().match(/[\p{L}]{4,}/gu) ?? []).map((w) => w.replace(/s$/, "")));
  const people = /\b(astronauts?|people|persons?|crowds?|characters?|men|man|women|woman|kids?|children|boys?|girls?|players?|gamers?|scientists?|engineers?|workers?|teens?|students?|animals?|creatures?|robots?|figures?|silhouettes?)\b/gi;
  const words = prompt.replace(people, " ").split(/(\s+|,)/).filter((w) => !drop.has(w.toLowerCase().replace(/[^\p{L}]/gu, "").replace(/s$/, "")));
  const place = words.join("").replace(/\s{2,}/g, " ").replace(/(,\s*){2,}/g, ", ").replace(/^[\s,]+|[\s,]+$/g, "");
  return `${place || "a simple cartoon place"}, an empty scene: only the place and its background, nothing in the middle, the centre of the picture is open empty space`;
}

const DRAWN_STORY =
  " EVERY BACKDROP \"prompt\" IS ONLY THE EMPTY PLACE (the subject is painted separately and put on top of it, so never name the subject, people, characters, animals or the main object in the backdrop prompt): a RICH CARTOON PLACE in the video's look, like a frame from an animated series: the place, the props, the mood and a few small fun details that match the line (for example a stage with curtains, a busy street with shops, a lab with bubbling jars), with an open floor area in the lower middle for the presenter and no people in it. Scenes are short (about 3 seconds), so make every picture clear at a glance. THE PICTURES TELL THE STORY AS A MINI MOVIE: each \"subject\" shows exactly what the narrator says at that moment, with the real details named, and when the story changes the picture changes with it. " +
  "Example for 'Can the Great Wall be seen from space?': scene 1 subject 'planet Earth seen from space with a long glowing stone wall winding across it' (the claim); the scene that says it is false has subject 'planet Earth seen from space with NO wall, only clouds and oceans' (the truth), plus action no and mark x. " +
  "When a line says something is wrong, false, a myth or a mistake, give that scene \"action\": \"no\" (the character shakes his head and waves both hands) and \"mark\": \"x\" (a big red X pops up with an error sound), and the subject shows the true version. " +
  "VECTOR SCENES: use a vector backdrop instead of a painted one for about half of the scenes (they are free and always look right): numbers = a big figure or year on screen, put it in text (like 2001 or 3x or 90%); questions = three big question marks, for a mystery, an unknown or several possible explanations; globe = the whole world or many countries; vs = two things compared side by side, put the two short labels (max 10 characters) in text and text2; stage = a neutral cartoon stage, landscape = outdoors, sunburst = an exciting reveal. Use null when the scene needs a specific painted place or thing. With numbers, questions, globe or vs the subject is the drawing itself, so keep subject short. " +
  "CAMERA AND CUTS: choose a camera for every scene (punch on a shock or reveal, pull for a big dramatic moment, pan to reveal, push otherwise; do not use the same camera twice in a row) and a transition (cut for fast facts, flash for a reveal, whip when the place or topic changes); do not use more than 2 whips in a video. " +
  "The subject must be ONE real, concrete, drawable object (a rocket, a telescope, a game controller, a gold coin), never an idea, a number, a percentage, a process or \"a scenario\". Never use a vague subject such as 'a question mark', 'a dotted line' or 'an icon'; always name the real object.";

// The writer only gets real, checked facts: the topic is matched to a Wikipedia article and the article is its fact sheet.
export async function planStory(cfg: Resolved, video: StoryVideo, o: StoryOptions, emotes: EmoteInfo[], trackNames: string[], langName: string, tone: string, trends: string[], history: string[] = [], retryNote = ""): Promise<StoryPlan> {
  const long = o.format === "long";
  const allowed = o.categories.length ? o.categories : long ? LONG_CATEGORIES : SHORT_CATEGORIES;
  const g = process.env.REAL_FACTS === "off" ? null : await groundTopic(cfg.script!, { prompt: video.prompt, trends, categories: allowed, history, retryNote });
  if (g) console.log(`[facts] grounded in ${g.source}`);
  const plan = await planStoryRaw(cfg, g ? ({ ...video, prompt: g.prompt } as StoryVideo) : video, o, emotes, trackNames, langName, tone, trends, history, g ? "" : retryNote);
  if (g) plan.sources = [g.source.replace(/ \(https?:[^)]*\)$/, "")];
  return plan;
}

async function planStoryRaw(cfg: Resolved, video: StoryVideo, o: StoryOptions, emotes: EmoteInfo[], trackNames: string[], langName: string, tone: string, trends: string[], history: string[] = [], retryNote = ""): Promise<StoryPlan> {
  const script = cfg.script!;
  const long = o.format === "long";
  const emoteNames = emotes.map((e) => e.name);
  const mode = o.pictures ?? "ai";
  const SCENE_SHAPE = sceneShape(mode);
  const allowed = o.categories.length ? o.categories : long ? LONG_CATEGORIES : SHORT_CATEGORIES;
  const shortSec = Math.min(40, o.durationSec); // Shorts are 20 to 40 seconds (older saved settings of 45 or 60 are shortened)
  const sceneCount = long ? Math.round(o.durationSec / 5) : o.pictures === "wan" ? Math.max(4, Math.min(7, Math.round((shortSec - 3) / 4.2))) : Math.max(5, Math.round((shortSec - 3) / (o.pictures === "drawn" ? 2.9 : 3.4))); // 3 s are kept for the subscribe line
  const lang = `Write narration, title, description and tags in ${langName}. Everything else in English. Tone: ${tone}.`;
  const rulesBase =
    "Never include hateful, sexual, graphically violent or misleading content. " +
    `The character has these emotes (name: when to use it): ${emotes.map((e) => (e.description ? `${e.name}: ${e.description}` : e.name)).join(" | ")}. ` +
    "Pick the emote that matches the exact feeling of each line, and do not use the same emote more than twice in a row. Vary the side so the character moves around. " +
    (mode === "wan"
      ? "Every scene is ONE real video shot of the cartoon character, made by a video AI from a first frame that shows the character standing in the scene. For each scene give a \"place\" (where it happens: ONLY the empty location, 3 to 9 English words, for example \"a sunny coral reef under the sea\" or \"a cosy library with tall bookshelves\", never people or the character; but include the furniture or objects the action needs, for example a table with food for eating, a bench or sofa for sitting, a bed for sleeping) and a \"shot\" (ONE English sentence about what the character visibly DOES in this shot while telling that line, with the thing the line is about appearing next to him, for example \"points up at a huge blue whale gliding overhead and smiles amazed\" or \"holds up a glowing rocket model and spins it in his hands\"). Use simple, clearly visible body actions (waving, pointing, jumping, spreading his arms, leaning in, looking up, laughing, walking a few steps), one action per shot. Never put text, letters or numbers in a shot. Every scene's narration is at most 12 words (about 4 seconds); this overrides any longer word limit. Change the place in every scene. Unless the topic clearly needs another place, set the scenes in a colourful, lively urban cartoon neighbourhood (storefronts, decorative signs, bright windows, colourful buildings, stylised streets). Make the character playful and funny: exaggerated reactions, bouncing, surprised or laughing faces. "
      : mode === "drawn"
      ? `Every scene has a picture behind the character. EVERY scene is visual ai (never visual photo, no real photographs at all): a beautiful painted illustration, and every one of them is drawn in TWO parts: "subject" = the ONE main thing this exact line is about, 2 to 6 words (for example "a green electric hybrid car", "a glowing meteor", "a stack of gold coins"), painted on its own so it pops in, floats and the character points at it; and "prompt" = only the BACKDROP behind it, without that subject (for example "a sunny European coastal road with mountains behind, golden light, no vehicles"). The subject must be what the narrator is saying right now, never something generic. Keep all painted scenes in one consistent style, never ask for text, letters, numbers or people in the picture, and keep the lower part of the picture calm because the character stands there. The character acts, he never just stands: give every scene an "action": "enter" (first scene only, he pops in and waves hello), "wave" (greetings and the goodbye in the last scene), "point" (also give "point": {"x": 0-100, "y": 0-100} = where the main thing is in the picture), "present" (shows the picture), "kick", "throw", "hold", "pet", "jump" (see below) or "none". ${MOTION_RULES} Vary the emotion to match each line and never use one emotion more than twice in a row. `
      : mode === "animated"
      ? `Every scene is an animated picture. ${animHelp()} `
      : mode === "code"
      ? `Show a drawn picture (visual pixel or shapes) for about half of the scenes: it must clearly show the subject of the line. ${codeHelp()} `
      : `Show a picture (visual ${mode === "stock" ? "photo" : "ai"}) for about half of the scenes: describe exactly what the viewer should see and always name the specific subject (the character, game, car, planet, animal, place), never something vague. `) +
    (mode === "animated" || mode === "drawn" || mode === "wan" ? "" : "Use visual graphic whenever the narration gives numbers, dates, a comparison or a list. Use card for one punchy phrase. Use character when the character just talks. " + GRAPHIC_HELP) +
    ` Sound effects library (pick the one that fits the moment, about one scene in two, never the same one twice in a row): ${sfxMenu()}.`;
  const rules = rulesBase + (mode === "wan" ? "" : DIRECTOR) + (mode === "drawn" ? DRAWN_STORY : "") + ((video as StoryVideo & { chanNote?: string }).chanNote ?? "") + ((video as StoryVideo & { lessonsText?: string }).lessonsText ?? "");
  const avoid = history.length
    ? ` Videos this channel already made (never repeat these topics, characters, facts or close variations; choose something clearly different): ${history.slice(0, 70).join(" | ")}.`
    : "";
  const idea = video.prompt
    ? `Idea from the creator: ${video.prompt}${avoid}${retryNote}`
    : trends.length
      ? `Trending right now: ${trends.join(" | ")}. Pick ONE trending topic that fits one of these categories (or a clear evergreen angle on it) and make the video about it: ${allowed.join("; ")}. Skip politics, wars, tragedies, deaths, gossip and adult topics. If nothing fits, choose a popular topic yourself.${avoid}${retryNote}`
      : `Pick one topic yourself from the category you choose. Choose ONE category from: ${allowed.join("; ")}.${avoid}${retryNote}`;
  const music = `"musicTrack": string (the soft background music that fits the mood, one of: ${trackNames.length ? trackNames.join(", ") + ", " : ""}${musicMenu()}, or none)`;

  if (!long) {
    const words = Math.round((shortSec - 3) * 2.4);
    const out = await chatJson<{ title?: string; description?: string; tags?: string[]; category?: string; musicTrack?: string; look?: string; scenes?: Partial<Scene>[] }>(
      script,
      `You write a ${shortSec}-second vertical YouTube Short told by a cartoon character. Reply with JSON only: ` +
        `{"title": string (max 80 chars, honest), "description": string (2-3 sentences), "tags": string[] (5-8), "category": string, ${music}, "sources": string[] (2 to 4 REAL, well-known sources that back the main facts, such as an organisation or a well-known article title like "NASA" or "Britannica: Great Wall of China"; only ones you are sure exist, no web addresses), "look": "cute"|"street"|"space"|"history"|"tech"|"nature"|"science"|"mystery" (the ONE picture style for the whole video, pick the one that fits the subject: cute = animals, kids, food, friendly topics; street = people, society, money, everyday stories; space = space and the universe; history = the past; tech = technology, games, AI, internet; nature = animals in the wild, planet, weather; science = body, brain, physics, chemistry; mystery = unexplained, dark, scary), "scenes": [${SCENE_SHAPE}]}. ` +
        `Exactly ${sceneCount} scenes, about ${words} words of narration in total, each scene one or two short sentences (max 22 words). ` +
        `${CRAFT}${LOOP_RULE} Never ask to subscribe or like (a short line for that is added automatically after the hook). ${rules} ${lang}`,
      idea
    );
    const scenes = (out.scenes ?? []).map((s, i) => normScene(s, emoteNames, i)).filter((s): s is Scene => Boolean(s)).slice(0, sceneCount + 3);
    if (!out.title || scenes.length < 3) throw new ProviderError("The writer did not return a usable story.");
    return { kind: "story", title: clean(out.title, 100), description: clean(out.description ?? "", 1500), tags: (out.tags ?? []).map((t) => clean(String(t), 30)).filter(Boolean).slice(0, 8), category: clean(out.category ?? allowed[0], 60), musicTrack: String(out.musicTrack ?? "none"), look: typeof out.look === "string" && out.look in LOOKS ? out.look : undefined, sources: Array.isArray((out as { sources?: unknown }).sources) ? ((out as { sources?: unknown[] }).sources ?? []).map((x) => clean(String(x), 90)).filter(Boolean).slice(0, 4) : undefined, scenes };
  }

  // Long video: an outline first, then each chapter on its own, so a free writer never has to write 1,200 words at once.
  const chapterCount = Math.max(5, Math.round(o.durationSec / 50));
  const outline = await chatJson<{ title?: string; description?: string; tags?: string[]; category?: string; musicTrack?: string; chapters?: { title?: string; summary?: string }[] }>(
    script,
    `You plan a ${Math.round(o.durationSec / 60)}-minute YouTube video told by a cartoon character. Reply with JSON only: ` +
      `{"title": string (max 80 chars, honest), "description": string (3-5 sentences), "tags": string[] (8-12), "category": string, ${music}, ` +
      `"chapters": [{"title": string, "summary": string (2 sentences of what is told)}]}. Exactly ${chapterCount} chapters in a story order: hook, build-up, main parts, ending. ${lang}`,
    idea
  );
  const chapters = (outline.chapters ?? []).slice(0, chapterCount);
  if (!outline.title || chapters.length < 3) throw new ProviderError("The writer did not return a usable outline.");

  const per = Math.max(4, Math.round(sceneCount / chapters.length));
  const scenes: Scene[] = [];
  let lastLine = "";
  for (let c = 0; c < chapters.length; c++) {
    const role = c === 0 ? "This is the opening: start with a strong hook." : c === chapters.length - 1 ? "This is the ending: wrap up with a closing thought (do not ask to subscribe, an outro is added automatically)." : "This is a middle chapter.";
    const part = await chatJson<{ scenes?: Partial<Scene>[] }>(
      script,
      `You write one chapter of a long YouTube video told by a cartoon character. Reply with JSON only: {"scenes": [${SCENE_SHAPE}]}. ` +
        `Exactly ${per} scenes, each one to two sentences (max 28 words). Do not repeat earlier chapters. ${role} ${CRAFT}${rules} ${lang}`,
      [
        `Video title: ${outline.title}`,
        `Outline: ${chapters.map((x, i) => `${i + 1}. ${x.title}: ${x.summary}`).join(" | ")}`,
        `Write chapter ${c + 1}: ${chapters[c].title}. ${chapters[c].summary}`,
        lastLine ? `The previous chapter ended with: ${lastLine}` : "",
      ].filter(Boolean).join("\n")
    );
    const made = (part.scenes ?? []).map((s, i) => normScene(s, emoteNames, scenes.length + i)).filter((s): s is Scene => Boolean(s));
    if (made.length === 0) throw new ProviderError(`The writer returned nothing for chapter ${c + 1}.`);
    scenes.push(...made);
    lastLine = made[made.length - 1].narration;
  }
  return { kind: "story", title: clean(outline.title, 100), description: clean(outline.description ?? "", 3000), tags: (outline.tags ?? []).map((t) => clean(String(t), 30)).filter(Boolean).slice(0, 10), category: clean(outline.category ?? allowed[0], 60), musicTrack: String(outline.musicTrack ?? "none"), scenes };
}

// Two titles that share most of their meaningful words are the same idea.
export function tooSimilar(a: string, b: string): boolean {
  const words = (t: string) => new Set(t.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w.length > 3));
  const A = words(a);
  const B = words(b);
  if (A.size === 0 || B.size === 0) return false;
  let same = 0;
  A.forEach((w) => B.has(w) && same++);
  return same / Math.min(A.size, B.size) >= 0.6 && same >= 2;
}

// ------------------------------------------------------------------ emote director
// Two careful passes: first every line gets the feeling it expresses and the emote that matches it, then a reviewer
// reads the result again and fixes any pick that does not fit.

// An editor pass: the same lines, rewritten to be sharper. Only the wording changes, so the pictures and timing stay valid.
export async function polishScript(cfg: Resolved, plan: StoryPlan, langName: string): Promise<void> {
  if (!cfg.script || plan.scenes.length < 3 || plan.scenes.length > 40) return;
  try {
    const before = plan.scenes.map((s) => s.narration);
    const out = await chatJson<{ lines?: unknown; title?: unknown }>(
      cfg.script,
      `You are a ruthless YouTube script editor. You get the narration lines of a short video as a JSON array. Rewrite each line so it is sharper, more vivid and more spoken, keep every fact and the same meaning, keep the same order and the same number of lines, and keep each line about the same length (never more than 25% longer). ` +
        `Line 1 must be a gripping hook of at most 12 words. Remove filler, repeated words and any "like and subscribe" request. Keep the last line leading into line 1 so the video loops (no goodbye). Never invent new facts. Also return a catchy honest title of at most 70 characters. Write in ${langName}. Reply with JSON only: {"title": string, "lines": string[]}.`,
      JSON.stringify({ title: plan.title, lines: before })
    );
    const lines = Array.isArray(out.lines) ? out.lines.map((l) => (typeof l === "string" ? l.trim() : "")) : [];
    if (lines.length !== before.length) return;
    const wc = (t: string) => t.split(/\s+/).filter(Boolean).length;
    for (let i = 0; i < lines.length; i++) {
      if (!lines[i] || wc(lines[i]) > Math.ceil(wc(before[i]) * 1.3) + 2 || /subscri/i.test(lines[i])) lines[i] = before[i];
    }
    lines.forEach((l, i) => (plan.scenes[i].narration = clean(l, 400)));
    if (typeof out.title === "string" && out.title.trim().length >= 8 && out.title.trim().length <= 100) plan.title = clean(out.title.trim(), 100);
  } catch (e) {
    console.log(`Script polish skipped: ${e instanceof Error ? e.message.slice(0, 100) : "error"}`);
  }
}

// The character asks to like and subscribe once, right after the hook (Shorts) or in the middle (long videos). There is no goodbye at the end, so the video can loop.
const OUTRO: Record<string, string> = {
  en: "Like and subscribe for more!",
  ar: "لا تنسوا الإعجاب والاشتراك في القناة للمزيد!",
  es: "¡No olvides darle like y suscribirte para ver más!",
  fr: "N'oubliez pas de liker et de vous abonner pour en voir plus !",
  de: "Vergiss nicht zu liken und zu abonnieren, für mehr!",
  pt: "Não se esqueça de curtir e se inscrever para ver mais!",
  it: "Non dimenticare di mettere mi piace e iscriverti per averne ancora!",
  ru: "Не забудьте поставить лайк и подписаться, чтобы видеть больше!",
  tr: "Beğenmeyi ve daha fazlası için abone olmayı unutmayın!",
  hi: "और देखने के लिए लाइक और सब्सक्राइब करना न भूलें!",
  id: "Jangan lupa like dan subscribe untuk video lainnya!",
  ja: "もっと見たい人は、高評価とチャンネル登録を忘れずに！",
  ko: "더 보고 싶다면 좋아요와 구독 잊지 마세요!",
  zh: "别忘了点赞和订阅，看更多精彩内容！",
};

// Makes a Short loop: the last scene shows the same backdrop, side and camera end as the first, and the character leaves the way he enters.
export function makeLoop(plan: StoryPlan, o: StoryOptions): void {
  const first = plan.scenes[0], last = plan.scenes[plan.scenes.length - 1];
  if (!first || !last || first === last || last.outro) return;
  last.side = first.side;
  last.loopSlide = (o.moveCharacter ? first.side : "right") === "left" ? -0.6 : 0.6;
  if (last.visual === "ai" && first.visual === "ai" && first.prompt) last.prompt = first.prompt;
}

// The writer sometimes ends a Short by repeating its hook. The loop only works when the last line is a different closing line that leads into the hook, so it is written separately.
export async function fixLoopLine(cfg: Resolved, plan: StoryPlan, langName: string): Promise<void> {
  const first = plan.scenes[0], last = plan.scenes[plan.scenes.length - 1];
  if (!first || !last || first === last || last.outro || !cfg.script) return;
  const words = (t: string) => new Set(t.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, "").split(/\s+/).filter((w) => w.length > 2));
  const a = words(first.narration), b = words(last.narration);
  const same = [...a].filter((w) => b.has(w)).length / Math.max(1, Math.min(a.size, b.size));
  const prev = plan.scenes[plan.scenes.length - 2];
  try {
    const out = await chatJson<{ line?: string }>(
      cfg.script,
      `A YouTube Short loops: when it ends it starts again with its first line. Write the LAST line, in ${langName}, max 10 words. It must (1) wrap up the video, (2) be a different sentence from the first line and never repeat its words (the first line is: "${first.narration}"), (3) end open, so that the first line sounds like its natural continuation when the video restarts. ` +
        `Good examples: "So now you know..." followed by the hook; "And that is exactly why..." followed by the hook. No goodbye, no thanks, no "subscribe". Reply with JSON only: {"line": string}`,
      `Topic: ${plan.title}. The line before the last: ${prev?.narration ?? ""}. Current last line: ${last.narration}`
    );
    const line = clean(String(out.line ?? ""), 120);
    const lw = words(line);
    const overlap = [...a].filter((w) => lw.has(w)).length / Math.max(1, Math.min(a.size, lw.size));
    if (line && overlap < 0.5 && (same >= 0.5 || last.narration.trim() !== line)) last.narration = line;
  } catch {
    if (same >= 0.5) last.narration = "So now you know...";
  }
}

export function addOutro(plan: StoryPlan, langCode: string, animated: boolean, long = false): void {
  const line = OUTRO[langCode] ?? OUTRO.en;
  // a short subscribe line the writer already wrote anywhere is removed, so it is never said twice
  const ASK = /subscri|abonn|suscr|abone|iscri|inscre|подпис|订阅|訂閱|구독|登録|اشتر|abonnier/i;
  plan.scenes = plan.scenes.filter((s, i) => !(ASK.test(s.narration) && s.narration.split(/\s+/).length <= 16 && plan.scenes.length > 4 && i > 0));
  // after the hook (scene 1) for Shorts, in the middle for long videos
  const at = long ? Math.floor(plan.scenes.length / 2) : 1;
  const base = plan.scenes[Math.max(0, at - 1)];
  const outro: Scene = {
    narration: line, emote: animated ? "happy" : base?.emote ?? "happy", side: "center", visual: "ai", search: "like and subscribe buttons",
    prompt: "bright simple colourful gradient background", text: "", sfx: "ding", action: "wave", outro: true,
    subject: "a big blue thumbs up like button next to a red rounded subscribe button with a white play triangle, YouTube style",
  };
  plan.scenes.splice(Math.min(at, plan.scenes.length), 0, outro);
}

export async function directEmotes(cfg: Resolved, scenes: Scene[], emotes: EmoteInfo[]): Promise<void> {
  const names = emotes.map((e) => e.name);
  if (names.length < 2) return;
  const list = emotes.map((e) => (e.description ? `${e.name} = ${e.description}` : e.name)).join("\n");
  const CH = 24;
  const line = (sc: Scene, k: number, withEmote: boolean) => `${k + 1}. ${withEmote ? `[${sc.emote}] ` : ""}${sc.narration}`;
  for (let i = 0; i < scenes.length; i += CH) {
    const chunk = scenes.slice(i, i + CH);
    const before = i > 0 ? `Context, the line just before: ${scenes[i - 1].narration}\n` : "";
    try {
      const out = await chatJson<{ emotes?: { n?: number; emote?: unknown }[] }>(
        cfg.script!,
        "You direct a cartoon character in an explainer video. For each numbered line decide the feeling the character should show (surprised, proud, worried, curious, laughing, angry, calm and so on), then pick the single emote from the list that matches that feeling and the meaning of the line best. " +
          "Read the notes after each emote name carefully and obey them. A calm factual line gets a calm emote. Use a strong emote only for a strong moment. Do not use the same emote more than twice in a row unless it clearly fits. " +
          `Emotes:\n${list}\nReply with JSON only: {"emotes":[{"n": line number, "feeling": string, "emote": one name from the list}]} with exactly ${chunk.length} entries in order.`,
        before + chunk.map((sc, k) => line(sc, k, false)).join("\n"),
        0.2
      );
      const rows = Array.isArray(out.emotes) ? out.emotes : [];
      for (const r of rows) {
        const k = Number(r.n) - 1;
        const name = String(r.emote ?? "").toLowerCase().trim();
        if (k >= 0 && k < chunk.length && names.includes(name)) chunk[k].emote = name;
      }
    } catch (e) {
      console.log(`Emote pass 1 skipped: ${e instanceof Error ? e.message.slice(0, 100) : "error"}`);
    }
    try {
      const rev = await chatJson<{ fixes?: { n?: number; emote?: unknown }[] }>(
        cfg.script!,
        "You are a strict reviewer of a cartoon character's emotes. Each numbered line shows the emote in [brackets] that was chosen for it. Read each line and decide whether that emote really fits the feeling and meaning of the line, using the notes after each emote name. " +
          `List only the lines where the emote is wrong or clearly weaker than another one, with the better emote. If a line is fine, leave it out. Also fix any emote used three or more times in a row. Emotes:\n${list}\n` +
          'Reply with JSON only: {"fixes":[{"n": line number, "emote": one name from the list}]} (an empty list when everything fits).',
        before + chunk.map((sc, k) => line(sc, k, true)).join("\n"),
        0.1
      );
      for (const r of Array.isArray(rev.fixes) ? rev.fixes : []) {
        const k = Number(r.n) - 1;
        const name = String(r.emote ?? "").toLowerCase().trim();
        if (k >= 0 && k < chunk.length && names.includes(name)) chunk[k].emote = name;
      }
    } catch (e) {
      console.log(`Emote review skipped: ${e instanceof Error ? e.message.slice(0, 100) : "error"}`);
    }
  }
}

// Turns whatever the picture source returned into a clean PNG of the exact size needed. A broken, blank or tiny picture is rejected.
async function normalizePicture(raw: string, dest: string, w: number, h: number, sharpen = false): Promise<string | null> {
  try {
    await run("ffmpeg", ["-y", "-i", raw, "-vf", `scale=${w}:${h}:flags=lanczos:force_original_aspect_ratio=increase,crop=${w}:${h}${sharpen ? ",unsharp=5:5:0.7:5:5:0.0" : ""},format=rgb24`, "-frames:v", "1", dest]);
    const { size } = await stat(dest);
    return size > 8000 ? dest : null; // a flat or empty picture compresses to almost nothing
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ pictures
// One art style per video, so every painted scene looks like it belongs to the same film.
const STYLES = [
  "beautiful flat vector cartoon illustration, bold clean shapes, rich vibrant colours, soft gradients, children's-book art style",
  "cinematic digital painting, dramatic lighting, rich saturated colours, soft depth of field, polished concept art",
  "bright papercut collage illustration, layered shapes with soft shadows, warm friendly colour palette",
  "colourful 3D clay render style, soft studio lighting, smooth rounded shapes, playful and clean",
  "vivid anime background art, detailed clouds and light, crisp lines, saturated sky colours",
  "retro poster illustration, bold geometric shapes, limited bright palette, subtle grain, clean outlines",
];
// The director picks ONE look for the whole video so every scene matches, like a real cartoon channel.
const LOOKS: Record<string, string> = {
  cute: "cute kawaii flat vector cartoon, thick clean dark outlines, bright candy and pastel colours, sunburst rays, tiny sparkles and confetti, soft rounded sticker-like shapes, children's animation style",
  street: "bold animated-series cartoon illustration, thick black outlines, flat saturated colours, warm sunset city street with neon signs and shop windows, simple blocky props, stylised background art",
  space: "flat vector illustration, deep blue and purple night palette, glowing stars and planets, bold clean outlines, soft glow, kids science show style",
  history: "warm flat storybook illustration, aged paper tones, bold outlines, ochre and teal palette, vintage poster details",
  tech: "neon flat vector illustration, dark background with glowing cyan and magenta accents, bold outlines, retro arcade, circuit and pixel details",
  nature: "bright flat vector illustration, lush greens and sky blues, thick friendly outlines, sunny storybook scenery with plants and animals",
  science: "clean flat vector science-lab scene, white and mint background, bold outlines, bright accent colours, friendly educational cartoon",
  mystery: "moody flat vector illustration, dark teal and purple palette, bold outlines, fog, moonlight and glowing eyes in the dark, spooky-cute cartoon style",
};
let videoStyle = STYLES[0];

// Kaggle takes all the scenes at once (one notebook run); the other painters are asked two at a time
let gateBusy = 0;
const gateWait: (() => void)[] = [];
async function gated(eng: Parameters<typeof paintArt>[0], prompt: string): Promise<Buffer> {
  if (eng.kind === "kaggle") return paintArt(eng, prompt);
  while (gateBusy >= 2) await new Promise<void>((r) => gateWait.push(r));
  gateBusy++;
  try { return await paintArt(eng, prompt); } finally { gateBusy--; gateWait.shift()?.(); }
}

async function fetchPicture(scene: Scene, cfg: Resolved, wide: boolean, state: { ai: number; credits?: string[]; used?: Set<string>; artDown?: boolean; artOff?: Set<number>; artFail?: Map<number, number>; strict?: boolean; log?: Map<number, PicLog[]> }, mode: "ai" | "stock" | "mix" | "code" | "animated" | "drawn", drawnStyle = false): Promise<Buffer | null> {
  // what happened to this picture, for the video's Details page
  const rec = (e: Omit<PicLog, "role">) => {
    if (scene.idx === undefined || !state.log) return;
    const list = state.log.get(scene.idx) ?? [];
    list.push({ role: scene.role ?? "backdrop", ...e });
    state.log.set(scene.idx, list);
  };
  const stock = async (): Promise<Buffer | null> => {
    const q = scene.search || scene.prompt || scene.text;
    // The person's chosen photo sources first (best quality first), then the free real-photo search, which needs no key and always runs last.
    const order = [...cfg.videos].sort((a, b) => (b.kind === "unsplash" ? 1 : 0) - (a.kind === "unsplash" ? 1 : 0));
    const tries: { name: string; run: () => Promise<string> }[] = [];
    for (const v of order) {
      if (v.kind === "unsplash") tries.push({ name: "Unsplash", run: () => unsplashPhotoUrl(v.key, q, wide) });
      else if (v.kind === "pexels") tries.push({ name: "Pexels", run: () => pexelsPhotoUrl(v.key, q, wide) });
      else if (v.kind === "pixabay") tries.push({ name: "Pixabay", run: () => pixabayPhotoUrl(v.key, q, wide) });
    }
    tries.push({ name: "free photo search (Wikimedia Commons / Openverse)", run: () => webPhotoUrl(q, wide, { credits: state.credits, used: state.used }) });
    for (const t of tries) {
      try {
        const url = await t.run();
        const res = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { "User-Agent": "AutoTube/1.0" } });
        if (res.ok) {
          rec({ source: "real photo", provider: t.name, url, note: `searched: ${q}` });
          return Buffer.from(await res.arrayBuffer());
        }
      } catch (e) {
        console.log(`Stock photo failed: ${e instanceof Error ? e.message.slice(0, 100) : "error"}`);
      }
    }
    return null;
  };
  const ai = async (): Promise<Buffer | null> => {
    if (state.artDown) return null; // the free drawing quota is gone for today: no more tries
    if (state.ai <= 0) return null;
    state.ai--;
    const prompt = scene.prompt || scene.search || scene.text;
    if (!prompt) return null;
    const style = drawnStyle
      ? `${videoStyle}, a complete rich illustrated scene with environment, props, depth and small details, vertical composition, the main subject in the upper two thirds with a clear open floor area at the bottom centre, no text, no letters, no watermark, no people, sharp focus, clean correct anatomy and proportions`
      : "colorful detailed illustration, clean composition, no text, no watermark";
    // the main Drawing AI first, then the backup one: when one is used up for the day, the next paints
    const engines = cfg.arts?.length ? cfg.arts : cfg.art ? [cfg.art] : [];
    for (let k = 0; k < engines.length; k++) {
      if (state.artOff?.has(k)) continue;
      const eng = engines[k];
      try {
        let img: Buffer;
        try {
          // the Kaggle painter reads only the first 77 words-pieces of a prompt: short scene text first, short style after
          img = await gated(eng, eng.kind === "kaggle" ? `${cutClean(prompt, 230)}, ${cutClean(videoStyle, 140)}, no text` : `${prompt}, ${style}`);
        } catch (e0) {
          // the painter's safety filter sometimes rejects an innocent prompt: try once more with a plain, family-friendly version
          if (!/NSFW/i.test(e0 instanceof Error ? e0.message : "")) throw e0;
          img = await gated(eng, `a cute family-friendly cartoon illustration of ${(scene.subject || prompt).slice(0, 90)}, ${eng.kind === "kaggle" ? cutClean(videoStyle, 140) : style}`);
        }
        (state.artFail ??= new Map()).set(k, 0);
        rec({ source: "AI drawing", provider: eng.kind === "kaggle" ? "Kaggle free GPU (SDXL-Turbo)" : eng.kind === "cloudflare" ? "Cloudflare FLUX.1-schnell" : eng.kind === "hf" ? "Hugging Face FLUX.1-schnell" : eng.kind === "horde" ? "Stable Horde" : `image API (${eng.model})`, note: prompt.slice(0, 300) });
        return img;
      } catch (e) {
        const why = e instanceof Error ? e.message : "error";
        console.log(`Drawing AI ${k + 1} could not paint a scene: ${why.slice(0, 120)}`);
        if (/used up/.test(why)) (state.artOff ??= new Set()).add(k);
        else {
          // a painter that keeps failing (not answering, broken) is switched off for the rest of this video
          const f = ((state.artFail ??= new Map()).get(k) ?? 0) + 1;
          state.artFail.set(k, f);
          if (f >= 3) { (state.artOff ??= new Set()).add(k); console.log(`Drawing AI ${k + 1} keeps failing: switched off for this video`); }
        }
        rec({ source: "failed", provider: eng.kind === "kaggle" ? "Drawing AI (Kaggle)" : eng.kind === "cloudflare" ? "Drawing AI (Cloudflare)" : eng.kind === "hf" ? "Drawing AI (Hugging Face)" : eng.kind === "horde" ? "Drawing AI (Stable Horde)" : `Drawing AI (${eng.model})`, note: why.slice(0, 120) });
      }
    }
    if (engines.length && state.artOff && state.artOff.size >= engines.length) state.artDown = true;
    if (state.strict && state.artDown) return null; // drawn videos never fall back to random pictures: they wait for the painters to come back
    const main = cfg.videos.find((v) => v.kind === "horde" || v.kind === "imageapi" || v.kind === "images");
    try {
      if (main?.kind === "horde") { const r = await hordeImage(`${prompt}, ${style}`, wide); rec({ source: "AI drawing", provider: "AI Horde", note: prompt.slice(0, 300) }); return r; }
      if (main?.kind === "imageapi") { const r = await apiImage(main, `${prompt}, ${style}`); rec({ source: "AI drawing", provider: "image API", note: prompt.slice(0, 300) }); return r; }
      const r = await freeImage(`${prompt}, ${style}`, wide);
      rec({ source: "AI drawing", provider: "free picture service", note: prompt.slice(0, 300) });
      return r;
    } catch (e) {
      console.log(`AI picture failed: ${e instanceof Error ? e.message.slice(0, 100) : "error"}`);
      return null;
    }
  };
  // In "drawn" videos a painted picture is never swapped for a stock photo when the free drawing quota runs out:
  // the video waits until the quota comes back (midnight UTC) and is then painted properly.
  const needDrawn = () => {
    if (state.strict && state.artDown) throw new ProviderError("429 Your free Cloudflare pictures for today are used up");
  };
  if (mode === "ai") { const r = await ai(); if (!r) needDrawn(); return r; }
  if (mode === "stock") return stock();
  if (scene.visual === "ai") { const r = await ai(); if (r) return r; needDrawn(); return stock(); }
  return (await stock()) ?? (await ai());
}

// ------------------------------------------------------------------ sound
export const makeSfx = (kind: string, dir: string) => makeSfxFile(kind, dir);

// A soft, endless pad built from a few gentle notes. Used when no music track is chosen.
export async function makePad(dir: string, minor: boolean): Promise<string> {
  const out = join(dir, "pad.wav");
  const notes = minor ? [110, 130.81, 164.81, 220] : [110, 138.59, 164.81, 220];
  const args = ["-y"];
  for (const f of notes) args.push("-f", "lavfi", "-i", `sine=f=${f}:d=40:r=44100`);
  args.push("-filter_complex", `amix=inputs=${notes.length}:normalize=0,tremolo=f=0.15:d=0.4,lowpass=f=900,volume=1.6`, "-t", "40", "-ac", "2", out);
  await run("ffmpeg", args);
  return out;
}

// One voice for the whole video: the first voice that works is locked in and used for every scene (retried a few times
// if it hiccups), so the video never switches between two different voices. The last-resort free voice is a man's voice.
const lockedVoice = new WeakMap<Resolved, VoiceCfg>();
async function sceneVoice(cfg: Resolved, text: string, langVoice: string, langCode: string): Promise<Buffer> {
  const locked = lockedVoice.get(cfg);
  const order = locked ? [locked] : cfg.voices;
  for (const v of order) {
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const buf = await makeVoice(v, text, langVoice, langCode);
        lockedVoice.set(cfg, v);
        return buf;
      } catch (e) {
        console.log(`Voice failed (${v.kind}, try ${attempt + 1}): ${e instanceof Error ? e.message.slice(0, 100) : "error"}`);
        await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
      }
    }
  }
  const free: VoiceCfg = { kind: "edge", voice: langCode === "en" ? "en-US-GuyNeural" : langVoice };
  lockedVoice.set(cfg, free);
  try {
    return await makeVoice(free, text, langVoice, langCode);
  } catch {
    await new Promise((r) => setTimeout(r, 3000));
    return edgeVoice(text, free.voice);
  }
}

// ------------------------------------------------------------------ captions
const assTime = (t: number) => {
  const cs = Math.max(0, Math.round(t * 100));
  return `${Math.floor(cs / 360000)}:${String(Math.floor((cs % 360000) / 6000)).padStart(2, "0")}:${String(Math.floor((cs % 6000) / 100)).padStart(2, "0")}.${String(cs % 100).padStart(2, "0")}`;
};

// Full lines of text; the word being said is highlighted. Word times follow word length across the real voice length.
function sceneAss(text: string, voiceSec: number, o: StoryOptions, g: Geo, dark: boolean, place: { top: number | null; left: number; right: number }, vec?: { type: string; text?: string; text2?: string } | null): string {
  void dark;
  // white letters, black outline, and a yellow box behind the word that is being said
  const base = "#ffffff";
  const edge = "#000000";
  const boxCol = assColor("#ffd400");
  const words = text.replace(/[{}\\]/g, "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const weight = words.map((w) => w.length + 2 + (/[.!?,;:؟،]$/.test(w) ? 4 : 0));
  const sum = weight.reduce((a, b) => a + b, 0) || 1;
  const start0 = 0.2;
  const starts: number[] = [];
  let t = start0;
  for (const w of weight) {
    starts.push(t);
    t += (w / sum) * voiceSec;
  }
  const endAll = t;

  const lines: string[] = [];
  for (let i = 0; i < words.length; i += g.pageWords) {
    const page = words.slice(i, i + g.pageWords);
    const pageEnd = i + page.length < words.length ? starts[i + page.length] : endAll + 0.15;
    if (o.captions === "plain") {
      lines.push(`Dialogue: 0,${assTime(starts[i])},${assTime(pageEnd)},Cap,,0,0,0,,${page.join(" ")}`);
      continue;
    }
    page.forEach((_, j) => {
      const idx = i + j;
      const end = idx + 1 < words.length ? starts[idx + 1] : endAll + 0.15;
      const t0 = assTime(starts[idx]);
      const t1 = assTime(Math.min(end, pageEnd));
      // layer 0: only the spoken word gets a visible yellow box (its letters are hidden); layer 1: the real white letters
      // the spoken word pops in; a key word (a number, a CAPITAL word or a long word) pops bigger and turns orange-red
      const kw = /\d/.test(page[j]) || (page[j].length > 2 && page[j] === page[j].toUpperCase() && /[A-Z]/.test(page[j])) || page[j].replace(/[^\p{L}]/gu, "").length >= 9;
      const pop = kw ? `{\\fscx135\\fscy135\\t(0,170,\\fscx100\\fscy100)}` : `{\\fscx114\\fscy114\\t(0,110,\\fscx100\\fscy100)}`;
      const boxBody = page.map((w, k) => (k === j ? `${pop}{\\3c${boxCol}\\3a&H00&\\1a&HFF&\\bord16\\shad0}${w}{\\3a&HFF&\\bord0\\fscx100\\fscy100}` : w)).join(" ");
      const textBody = page.map((w, k) => (k === j ? `${pop}${kw ? "{\\1c&H2A3CFF&}" : ""}${w}{\\1c${assColor(base)}\\fscx100\\fscy100}` : w)).join(" ");
      const enter = j === 0 ? `{\\fad(60,0)\\fscx86\\fscy86\\t(0,120,\\fscx100\\fscy100)}` : "";
      lines.push(`Dialogue: 0,${t0},${t1},Box,,0,0,0,,${enter}${boxBody}`);
      lines.push(`Dialogue: 1,${t0},${t1},Cap,,0,0,0,,${enter}${textBody}`);
    });
  }
  const motion = vec && STILL_TYPES.has(vec.type as VectorType) ? motionEvents(vec as VectorSpec, g.W, voiceSec + 0.6) : [];
  return [
    "[Script Info]", "ScriptType: v4.00+", `PlayResX: ${g.W}`, `PlayResY: ${g.H}`, "WrapStyle: 0", "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Cap,DejaVu Sans,${g.font},${assColor(base)},${assColor(base)},${assColor(edge)},&H00000000&,1,0,0,0,100,100,0,0,1,${g.outline},0,${place.top === null ? 2 : 8},${place.left},${place.right},${place.top === null ? g.capMarginV : place.top},1`,
    `Style: Box,DejaVu Sans,${g.font},&HFF000000&,&HFF000000&,&HFF000000&,&HFF000000&,1,0,0,0,100,100,0,0,3,0,0,${place.top === null ? 2 : 8},${place.left},${place.right},${place.top === null ? g.capMarginV : place.top},1`,
    "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text", ...motion, ...lines, "",
  ].join("\n");
}

function wrapText(text: string, max: number): string {
  const lines: string[] = [];
  let line = "";
  for (const w of text.split(" ")) {
    if ((line + " " + w).trim().length > max && line) {
      lines.push(line);
      line = w;
    } else line = (line + " " + w).trim();
  }
  if (line) lines.push(line);
  return lines.slice(0, 5).join("\n");
}

// ------------------------------------------------------------------ one scene
export type Prepared = { clip?: string | null; sticker?: Sticker | null; scene: Scene; voice: string; voiceSec: number; picture: string | null; still?: boolean; emotePath: string };
export type Look = { dark: boolean; bgPath: string | null };

// ------------------------------------------------------------------ graphics drawn by code (facts, numbers, lists)
const PALETTE = ["0xe53935", "0x1e88e5", "0x43a047", "0xfb8c00", "0x8e24aa"];
const DARK = "0x1a1a2e";

async function graphicFilters(gr: Graphic, panel: { x: number; y: number; w: number; h: number }, dir: string, scene: number): Promise<string[]> {
  const out: string[] = [];
  let n = 0;
  const font = FONT ? `:fontfile=${FONT}` : "";
  const fit = (text: string, maxW: number, maxSize: number, k = 0.66) => Math.max(18, Math.min(maxSize, Math.floor(maxW / (Math.max(1, text.length) * k))));
  // x and y are the left edge and the vertical centre of the text.
  const text = async (t: string, x: number | string, cy: number, size: number, color: string) => {
    const f = join(dir, `g${scene}_${n++}.txt`);
    await writeFile(f, t);
    out.push(`drawtext=textfile=${f}${font}:fontcolor=${color}:fontsize=${size}:x=${x}:y=${Math.round(cy)}-text_h/2`);
  };
  const box = (x: number, y: number, w: number, h: number, color: string) => out.push(`drawbox=x=${Math.round(x)}:y=${Math.round(y)}:w=${Math.max(1, Math.round(w))}:h=${Math.max(1, Math.round(h))}:color=${color}:t=fill`);

  const aw = panel.w - 90;
  const ax = panel.x + 45;
  let ay = panel.y + 34;
  let ah = panel.h - 68;
  const centerX = (w: number) => `${panel.x}+(${panel.w}-${w})/2`;
  if (gr.title) {
    const size = fit(gr.title, aw, Math.round(ah * 0.1), 0.82);
    await text(gr.title.toUpperCase(), `${panel.x}+(${panel.w}-text_w)/2`, ay + size / 2, size, PALETTE[1]);
    ay += size + 26;
    ah -= size + 26;
  }
  const items = gr.items;
  const rowH = ah / Math.max(1, items.length);

  if (gr.kind === "stat") {
    const v = items[0].value;
    const vs = fit(v, aw, Math.round(ah * 0.5));
    await text(v, `${panel.x}+(${panel.w}-text_w)/2`, ay + ah * 0.42, vs, PALETTE[0]);
    const ls = fit(items[0].label, aw, Math.round(ah * 0.12));
    await text(items[0].label, `${panel.x}+(${panel.w}-text_w)/2`, ay + ah * 0.42 + vs * 0.75 + ls, ls, DARK);
  } else if (gr.kind === "bars") {
    const nums = items.map((it) => parseFloat(it.value.replace(/[^0-9.]/g, "")));
    const max = Math.max(...nums);
    const labW = aw * 0.3;
    const barX = ax + labW + 16;
    const barMax = aw - labW - 16 - aw * 0.16;
    for (let k = 0; k < items.length; k++) {
      const cy = ay + rowH * (k + 0.5);
      const ls = fit(items[k].label, labW, Math.round(rowH * 0.34));
      await text(items[k].label, ax, cy, ls, DARK);
      const len = Math.max(8, (nums[k] / max) * barMax);
      box(barX, cy - rowH * 0.27, len, rowH * 0.54, PALETTE[k % PALETTE.length]);
      const vs = fit(items[k].value, aw * 0.16, Math.round(rowH * 0.34));
      await text(items[k].value, Math.round(barX + len + 14), cy, vs, DARK);
    }
  } else if (gr.kind === "timeline") {
    const dotX = ax + aw * 0.24;
    box(dotX - 3, ay + rowH * 0.5, 6, rowH * (items.length - 1), "0xb0b0b0");
    for (let k = 0; k < items.length; k++) {
      const cy = ay + rowH * (k + 0.5);
      const ys = fit(items[k].label, aw * 0.17, Math.round(rowH * 0.42), 0.7);
      await text(items[k].label, ax, cy, ys, PALETTE[k % PALETTE.length]);
      box(dotX - 13, cy - 13, 26, 26, PALETTE[k % PALETTE.length]);
      const ts = fit(items[k].value, aw * 0.7, Math.round(rowH * 0.34));
      await text(items[k].value, Math.round(dotX + 42), cy, ts, DARK);
    }
  } else if (gr.kind === "versus") {
    const colW = aw / 2 - 30;
    box(panel.x + panel.w / 2 - 3, ay, 6, ah, "0xd0d0d0");
    for (let k = 0; k < 2; k++) {
      const x0 = k === 0 ? ax : panel.x + panel.w / 2 + 30;
      const hs = fit(items[k].label, colW, Math.round(ah * 0.14), 0.82);
      await text(items[k].label.toUpperCase(), x0, ay + hs, hs, PALETTE[k === 0 ? 0 : 1]);
      const pts = items[k].value.split(";").map((t) => t.trim()).filter(Boolean).slice(0, 3);
      for (let q = 0; q < pts.length; q++) {
        const size = fit(pts[q], colW, Math.round(ah * 0.1));
        await text(pts[q], x0, ay + ah * 0.34 + q * ah * 0.2, size, DARK);
      }
    }
  } else {
    for (let k = 0; k < items.length; k++) {
      const cy = ay + rowH * (k + 0.5);
      const r = Math.min(26, rowH * 0.3);
      box(ax, cy - r, r * 2, r * 2, PALETTE[k % PALETTE.length]);
      await text(String(k + 1), ax + r - 0.0, cy, Math.round(r * 1.3), "0xffffff");
      const size = fit(items[k].label, aw - r * 2 - 30, Math.round(rowH * 0.4));
      await text(items[k].label, Math.round(ax + r * 2 + 24), cy, size, DARK);
    }
  }
  void centerX;
  return out;
}

export async function renderScene(i: number, p: Prepared, prev: Prepared | null, o: StoryOptions, g: Geo, dir: string, look: Look): Promise<{ file: string; sec: number }> {
  const { scene } = p;
  const sec = p.voiceSec + 0.2 + 0.35;
  const out = join(dir, `scene${i}.mp4`);
  const long = o.format === "long";
  const dark = look.dark;
  const ink = dark ? "0xffffff" : "0x111111";

  let layout: Visual = scene.visual;
  // If a picture could not be made, fall back to a graphic or text card from the same scene instead of an empty one.
  if (layout === "photo" || layout === "ai" || layout === "pixel" || layout === "shapes") layout = p.picture ? "photo" : scene.graphic ? "graphic" : scene.text ? "card" : "character";
  if (layout === "graphic" && !scene.graphic) layout = "character";
  if (layout === "card" && !scene.text) layout = "character";

  // Which side the character stands on; with a photo the photo takes the other side (wide) or the top (vertical).
  let side = o.moveCharacter ? scene.side : "right";
  if ((layout === "photo" || layout === "graphic") && long && side === "center") side = i % 2 ? "left" : "right";
  if (layout === "card" && side === "center") side = i % 2 ? "left" : "right";

  const big = layout === "character" ? g.big : g.withPhoto;

  const inputs: string[] = look.bgPath
    ? ["-loop", "1", "-framerate", "25", "-t", sec.toFixed(2), "-i", look.bgPath]
    : ["-f", "lavfi", "-i", `color=c=${ffColor(o.bg)}:s=${g.W}x${g.H}:r=25:d=${sec.toFixed(2)}`];
  const chain: string[] = [];
  let cur = "[0:v]";
  let idx = 1;

  if (layout === "photo" && p.picture) {
    const iw = g.photo.w;
    const ih = g.photo.h;
    const ow = iw + 28;
    const oh = ih + 28;
    const px = long ? (side === "left" ? g.W - 60 - ow : 60) : g.photo.x;
    const py = g.photo.y;
    inputs.push("-loop", "1", "-framerate", "25", "-t", sec.toFixed(2), "-i", p.picture);
    // The picture is already a clean PNG of exactly the right size. The slow zoom is a gentle scale that is cropped back to the frame.
    const prep =
      o.zoom && !p.still
        ? `scale=w='trunc(${iw}*(1+0.05*t/${sec.toFixed(2)})/2)*2':h='trunc(${ih}*(1+0.05*t/${sec.toFixed(2)})/2)*2':eval=frame,crop=${iw}:${ih}`
        : `scale=${iw}:${ih}`;
    chain.push(
      `${cur}drawbox=x=${px + 10}:y=${py + 12}:w=${ow}:h=${oh}:color=black@0.20:t=fill,drawbox=x=${px + 5}:y=${py + 6}:w=${ow + 6}:h=${oh + 6}:color=black@0.12:t=fill[s${i}]`,
      `[${idx}:v]${prep},pad=${ow}:${oh}:14:14:white[ph]`,
      `[s${i}][ph]overlay=${px}:${py}[b${i}]`
    );
    cur = `[b${i}]`;
    idx++;
  } else if (layout === "graphic" && scene.graphic) {
    const ow = g.photo.w + 28;
    const oh = g.photo.h + 28;
    const px = long ? (side === "left" ? g.W - 60 - ow : 60) : g.photo.x;
    const py = g.photo.y;
    const parts = await graphicFilters(scene.graphic, { x: px, y: py, w: ow, h: oh }, dir, i);
    chain.push(
      `${cur}drawbox=x=${px + 10}:y=${py + 12}:w=${ow}:h=${oh}:color=black@0.20:t=fill,drawbox=x=${px + 5}:y=${py + 6}:w=${ow + 6}:h=${oh + 6}:color=black@0.12:t=fill,` +
        `drawbox=x=${px}:y=${py}:w=${ow}:h=${oh}:color=white:t=fill,${parts.join(",")}[b${i}]`
    );
    cur = `[b${i}]`;
  } else if (layout === "card") {
    const tf = join(dir, `card${i}.txt`);
    await writeFile(tf, wrapText(scene.text.toUpperCase(), long ? 15 : 11));
    const size = long ? 92 : 130;
    const cx = long ? (side === "left" ? 1260 : 660) : g.W / 2;
    const cy = long ? 440 : 480;
    chain.push(`${cur}drawtext=textfile=${tf}${FONT ? `:fontfile=${FONT}` : ""}:fontcolor=${ink}:fontsize=${size}:line_spacing=24:x=${cx}-text_w/2:y=${cy}-text_h/2[b${i}]`);
    cur = `[b${i}]`;
  }

  inputs.push("-loop", "1", "-framerate", "25", "-t", sec.toFixed(2), "-i", p.emotePath);
  const emoteIdx = idx++;
  const changed = !prev || prev.scene.emote !== scene.emote || prev.scene.side !== scene.side;
  const slide = o.moveCharacter && changed ? `pow(max(0,1-t/0.35),2)` : "0";
  let xe: string, ye: string;
  if (side === "left") {
    xe = `${g.margin}-420*${slide}`;
    ye = `H-h*${(1 - HIDE).toFixed(2)}`;
  } else if (side === "right") {
    xe = `W-w-${g.margin}+420*${slide}`;
    ye = `H-h*${(1 - HIDE).toFixed(2)}`;
  } else {
    xe = `(W-w)/2`;
    ye = `H-h*${(1 - HIDE).toFixed(2)}+260*${slide}`;
  }
  chain.push(
    `[${emoteIdx}:v]format=rgba,scale=${big.w}:${big.h}:force_original_aspect_ratio=decrease[e${i}]`,
    `${cur}[e${i}]overlay=x='${xe}':y='${ye}':eval=frame[c${i}]`
  );
  cur = `[c${i}]`;

  const tail: string[] = [];
  if (o.transition === "fade") tail.push(`fade=t=in:st=0:d=0.15`, `fade=t=out:st=${(sec - 0.15).toFixed(2)}:d=0.15`);
  if (o.captions !== "none") {
    const ass = join(dir, `cap${i}.ass`);
    const alone = layout === "character";
    const place = long
      ? { top: alone ? g.capTopBig : null, left: !alone && side === "left" ? 780 : g.capMarginH, right: !alone && side === "right" ? 780 : g.capMarginH }
      : { top: alone ? g.capTopBig : g.capTopPhoto, left: g.capMarginH, right: g.capMarginH };
    await writeFile(ass, sceneAss(scene.narration, p.voiceSec, o, g, dark, place, scene.vector));
    tail.push(`subtitles=${ass}${existsSync(FONTS_DIR) ? `:fontsdir=${FONTS_DIR}` : ""}`);
  }
  tail.push("format=yuv420p");
  chain.push(`${cur}${tail.join(",")}[v]`);

  inputs.push("-i", p.voice);
  const audioIdx = idx++;
  chain.push(`[${audioIdx}:a]adelay=200:all=1,apad=whole_dur=${sec.toFixed(2)},aresample=44100,aformat=channel_layouts=stereo[a]`);

  await run("ffmpeg", [
    "-y", ...inputs, "-filter_complex", chain.join(";"), "-map", "[v]", "-map", "[a]", "-t", sec.toFixed(2), "-r", "30",
    "-c:v", "libx264", "-preset", "faster", "-crf", long ? "22" : "18", "-profile:v", "high", "-movflags", "+faststart", "-pix_fmt", "yuv420p", "-c:a", "aac", "-ar", "44100", "-ac", "2", "-b:a", "128k", out,
  ], { maxBuffer: 1 << 26 });
  return { file: out, sec };
}

// ------------------------------------------------------------------ animated scene
// A moving pixel scene with the full-body character on top. Everything is drawn by code.
const EMPTY_ART: PixelArt = { kind: "pixel", sky: "day", ground: "grass", items: [], custom: [], seed: 7, backdrop: "none", fx: [], objects: [] };

// Keep sprites that stand on the ground away from the character.
function clearOfCharacter(art: PixelArt, side: "left" | "right" | "center", long: boolean): PixelArt {
  const cx = side === "left" ? (long ? 24 : 27) : side === "right" ? (long ? 76 : 73) : 50;
  const air = ["cloud", "star", "sun", "coin", "heart", "rocket", "gem", "key", "crown", "ghost", "qblock"];
  const items = art.items.map((it) => {
    if (it.y >= 0 || air.includes(it.sprite) || Math.abs(it.x - cx) >= 24) return it;
    const room = cx < 50 ? 1 : cx > 50 ? -1 : it.x < 50 ? -1 : 1;
    const nx = Math.max(6, Math.min(94, cx + room * 30));
    return { ...it, x: nx, to: it.move === "walk" || it.move === "fly" || it.move === "slide" ? it.to : nx };
  });
  return { ...art, items };
}

export async function renderAnimScene(i: number, p: Prepared, prev: Prepared | null, o: StoryOptions, g: Geo, dir: string, modelPath: string, rig: Rig | null = null): Promise<{ file: string; sec: number }> {
  const { scene } = p;
  const sec = p.voiceSec + 0.2 + 0.35;
  const out = join(dir, `scene${i}.mp4`);
  const long = o.format === "long";
  const side = o.moveCharacter ? scene.side : "right";
  const art = clearOfCharacter(scene.art && scene.art.kind === "pixel" ? scene.art : EMPTY_ART, side, long);
  const slideIn = Boolean(o.moveCharacter && (!prev || prev.scene.side !== scene.side));
  // mouth follows the voice, eyes blink (only when the character has those faces)
  const faceTrack = rig ? await buildFaceTrack(rig.faceHeads, scene.emote, p.voice, sec, i + 1, dir, `s${i}`, rig.head).catch(() => null) : null;
  const photoFg = o.pictures === "drawn" && p.picture && !p.clip ? await cutForeground(p.picture, dir, `bgfg${i}`).catch(() => null) : null; // depth layers
  const a = await prepareAnimScene(i, dir, { W: g.W, H: g.H, long }, art, scene.emote, side, slideIn, modelPath, sec, { action: scene.action && scene.action !== "none" ? scene.action : i === 0 ? "enter" : "none", point: scene.point, rig, photo: o.pictures === "drawn" ? p.picture : scene.visual === "photo" ? p.picture : null, sticker: p.sticker ?? null, photoFg: p.clip ? null : photoFg, clip: p.clip ?? null, faceTrack, motion: scene.motion ?? null, loopSlide: scene.loopSlide ?? null, mark: scene.mark ?? null, camera: scene.camera ?? null, confetti: i === 0 || scene.emote === "excited" || scene.emote === "laughing" || scene.sfx === "tada" || scene.sfx === "applause" || scene.sfx === "success" });
  const inputs: string[] = [];
  for (const r of a.raws) inputs.push("-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${r.w}x${r.h}`, "-framerate", String(a.fps), "-i", r.path);
  for (const img of a.images) {
    if (typeof img === "object" && "loopVideo" in img) inputs.push("-stream_loop", "-1", "-t", sec.toFixed(2), "-i", img.loopVideo);
    else if (typeof img === "string") inputs.push("-loop", "1", "-framerate", "30", "-t", sec.toFixed(2), "-i", img);
    else inputs.push("-f", "concat", "-safe", "0", "-t", sec.toFixed(2), "-i", img.concat);
  }
  const built = a.chain(0, 1, 2, 3, 4, `m${i}`);
  const chain = [...built.filters];
  let cur = built.out;
  const tail: string[] = [];
  if (o.transition === "fade") tail.push(`fade=t=in:st=0:d=0.15`, `fade=t=out:st=${(sec - 0.15).toFixed(2)}:d=0.15`);
  else if (o.pictures === "drawn" && i > 0 && scene.trans !== "cut") {
    // the writer chooses how the scene is entered: a white flash (default), a whip-pan blur streak, or a plain hard cut
    if (scene.trans === "whip") tail.push("avgblur=sizeX=70:sizeY=1:enable='lt(t,0.17)'");
    else tail.push("fade=t=in:st=0:d=0.14:color=white");
  }
  if (o.captions !== "none") {
    const ass = join(dir, `cap${i}.ass`);
    await writeFile(ass, sceneAss(scene.narration, p.voiceSec, o, g, false, { top: null, left: g.capMarginH, right: g.capMarginH }));
    tail.push(`subtitles=${ass}${existsSync(FONTS_DIR) ? `:fontsdir=${FONTS_DIR}` : ""}`);
  }
  tail.push("format=yuv420p");
  chain.push(`${cur}${tail.join(",")}[v]`);
  inputs.push("-i", p.voice);
  chain.push(`[${4 + a.images.length}:a]adelay=200:all=1,apad=whole_dur=${sec.toFixed(2)},aresample=44100,aformat=channel_layouts=stereo[a]`);
  await run("ffmpeg", [
    "-y", ...inputs, "-filter_complex", chain.join(";"), "-map", "[v]", "-map", "[a]", "-t", sec.toFixed(2), "-r", "30",
    "-c:v", "libx264", "-preset", "faster", "-crf", long ? "22" : "18", "-profile:v", "high", "-movflags", "+faststart", "-pix_fmt", "yuv420p", "-c:a", "aac", "-ar", "44100", "-ac", "2", "-b:a", "128k", out,
  ], { maxBuffer: 1 << 26 });
  await Promise.all(a.raws.map((r) => rm(r.path, { force: true })));
  return { file: out, sec };
}

// ------------------------------------------------------------------ thumbnail
export async function storyThumb(dir: string, title: string, emotePath: string, bg: string, bgPath: string | null = null): Promise<string | null> {
  try {
    const tf = join(dir, "sthumb.txt");
    const words = title.replace(/[<>"']/g, "").toUpperCase().split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let line = "";
    for (const w of words) {
      if ((line + " " + w).trim().length > 12 && line) {
        lines.push(line);
        line = w;
      } else line = (line + " " + w).trim();
      if (lines.length === 4) break;
    }
    if (line && lines.length < 4) lines.push(line);
    await writeFile(tf, lines.join("\n"));
    const out = join(dir, "sthumb.jpg");
    await run("ffmpeg", [
      "-y", ...(bgPath ? ["-i", bgPath] : ["-f", "lavfi", "-i", `color=c=${ffColor(bg)}:s=1280x720`]), "-i", emotePath,
      "-filter_complex",
      `${bgPath ? "[0:v]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720[bg];" : "[0:v]null[bg];"}` +
        `[1:v]format=rgba,scale=620:760:force_original_aspect_ratio=decrease[e];[bg][e]overlay=W-w-40:H-h*0.88,` +
        `drawtext=textfile=${tf}${FONT ? `:fontfile=${FONT}` : ""}:fontsize=100:fontcolor=0xFFD400:borderw=10:bordercolor=black:line_spacing=14:x=60:y=(h-text_h)/2,format=yuv420p[v]`,
      "-map", "[v]", "-frames:v", "1", "-q:v", "4", out,
    ]);
    return out;
  } catch (e) {
    console.log(`Thumbnail skipped: ${e instanceof Error ? e.message.slice(0, 120) : "error"}`);
    return null;
  }
}

// The background: the person's own photo, or a decorated one drawn in code.
async function prepareLook(db: Db, video: StoryVideo, o: StoryOptions, g: Geo, dir: string): Promise<Look> {
  try {
    if (o.bgImage) {
      const { data: row } = await db.from("backgrounds").select("path").eq("id", o.bgImage).eq("user_id", video.user_id).maybeSingle();
      if (row) {
        const src = join(dir, "bg-src");
        await download(db.storage.from("characters").getPublicUrl(row.path as string).data.publicUrl, src);
        const r = await fitBackgroundPhoto(dir, src, g.W, g.H);
        return { dark: r.dark, bgPath: r.path };
      }
    }
    const style = (o.bgStyle ?? "shapes") as BgStyle;
    if (style !== "plain") {
      const r = await makeBackground(dir, o.bg, style, g.W, g.H, video.id);
      return { dark: r.dark, bgPath: r.path };
    }
  } catch (e) {
    console.log(`Background skipped: ${e instanceof Error ? e.message.slice(0, 120) : "error"}`);
  }
  return { dark: lum(o.bg) < 0.5, bgPath: null };
}

// ------------------------------------------------------------------ whole video
export async function processStory(db: Db, video: StoryVideo): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), "autotube-story-"));
  let step = "writing";
  let picLog: Map<number, PicLog[]> = new Map(); // what happened to every scene's pictures (for the Details page)
  let photoCredits: string[] = []; // photos that need a credit (Creative Commons attribution); added to the description
  try {
    const cfg = await loadConfig(db, video.user_id, video.channel_id);
    // The person's saved drawings (Training tab) join the ready-drawn library for this video.
    clearBitmaps();
    try {
      const { data: dr } = await db.from("drawings").select("name,shapes").eq("user_id", video.user_id).limit(150);
      const kits: Record<string, Record<string, unknown>[]> = {};
      for (const d of (dr ?? []) as { name: string; shapes: Record<string, unknown>[] }[]) if (d.name && Array.isArray(d.shapes)) kits[d.name] = d.shapes;
      setUserKits(kits);
    } catch {
      setUserKits({});
    }
    const o = video.story as StoryOptions | null;
    const saved = isSavedStory(video.plan) ? video.plan : null;
    // Kaggle (the person's own free GPU) is the FIRST Drawing AI; when its free time is used up or it fails, the next one (Cloudflare...) paints
    if (o?.pictures === "drawn" && kaggleOn(cfg.kaggle) && process.env.KAGGLE_DRAW !== "off") {
      const ke = { kind: "kaggle" as const, creds: cfg.kaggle!, hf: cfg.hfToken ?? "", dir };
      const rest = cfg.arts?.length ? cfg.arts : cfg.art ? [cfg.art] : [];
      (cfg as { arts?: unknown }).arts = [ke, ...rest];
      if (!cfg.art) (cfg as { art?: unknown }).art = ke;
    }
    if (!o || (o.format !== "short" && o.format !== "long")) throw new ProviderError("This video has no story settings.");
    if ((!cfg.script && !saved) || !cfg.youtube || !cfg.google) {
      return void (await db.rpc("fail_video", { p_video: video.id, p_status: "failed", p_error: "A script writer key, your Google app or your YouTube channel is missing. Add it on the API keys tab and try again." }));
    }

    const [{ data: profileRow }, { data: emoteRows }, { data: trackRows }] = await Promise.all([
      db.from("profiles").select("preferences").eq("id", video.user_id).single(),
      scoped(db.from("emotes").select("name,path,description").eq("user_id", video.user_id), video.channel_id).order("created_at"),
      scoped(db.from("music_tracks").select("id,name,path").eq("user_id", video.user_id), video.channel_id).order("created_at"),
    ]);
    // the character's setup (rig) belongs to the channel
    const chanRow = video.channel_id ? (await db.from("channels").select("name,niche,description,audience,preferences").eq("id", video.channel_id).maybeSingle()).data : null;
    const chanPrefs = (chanRow?.preferences ?? {}) as { rig?: RigInput };
    // what this channel is about, so autopilot videos stay on topic for it
    const chanNote = chanRow && (chanRow.niche || chanRow.description || chanRow.audience)
      ? ` This is the channel "${chanRow.name}"${chanRow.niche ? `, niche: ${chanRow.niche}` : ""}${chanRow.description ? `, about: ${String(chanRow.description).slice(0, 200)}` : ""}${chanRow.audience ? `, audience: ${String(chanRow.audience).slice(0, 120)}` : ""}. Stay inside this channel's subject and speak to its audience.`
      : "";
    const prefs = (profileRow?.preferences ?? {}) as { language?: string; tone?: string; privacy?: string; footer?: string; autoThumbnail?: boolean; rig?: RigInput };
    if (chanPrefs.rig) prefs.rig = chanPrefs.rig;
    const lang = languageFor(prefs.language);
    const tone = TONES.find((t) => t.id === prefs.tone)?.name ?? TONES[0].name;
    let emoteQuery = emoteRows as { name: string; path: string; description?: string | null }[] | null;
    if (!emoteQuery) emoteQuery = ((await scoped(db.from("emotes").select("name,path").eq("user_id", video.user_id), video.channel_id).order("created_at")).data ?? []) as { name: string; path: string }[];
    const animated = o.pictures === "animated" || o.pictures === "drawn" || o.pictures === "wan";
    const modelRow = emoteQuery.find((e) => e.name === "__model");
    // a character uploaded in separate pieces (head, chest, arms, hands, legs) is stored as emotes named __part_<piece>
    const partRows = emoteQuery.filter((e) => e.name.startsWith("__part_") && (PART_KEYS as readonly string[]).includes(e.name.slice(7)));
    const hasParts = partRows.some((e) => e.name === "__part_head" || e.name === "__part_body");
    const emotes = emoteQuery.filter((e) => !e.name.startsWith("__"));
    if (animated && !modelRow && !hasParts) throw new ProviderError("Animated videos need your character. Upload the full body, or the separate pieces, on the Character tab.");
    if (!animated && emotes.length === 0) throw new ProviderError("You have no emotes. Upload some on the Character tab.");
    const tracks = (trackRows ?? []) as { id: string; name: string; path: string }[];
    const g = GEO[o.format];
    const wide = o.format === "long";

    // 1. Script (or the saved one on a retry).
    let plan: StoryPlan;
    if (saved) {
      console.log(`[video ${video.id}] resuming with the saved story`);
      plan = saved;
    } else {
      await setStatus(db, video.id, "writing");
      if (video.prompt) {
        const first = await safetyCheck(cfg.script!, video.prompt);
        if (first.flagged) return void (await blocked(db, video.id, first.categories));
      }
      const trends = !video.prompt && o.viral !== false ? await fetchTrends().catch(() => [] as string[]) : [];
      if (trends.length) console.log(`[video ${video.id}] ${trends.length} trending topics found`);
      const info: EmoteInfo[] = animated ? EMOTIONS.map((e) => ({ name: e.name, description: e.description })) : emotes.map((e) => ({ name: e.name, description: e.description ?? "" }));
      const { data: pastRows } = await scoped(db.from("videos").select("title").eq("user_id", video.user_id), video.channel_id).neq("id", video.id).not("title", "is", null).order("created_at", { ascending: false }).limit(80);
      const history = ((pastRows ?? []) as { title: string | null }[]).map((r) => r.title ?? "").filter(Boolean);
      (video as StoryVideo & { chanNote?: string }).chanNote = chanNote;
      (video as StoryVideo & { lessonsText?: string }).lessonsText = lessonsPrompt(await loadLessons(db, video.user_id, video.channel_id).catch(() => ({ good: [], bad: [] })));
      let note = "";
      plan = await planStory(cfg, video, o, info, tracks.map((t) => t.name), lang.name.split(" (")[0], tone, trends, history, note);
      for (let again = 0; again < 2; again++) {
        const twin = history.find((h) => tooSimilar(plan.title, h));
        if (!twin) break;
        console.log(`[video ${video.id}] "${plan.title}" is too close to "${twin}", writing another`);
        note = ` Your last attempt, "${plan.title}", was too close to the existing video "${twin}". Pick a completely different topic.`;
        plan = await planStory(cfg, video, o, info, tracks.map((t) => t.name), lang.name.split(" (")[0], tone, trends, history, note);
      }
      await polishScript(cfg, plan, lang.name.split(" (")[0]);
      addOutro(plan, lang.code, animated, wide);
      // The "real AI video" mode does not use face pictures, so it skips the extra writer passes that pick them (they cost free daily tokens).
      if (!wide) { makeLoop(plan, o); if (o.pictures !== "wan") await fixLoopLine(cfg, plan, lang.name.split(" (")[0]); }
      if (o.pictures !== "wan") await directEmotes(cfg, plan.scenes, info);

      step = "safety";
      await setStatus(db, video.id, "safety", { title: plan.title });
      const text = [plan.title, plan.description, ...plan.scenes.map((s) => `${s.narration} ${s.text} ${s.prompt}`)].join("\n");
      for (let i = 0; i < text.length; i += 7000) {
        const verdict = await safetyCheck(cfg.script!, text.slice(i, i + 7000));
        if (verdict.flagged) return void (await blocked(db, video.id, verdict.categories));
      }
      await db.from("videos").update({ plan }).eq("id", video.id);
      // "Let me review the script first": stop here until the person edits and approves it on the Review page
      if ((o as { reviewFirst?: boolean }).reviewFirst) {
        await db.from("videos").update({ status: "review", error: null }).eq("id", video.id);
        console.log(`[video ${video.id}] script ready, waiting for the person to review it`);
        return;
      }
    }

    // 2. Render, unless an earlier attempt already saved the finished video.
    const outPath = join(dir, "final.mp4");
    if (video.render_path) {
      const { data: file } = await db.storage.from("renders").download(video.render_path);
      if (file) await writeFile(outPath, Buffer.from(await file.arrayBuffer()));
    }
    const emoteFile = new Map<string, string>();
    const emoteFor = async (name: string) => {
      const key = animated ? "__model" : name;
      if (emoteFile.has(key)) return emoteFile.get(key)!;
      const row = animated ? modelRow! : emotes.find((e) => e.name === name) ?? emotes[0];
      const p = join(dir, `emote-${emoteFile.size}.png`);
      await download(db.storage.from("characters").getPublicUrl(row.path).data.publicUrl, p);
      emoteFile.set(key, p);
      return p;
    };

    if (!existsSync(outPath)) {
      step = "rendering";
      await setStatus(db, video.id, "rendering");
      const scenes = plan.scenes;

      wan: {
      // "Real AI video": the scenes are real video clips made by Wan 2.2 on the person's free Kaggle GPU (see wanvideo.ts). The video waits for them.
      if (o.pictures === "wan") {
        if (!modelRow && !hasParts) throw new ProviderError("Real AI video needs your character. Upload the full body, or at least a head and a chest, on the Character tab.");
        // The first frame of every clip shows the character: the full-body picture when there is one (it is the real character), otherwise the
        // pieces are put together into one picture first.
        let charUrl = modelRow ? db.storage.from("characters").getPublicUrl(modelRow.path).data.publicUrl : "";
        if (hasParts && !modelRow) {
          try {
            const files: Partial<Record<PartKey, string>> = {};
            for (const r of partRows) {
              const key = r.name.slice(7) as PartKey;
              const f = join(dir, `part-${key}.png`);
              await download(db.storage.from("characters").getPublicUrl(r.path).data.publicUrl, f);
              files[key] = f;
            }
            const asm = await buildPartsRig(files, null, dir, "wrig");
            if (asm.preview) {
              const path = `${video.user_id}/_wan-${video.id}.png`;
              const up = await db.storage.from("characters").upload(path, await readFile(asm.preview), { contentType: "image/png", upsert: true });
              if (!up.error) charUrl = db.storage.from("characters").getPublicUrl(path).data.publicUrl;
            }
          } catch (e) {
            console.log(`Character pieces for the AI video skipped: ${e instanceof Error ? e.message.slice(0, 160) : "error"}`);
          }
        }
        if (!charUrl) throw new ProviderError("The character pieces could not be put together. Check the head and chest on the Character tab, or upload the full-body picture.");
        const r = await renderWanVideo({ db, cfg, video, plan: plan as unknown as WanPlan, o, dir, outPath, g, lang: { voice: lang.voice, code: lang.code }, charUrl }, { sceneVoice, sceneAss: sceneAss as never });
        if (r === "waiting") return;
        break wan;
      }

      // Painted drawings (Training tab) that the scenes place by name are loaded once, before any scene is drawn.
      const usedKits = new Set<string>();
      for (const sc of scenes) if (sc.art?.kind === "pixel") for (const ob of sc.art.objects) usedKits.add(String(ob.raw.type));
      if (usedKits.size > 0) await loadKitImages(db, usedKits, dir);

      // Pictures (a limited number of free AI pictures, so long videos finish).
      videoStyle = (plan.look && LOOKS[plan.look]) || STYLES[[...video.id].reduce((a, c) => a + c.charCodeAt(0), 0) % STYLES.length];
      const stickers = new Map<number, Sticker>();
      const state = { ai: wide ? 70 : o.pictures === "drawn" ? 40 : 14, credits: [] as string[], used: new Set<string>(), strict: o.pictures === "drawn", log: new Map<number, PicLog[]>() };
      photoCredits = state.credits;
      picLog = state.log!;
      // Makes one scene's picture (and the cut-out subject). "fix" is an instruction added when a scene is redrawn after the quality check.
      const buildPicture = async (s: Scene, i: number, fix = ""): Promise<string | null> => {
        s = { ...s, idx: i };
        if (fix) s = { ...s, prompt: `${s.prompt}, ${fix}`, };
        state.log?.delete(i);
        if (animated) {
          // drawn videos paint everything: a scene the writer marked as a photo is painted from its search words instead
          if (s.visual === "photo") s = { ...s, visual: "ai", subject: s.subject || s.search || s.narration.split(/\s+/).slice(0, 5).join(" "), prompt: s.prompt || `a fitting scenic backdrop for: ${s.search || s.narration.slice(0, 60)}, no text` };
          // "drawn" videos: a photo scene gets a real photo that fills the whole frame; the character is animated on top of it
          if (o.pictures !== "drawn") return null;
          // painted scenes (the Drawing AI) and real photos both fall back to the other kind when one is not available
          const first = s.visual === "photo" ? "stock" : "ai";
          // the thing the line is about is painted on its own and cut out, so it can pop in, float and be pointed at
          let backdrop = s;
          let preDone: Promise<Buffer | null> | null = null; // a backdrop already being painted next to the subject (Kaggle batches them)
          let vecBuf: Buffer | null = null;
          // the painters are all down (quota used up or not answering): the scene is drawn by code in the same cartoon style instead of stalling the video for a day
          const FALL: VectorType[] = ["stage", "landscape", "sunburst"];
          const vecFallback = async (): Promise<string | null> => {
            const num = /\b\d[\d.,%x]*\b/.exec(s.narration)?.[0];
            const spec: VectorSpec = num && s.narration.length < 140 && i % 2 === 0 ? { type: "numbers", text: num.slice(0, 8) } : /\?|\b(why|how|maybe|mystery|unknown|nobody knows)\b/i.test(s.narration) ? { type: "questions" } : { type: FALL[i % FALL.length] };
            const vb = await makeVectorScene(spec, g.W * 2, g.H * 2);
            if (!vb) return null;
            const raw1 = join(dir, `pic${i}.img`);
            await writeFile(raw1, vb);
            (picLog.get(i) ?? picLog.set(i, []).get(i)!).push({ role: "backdrop", source: "built-in", note: `the painting AIs were not available, so a ${spec.type} scene was drawn by code${spec.text ? ` ("${spec.text}")` : ""}` });
            return normalizePicture(raw1, join(dir, `pic${i}.png`), g.W * 2, g.H * 2, true);
          };
          if (!fix && !s.outro && !s.vector && state.strict && state.artDown) { const f = await vecFallback(); if (f) return f; }
          if (s.outro) {
            const ob = await makeOutroSticker(dir, `sticker${i}`);
            const log0: PicLog[] = [];
            if (ob) { stickers.set(i, ob); log0.push({ role: "subject", source: "built-in", note: "like and subscribe buttons drawn by code" }); }
            const obg = await makeOutroBackdrop(g.W * 2, g.H * 2);
            if (obg) {
              log0.push({ role: "backdrop", source: "built-in", note: "sunburst backdrop drawn by code (no AI, so nothing random appears)" });
              state.log?.set(i, log0);
              const raw0 = join(dir, `pic${i}.img`);
              await writeFile(raw0, obg);
              return normalizePicture(raw0, join(dir, `pic${i}.png`), g.W * 2, g.H * 2, true);
            }
            state.log?.set(i, log0);
            backdrop = { ...s, prompt: s.prompt };
          } else if (s.vector && (await makeVectorScene(s.vector, g.W * 2, g.H * 2).then(async (vb) => { vecBuf = vb; return Boolean(vb); }))) {
            // drawn by code: no painting AI, no quota
            if (!VECTOR_IS_SUBJECT.has(s.vector.type) && s.subject) {
              const subj = `an accurate, clearly recognisable picture of: ${s.subject}${fix ? `, ${fix}` : ""}`;
              let st: Sticker | null = null;
              for (let attempt = 0; attempt < 2 && !st; attempt++) {
                const sb = await fetchPicture({ ...s, role: "subject", prompt: `${subj}, a single object, centred, isolated on a plain pure white background, the whole object visible, same art style as: ${videoStyle}, bold outlines`, search: s.subject, visual: "ai" }, cfg, wide, state, "ai", true).catch((e) => { if (state.strict && limitWaitMs(e)) { state.artDown = true; return null; } throw e; });
                st = sb ? await makeSticker(sb, dir, `sticker${i}_${attempt}`).catch(() => null) : null;
              }
              if (st) stickers.set(i, st);
            }
            (picLog.get(i) ?? picLog.set(i, []).get(i)!).push({ role: "backdrop", source: "built-in", note: `${s.vector.type} scene drawn by code${s.vector.text ? ` ("${s.vector.text}${s.vector.text2 ? ` / ${s.vector.text2}` : ""}")` : ""}: no AI used` });
            const rawv = join(dir, `pic${i}.img`);
            await writeFile(rawv, vecBuf as Buffer);
            return normalizePicture(rawv, join(dir, `pic${i}.png`), g.W * 2, g.H * 2, true);
          } else if (first === "ai" && s.subject) {
            const subj = `an accurate, clearly recognisable picture of: ${s.subject}${fix ? `, ${fix}` : ""}`;
            // with Kaggle the backdrop is asked for at the same time as the subject, so both go into the same notebook run
            const kgNow = cfg.arts?.[0]?.kind === "kaggle" && !state.artOff?.has(0);
            const pre = kgNow ? fetchPicture({ ...s, role: "backdrop", prompt: placeOnly(s.prompt || s.search || s.narration, s.subject) }, cfg, wide, state, first, true).catch(() => null) : null;
            preDone = pre;
            let st: Sticker | null = null;
            // one retry, because a painting can occasionally come out wrong or the cut-out can fail
            for (let attempt = 0; attempt < 2 && !st; attempt++) {
              if (state.strict && state.artDown) break;
              const sb = await fetchPicture({ ...s, role: "subject", prompt: `${subj}, a single object, centred, isolated on a plain pure white background, the whole object visible, correct real-world shape and colours, same art style as: ${videoStyle}, soft flat shading, no ground, no shadow, no text, no extra objects` }, cfg, wide, state, "ai").catch((e) => { if (state.strict && limitWaitMs(e)) { state.artDown = true; return null; } throw e; });
              st = sb ? await makeSticker(sb, dir, `sticker${i}_${attempt}`).catch(() => null) : null;
            }
            if (st) {
              stickers.set(i, st);
              (picLog.get(i) ?? picLog.set(i, []).get(i)!).push({ role: "subject", source: "cut-out", provider: st.cut, note: "the drawn object was cut out of its background" });
            } else backdrop = { ...s, prompt: `${s.subject}, ${s.prompt}` };
            if (st) backdrop = { ...s, prompt: placeOnly(s.prompt || s.search || s.narration, s.subject) };
          }
          let buf: Buffer | null = null;
          try {
            if (preDone && stickers.has(i)) buf = await preDone;
            if (!buf) buf = await fetchPicture({ ...backdrop, role: "backdrop" }, cfg, wide, state, first, true);
            if (!buf) buf = await fetchPicture({ ...s, role: "backdrop", prompt: s.prompt || s.search || s.narration, search: s.search || s.prompt || s.narration }, cfg, wide, state, first === "stock" ? "ai" : "stock", true);
          } catch (e) {
            // all painters used up or failing (scenes run side by side, so another scene may not have noticed yet): finish this scene with a code-drawn one, never stall the whole video
            if (fix || !(state.strict && limitWaitMs(e))) throw e;
            state.artDown = true;
            const f = await vecFallback();
            if (f) return f;
            throw e;
          }
          if (!buf) return null;
          const raw = join(dir, `pic${i}.img`);
          await writeFile(raw, buf);
          // double size, so the slow camera move is sampled smoothly
          return normalizePicture(raw, join(dir, `pic${i}.png`), g.W * 2, g.H * 2, true);
        }
        if (s.art && (s.visual === "pixel" || s.visual === "shapes")) {
          try {
            const f = join(dir, `code${i}.png`);
            await renderCodeArt(s.art, g.photo.w, g.photo.h, f);
            state.log?.set(i, [{ role: "backdrop", source: "code-drawn shapes", note: "drawn by the program from the writer's shapes (no AI picture)" }]);
            return f;
          } catch (e) {
            console.log(`Code picture failed: ${e instanceof Error ? e.message.slice(0, 100) : "error"}`);
            return null;
          }
        }
        if ((s.visual !== "photo" && s.visual !== "ai") || o.pictures === "code") return null;
        const buf = await fetchPicture(s, cfg, wide, state, o.pictures ?? "ai");
        if (!buf) return null;
        const raw = join(dir, `pic${i}.img`);
        await writeFile(raw, buf);
        return normalizePicture(raw, join(dir, `pic${i}.png`), g.photo.w, g.photo.h);
      };
      if (o.pictures === "drawn" && !wide) console.log(`[video ${video.id}] ${pickVectors(scenes)} scenes will be drawn by code`);
      const pictures = await mapLimit(scenes, cfg.arts?.[0]?.kind === "kaggle" ? scenes.length : 2, async (s, i) => {
        try {
          return await buildPicture(s, i);
        } catch (e) {
          // whatever part of a scene hit "painters used up" first: the painters are down for this video, so the scene is made again, now straight as a code-drawn one
          if (state.strict && limitWaitMs(e)) {
            console.log(`Scene ${i + 1}: the painters are used up, drawing it by code (${(e instanceof Error ? e.stack ?? e.message : String(e)).split("\n").slice(0, 3).join(" | ").slice(0, 260)})`);
            state.artDown = true;
            return buildPicture(s, i);
          }
          throw e;
        }
      });

      // the last picture is the first one again, so the loop has no jump (Shorts only)
      if (o.format === "short" && o.pictures === "drawn" && scenes.length > 3 && pictures[0] && scenes[0].visual === "ai" && scenes[scenes.length - 1].loopSlide != null && scenes[scenes.length - 1].visual === "ai") {
        pictures[scenes.length - 1] = pictures[0];
        state.log?.set(scenes.length - 1, [...(state.log.get(scenes.length - 1) ?? []).filter((l) => l.role === "subject"), { role: "backdrop", source: "same as scene 1", note: "reused so the Short loops without a jump" }]);
      }

      step = "voicing";
      await setStatus(db, video.id, "voicing");
      const voices = await mapLimit(scenes, 3, async (s, i) => {
        const f = join(dir, `voice${i}.mp3`);
        await writeFile(f, await sceneVoice(cfg, s.narration, lang.voice, lang.code));
        return { file: f, sec: (await probeSeconds(f)) || Math.max(1.5, s.narration.length / 14) };
      });

      step = "rendering";
      await setStatus(db, video.id, "rendering");
      // A character made of separate pieces: assembled once, then every arm and the head move on their own.
      let rig: Rig | null = null;
      if (animated && hasParts) {
        try {
          const files: Partial<Record<PartKey, string>> = {};
          for (const r of partRows) {
            const key = r.name.slice(7) as PartKey;
            const f = join(dir, `part-${key}.png`);
            await download(db.storage.from("characters").getPublicUrl(r.path).data.publicUrl, f);
            files[key] = f;
          }
          // faces the person made in the emote studio: the head changes to match each scene's feeling
          const faces: Record<string, string> = {};
          for (const r of emoteQuery.filter((e) => e.name.startsWith("__face_"))) {
            const f = join(dir, `${r.name}.png`);
            try { await download(db.storage.from("characters").getPublicUrl(r.path).data.publicUrl, f); faces[r.name.slice(7)] = f; } catch { /* skipped */ }
          }
          rig = await buildPartsRig(files, modelRow ? await emoteFor("") : null, dir, "prig", faces);
          if (!modelRow && rig.preview) emoteFile.set("__model", rig.preview);
        } catch (e) {
          console.log(`Character parts skipped: ${e instanceof Error ? e.message.slice(0, 160) : "error"}`);
          if (!modelRow) throw new ProviderError("The character pieces could not be put together. Check the head and chest on the Character tab, or upload the full-body picture.");
        }
      }
      const prepared: Prepared[] = [];
      for (let i = 0; i < scenes.length; i++) {
        prepared.push({ scene: scenes[i], voice: voices[i].file, voiceSec: voices[i].sec, picture: pictures[i], sticker: stickers.get(i) ?? null, still: scenes[i].visual === "pixel" || scenes[i].visual === "shapes", emotePath: await emoteFor(scenes[i].emote) });
      }
      // real picture-to-video on a free Kaggle GPU (when the Kaggle secrets are set): the hook and a few more scenes
      if (o.pictures === "drawn" && kaggleOn(cfg.kaggle) && !wide && scenes.length > 3) {
        const order = [...new Set([0, 3, 6, 9, 1, 4, 7, 2, 5, 8, 10, 11].filter((k) => k < scenes.length))]
          .filter((k) => prepared[k]?.picture && !prepared[k].scene.outro && !prepared[k].scene.vector)
          .slice(0, Number(process.env.KAGGLE_CLIPS) || 4);
        const clips = await kaggleAnimate(cfg.kaggle, order.map((k) => ({ i: k, file: prepared[k].picture as string })), cfg.hfToken ?? "", dir);
        for (const [k, f] of clips) {
          prepared[k].clip = f;
          (picLog.get(k) ?? picLog.set(k, []).get(k)!).push({ role: "motion", source: "AI video", provider: "Kaggle free GPU (Stable Video Diffusion)", note: "this picture was animated by an open picture-to-video model on a free Kaggle GPU" });
        }
      }
      // the free picture-to-video AI: as many scenes as the free GPU time allows (hook first, then spread out); when the free time is used up the rest keep the normal animation (needs a Hugging Face token)
      if (o.pictures === "drawn" && cfg.hfToken && !wide && scenes.length > 3) {
        for (const i of [...new Set([0, 3, 6, 9, 1, 4, 7, 2, 5, 8, 10, 11].filter((k) => k < scenes.length))].slice(0, Number(process.env.HF_VIDEO_CLIPS) || 3)) {
          const pic = prepared[i]?.picture;
          if (!pic || prepared[i]?.scene.outro || prepared[i]?.clip) continue;
          const v = await animatePicture(pic, `${scenes[i].prompt || scenes[i].subject || "cartoon scene"}, gentle natural motion, cartoon animation`, cfg.hfToken, dir, `i2v${i}`, Math.min(4, voices[i].sec)).catch(() => null);
          if (v) {
            prepared[i].clip = v.file;
            (picLog.get(i) ?? picLog.set(i, []).get(i)!).push({ role: "motion", source: "AI video", provider: v.space, note: "this picture was animated by a free picture-to-video AI" });
          }
        }
      }
      // every other picture still gets real motion drawn by code (bubbles, stars, leaves, drifting fish / birds / planets, rain, snow...), chosen from the words of the line
      if (o.pictures === "drawn" && process.env.FX_CLIPS !== "off") {
        await mapLimit(scenes.map((_, i) => i), 2, async (i) => {
          const pr = prepared[i];
          if (!pr?.picture || pr.clip || pr.scene.outro || pr.scene.vector) return;
          const d = designFx(`${pr.scene.narration} ${pr.scene.subject ?? ""} ${pr.scene.prompt ?? ""}`, i);
          const f = await makeFxClip(pr.picture, d, g.W, g.H, voices[i].sec + 1.2, dir, `fx${i}`, i);
          if (f) {
            pr.clip = f;
            (picLog.get(i) ?? picLog.set(i, []).get(i)!).push({ role: "motion", source: "built-in", note: `drawn motion: ${[...d.fx, ...d.drift].join(", ")}` });
          }
        });
      }
      const look = await prepareLook(db, video, o, g, dir);
      const rendered: { file: string; sec: number }[] = [];
      if (animated && !rig && modelRow && prefs.rig?.neck) {
        try {
          rig = await buildRig(await emoteFor(""), prefs.rig ?? {}, dir, "rig");
        } catch (e) {
          console.log(`Character rig skipped: ${e instanceof Error ? e.message.slice(0, 120) : "error"}`);
        }
      }
      const qualityGate = async (): Promise<QcReport> => {
        const rep: QcReport = { checked: 0, fixed: 0, skipped: 0, notes: [], passed: true, at: new Date().toISOString() };
        const lastIdx = () => prepared.length - 1;
        const protectedScene = (i: number) => i === 0 || i === lastIdx() || Boolean(prepared[i].scene.outro) || prepared.length <= 4;
        const look = async (idxs: number[]) => {
          const items: QcItem[] = [];
          const result = new Map<number, Verdict>();
          for (const i of idxs) {
            const fr = await sceneFrame(rendered[i].file, rendered[i].sec, dir, `s${i}`);
            if (await blackShare(rendered[i].file) > 0.5) result.set(i, { ok: false, problem: "broken", note: "the picture is black" });
            else if (fr) items.push({ n: i, narration: prepared[i].scene.narration, subject: prepared[i].scene.subject ?? "", frame: fr });
          }
          for (const [n, v] of await judgeScenes(cfg.script, items)) result.set(n, v);
          return result;
        };
        let verdicts = await look(prepared.map((_, i) => i));
        rep.checked = prepared.length;
        const bad = [...verdicts].filter(([, v]) => !v.ok).map(([i]) => i);
        for (const i of bad) {
          let v = verdicts.get(i)!;
          let ok = false;
          for (let attempt = 1; attempt <= 2 && !ok; attempt++) {
            console.log(`[video ${video.id}] scene ${i + 1} failed the check (${v.problem}: ${v.note}), redrawing (try ${attempt} of 2)`);
            const hint = v.problem === "unsafe" ? "a clean, family-friendly picture with no people undressed, no nudity, no blood and no weapons" : v.problem === "text" ? "absolutely no text, letters, numbers, logos or watermarks" : v.problem === "cut" ? "the whole subject fully inside the picture with space around it" : v.problem === "wrong_subject" ? `it must clearly show ${prepared[i].scene.subject ?? "the subject"}` : "clean, simple, clearly drawn shapes";
            try {
              stickers.delete(i);
              const pic = await buildPicture(prepared[i].scene, i, hint);
              if (pic) prepared[i].picture = pic;
              prepared[i].sticker = stickers.get(i) ?? null;
              rendered[i] = await renderAnimScene(i, prepared[i], i ? prepared[i - 1] : null, o, g, dir, prepared[i].emotePath, rig);
              v = (await look([i])).get(i) ?? { ok: true, problem: "none", note: "" };
              ok = v.ok;
            } catch (e) {
              if (limitWaitMs(e)) { console.log(`[video ${video.id}] the painters are used up: scene ${i + 1} keeps its current picture`); break; }
              console.log(`[video ${video.id}] redraw of scene ${i + 1} failed: ${e instanceof Error ? e.message.slice(0, 80) : "error"}`);
            }
          }
          if (ok) { rep.fixed++; rep.notes.push(`Scene ${i + 1}: fixed (${v.problem === "none" ? "redrawn" : verdicts.get(i)!.problem})`); }
          else if (verdicts.get(i)!.problem === "unsafe" || v.problem === "unsafe") {
            if (!protectedScene(i)) { prepared[i] = null as unknown as Prepared; rep.skipped++; rep.notes.push(`Scene ${i + 1}: removed, the picture was not family-friendly`); }
            else throw new Error(`Scene ${i + 1} had a picture that is not family-friendly and could not be replaced, so nothing was published`);
          }
          else if (!protectedScene(i)) { prepared[i] = null as unknown as Prepared; rep.skipped++; rep.notes.push(`Scene ${i + 1}: skipped after 2 fixes (${verdicts.get(i)!.problem})`); }
          else { rep.passed = false; rep.notes.push(`Scene ${i + 1}: still weak after 2 fixes, kept because it cannot be removed`); }
        }
        // remove the skipped scenes from every list, in step
        for (let i = prepared.length - 1; i >= 0; i--) if (!prepared[i]) { prepared.splice(i, 1); rendered.splice(i, 1); }
        return rep;
      };
      for (let i = 0; i < prepared.length; i++) {
        rendered.push(
          animated
            ? await renderAnimScene(i, prepared[i], i ? prepared[i - 1] : null, o, g, dir, prepared[i].emotePath, rig)
            : await renderScene(i, prepared[i], i ? prepared[i - 1] : null, o, g, dir, look)
        );
        if (i % 10 === 9) await setStatus(db, video.id, "rendering");
      }

      // Quality gate: the AI looks at every scene; a scene with a clear problem is redrawn up to 2 times, then skipped.
      if (animated) {
        step = "checking";
        const report = await qualityGate();
        await db.from("videos").update({ qc: report }).eq("id", video.id);
        step = "rendering";
        await setStatus(db, video.id, "rendering");
      }

      const listPath = join(dir, "list.txt");
      await writeFile(listPath, rendered.map((r) => `file '${r.file}'`).join("\n"));
      const joined = join(dir, "joined.mp4");
      await run("ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", listPath, "-c", "copy", joined], { maxBuffer: 1 << 26 });
      const total = rendered.reduce((a, r) => a + r.sec, 0);

      // Music and sound effects under the voice.
      const mixArgs: string[] = ["-y", "-i", joined];
      // the voice is cleaned and levelled; a copy of it ([vk]) makes the music dip while someone speaks
      const filters: string[] = ["[0:a]highpass=f=70,acompressor=threshold=0.125:ratio=3:attack=5:release=120:makeup=2,asplit=2[vo][vk]"];
      const labels = ["[vo]"];
      let n = 1;
      let musicPath: string | null = null;
      let musicUsed = o.music === "none" ? "none" : "";
      if (o.music !== "none") {
        const pick = tracks.find((t) => t.id === o.music) ?? (o.music === "ai" ? tracks.find((t) => t.name === plan.musicTrack) ?? (MUSIC_NAMES.some((n) => n.toLowerCase() === String(plan.musicTrack).toLowerCase()) ? undefined : tracks[0]) : undefined);
        if (pick) {
          const ext = pick.path.split(".").pop() ?? "mp3";
          const f = join(dir, `music.${ext}`);
          const { data } = await db.storage.from("music").download(pick.path);
          if (data) {
            await writeFile(f, Buffer.from(await data.arrayBuffer()));
            musicPath = f;
            musicUsed = `your track: ${pick.name}`;
          }
        }
        if (!musicPath) {
          // the built-in soft music library: the writer's pick, the one chosen in the form, or one matching the mood of the topic
          const want = o.music.startsWith("lib:") ? o.music.slice(4) : plan.musicTrack;
          const mood = /scary|dark|mystery|horror|secret|crime|conspir/i.test(plan.category) ? "Quiet Mystery" : /game|fun|comedy|funny/i.test(plan.category) ? "Playful Breeze" : /space|science|universe/i.test(plan.category) ? "Dreamy Clouds" : "Calm Morning";
          const name = MUSIC_NAMES.find((n) => n.toLowerCase() === String(want).toLowerCase()) ?? mood;
          try { musicPath = await makeMusic(name, dir); musicUsed = `built-in: ${name}`; } catch { musicPath = await makePad(dir, false); musicUsed = "built-in: soft pad"; }
        }
      }
      if (musicPath) {
        // louder base level than before, because it ducks under the voice and swells back in the gaps
        const vol = { low: 0.16, medium: 0.3, high: 0.5 }[o.musicVolume];
        mixArgs.push("-stream_loop", "-1", "-i", musicPath);
        filters.push(`[${n}:a]aresample=44100,aformat=channel_layouts=stereo,volume=${vol},afade=t=in:d=1.5,afade=t=out:st=${Math.max(0, total - 3).toFixed(2)}:d=3[mu0]`);
        filters.push(`[mu0][vk]sidechaincompress=threshold=0.02:ratio=10:attack=15:release=450:makeup=1[mu]`);
        labels.push("[mu]");
        n++;
      }
      if (!musicPath) filters.push("[vk]anullsink");
      if (o.sfx) {
        let at = 0;
        const events: { kind: string; t: number }[] = [];
        prepared.forEach((p, i) => {
          const auto: Record<string, string> = { shocked: "gasp", laughing: "giggle", sad: "sigh", scared: "heartbeat", excited: "sparkle", love: "chime", proud: "success", angry: "thud", confused: "bloop" };
          const byAction: Record<string, string> = { enter: "pop", point: "ding", present: "whoosh" };
          const pickSfx = p.scene.sfx !== "none" ? p.scene.sfx : animated ? byAction[p.scene.action ?? "none"] ?? (i % 2 === 0 ? auto[p.scene.emote] : undefined) ?? "none" : "none";
          if (pickSfx !== "none") events.push({ kind: pickSfx, t: at + (animated ? 0.3 : 0) });
          at += rendered[i].sec;
        });
        const cap = wide ? 80 : 30;
        const stride = Math.max(1, Math.ceil(events.length / cap));
        for (const ev of events.filter((_, i) => i % stride === 0)) {
          const sfxFile = await makeSfx(ev.kind, dir);
          if (!sfxFile) continue;
          mixArgs.push("-i", sfxFile);
          filters.push(`[${n}:a]adelay=${Math.round(ev.t * 1000 + 50)}:all=1,volume=0.5[x${n}]`);
          labels.push(`[x${n}]`);
          n++;
        }
      }
      {
        // everything is mixed, then brought to the loudness YouTube aims for (-14 LUFS) with a safety limiter
        filters.push(`${labels.join("")}amix=inputs=${labels.length}:duration=first:normalize=0:dropout_transition=0[mixed]`);
        filters.push("[mixed]loudnorm=I=-14:TP=-1.5:LRA=9,alimiter=limit=0.95[aout]");
        mixArgs.push("-filter_complex", filters.join(";"), "-map", "0:v", "-map", "[aout]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "44100", "-t", total.toFixed(2), outPath);
        await run("ffmpeg", mixArgs, { maxBuffer: 1 << 26 });
      }

      // Everything that went into this video, shown on its Details page in the Library
      try {
        const kept = new Set(prepared.map((p) => p.scene));
        const lv = lockedVoice.get(cfg);
        const details = {
          version: 1,
          madeAt: new Date().toISOString(),
          pictures: o.pictures, format: o.format, language: lang.code,
          voice: lv ? (lv.kind === "edge" ? `Microsoft Edge voice ${lv.voice}` : lv.kind === "elevenlabs" ? "ElevenLabs voice" : `OpenAI-style voice ${lv.voice}`) : "unknown",
          music: musicUsed, musicVolume: o.musicVolume, look: plan.look ?? null, sources: plan.sources ?? [],
          title: plan.title, description: plan.description, tags: plan.tags, category: plan.category,
          credits: [...new Set(photoCredits)],
          scenes: scenes.map((s, i) => ({
            n: i + 1, used: kept.has(s), narration: s.narration, emotion: s.emote, side: s.side, action: s.action, motion: s.motion ?? null,
            subject: s.subject ?? null, plannedPicture: s.visual, backdropPrompt: s.prompt, search: s.search, onScreenText: s.text, sound: s.sfx,
            subscribeScene: Boolean(s.outro), loopEnd: s.loopSlide != null, voiceSeconds: Math.round((voices[i]?.sec ?? 0) * 10) / 10,
            pictures: picLog.get(i) ?? [],
          })),
        };
        await db.from("videos").update({ details }).eq("id", video.id);
      } catch (e) {
        console.log(`Could not save the video details: ${e instanceof Error ? e.message.slice(0, 100) : "error"}`);
      }

      try {
        const path = `${video.user_id}/${video.id}.mp4`;
        const { error } = await db.storage.from("renders").upload(path, await readFile(outPath), { contentType: "video/mp4", upsert: true });
        if (error) console.log(`Could not keep the finished video for the library: ${error.message.slice(0, 120)}`);
        else await db.from("videos").update({ render_path: path }).eq("id", video.id);
      } catch {
        /* saving the render is a convenience only (free storage allows files up to 50 MB) */
      }
      }
    }

    // Last look before publishing: the file must have a picture, a voice that can be heard and a sensible length.
    {
      const probs = await finalProblems(outPath, wide ? 60 : 10, wide ? 1500 : 59);
      if (probs.length) throw new ProviderError(`The quality check stopped this video: ${probs.join(", ")}. Press retry to make it again.`);
    }

    // 3. Publish.
    step = "uploading";
    await setStatus(db, video.id, "uploading");
    const token = await youtubeAccessToken(cfg.youtube, cfg.google);
    const footer = clean(prefs.footer ?? "", 500);
    const description = `${clean(plan.description, 4000)}${footer ? `\n\n${footer}` : ""}${plan.sources?.length ? `\n\nSources:\n${plan.sources.map((x) => `- ${x}`).join("\n")}` : ""}${photoCredits.length ? `\n\nPhoto credits:\n${[...new Set(photoCredits)].slice(0, 8).join("\n")}` : ""}\n\nThis video was made with AI.${o.format === "short" ? "\n\n#Shorts" : ""}`;
    const ytId = await youtubeUpload(token, outPath, {
      title: clean(plan.title, 100),
      description,
      tags: plan.tags,
      category: ytCategoryFor(plan.category),
      privacy: ["private", "unlisted", "public"].includes(prefs.privacy ?? "") ? (prefs.privacy as string) : process.env.YOUTUBE_PRIVACY || "private",
    });
    if (wide && prefs.autoThumbnail !== false) {
      // Long videos get a character thumbnail (YouTube ignores thumbnails on Shorts).
      const emotePath = await emoteFor(plan.scenes.find((s) => /shock|surpris|wow|excit/.test(s.emote))?.emote ?? plan.scenes[0].emote);
      const thumb = await storyThumb(dir, plan.title, emotePath, o.bg, existsSync(join(dir, "bg.png")) ? join(dir, "bg.png") : null);
      if (thumb) await youtubeThumbnailFile(token, ytId, thumb).catch(() => undefined);
    }

    // the finished video stays in the person's storage, so the library can play it without YouTube
    await setStatus(db, video.id, "published", { title: clean(plan.title, 100), description, youtube_video_id: ytId, error: null });
    await pruneRenders(db, video.user_id);
    // the AI reviews the finished video and keeps 5 good and 5 bad points for the next ones
    await reviewVideo(db, cfg, video, plan, outPath, dir);
  } catch (e) {
    const base = e instanceof ProviderError ? e.message : e instanceof Error ? `Something went wrong: ${e.message}` : "Something went wrong.";
    const message = `Stopped while ${STEP_LABEL[step] ?? step}. ${base}`;
    console.error(`[video ${video.id}]`, message);
    await failOrPause(db, video, e, message);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
