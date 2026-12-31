// Fills the Studio "Sounds" library. Two sources, both free and both safe for monetized videos:
//   1. "generated": sounds and music made by our own code (worker/animsound.ts). They are original, so no attribution is needed.
//   2. "openverse": recordings from Openverse (openverse.org) that carry ONLY a CC0, public-domain or CC BY licence.
//      Anything that is NonCommercial, NoDerivatives or ShareAlike is refused. CC BY keeps its credit line so it can be pasted into a description.
// The owner presses "Build / refresh" on the Sounds tab; the worker then adds what is missing. Nothing is deleted.
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { Db } from "./pipeline";
import { SFX_CATALOG, MOODS, hasSfx, renderAmbience, renderMusic, renderSfx, musicBpm, writeWav, type Mood } from "./animsound";

const run = promisify(execFile);
const BUCKET = "sound-library";
const ORIGINAL = "Original work made by AutoTube. Free for any use, including monetized videos. No credit needed.";

type Row = {
  kind: "music" | "sfx" | "ambience";
  title: string;
  category: string;
  mood?: string | null;
  tags: string[];
  duration_sec: number | null;
  format: string;
  size_bytes: number | null;
  bpm?: number | null;
  source: "generated" | "openverse";
  source_id: string;
  source_url?: string | null;
  creator?: string | null;
  licence: string;
  licence_code: "cc0" | "pdm" | "by" | "original";
  licence_url?: string | null;
  attribution?: string | null;
  monetizable: boolean;
  storage_path: string;
};

export type BuildStatus = { state: "running" | "done" | "failed"; startedAt: string; finishedAt?: string; generated?: number; openverse?: number; skipped?: number; notes: string[] };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function toMp3(wav: string, out: string, kbps: number, filter?: string) {
  await run("ffmpeg", ["-y", "-loglevel", "error", "-i", wav, ...(filter ? ["-af", filter] : []), "-ar", "44100", "-ac", "2", "-codec:a", "libmp3lame", "-b:a", `${kbps}k`, out]);
}
async function seconds(file: string): Promise<number> {
  const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", file]);
  return Math.round(parseFloat(stdout) * 100) / 100;
}

async function upload(db: Db, path: string, body: Buffer, contentType: string) {
  const { error } = await db.storage.from(BUCKET).upload(path, body, { contentType, upsert: true });
  if (error) throw new Error(`Upload failed for ${path}: ${error.message}`);
}

async function existing(db: Db, source: string): Promise<Set<string>> {
  const have = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("sound_library").select("source_id").eq("source", source).range(from, from + 999);
    if (error) throw new Error(`Cannot read sound_library (did you run supabase/update-24-sound-library.sql?): ${error.message}`);
    for (const r of data ?? []) have.add((r as { source_id: string }).source_id);
    if (!data || data.length < 1000) break;
  }
  return have;
}

async function insert(db: Db, row: Row) {
  const { error } = await db.from("sound_library").upsert(row, { onConflict: "source,source_id" });
  if (error) throw new Error(`Cannot save ${row.title}: ${error.message}`);
}

// ------------------------------------------------------------------ 1. made by our own code
const SFX_GROUP: Record<string, string> = { transition: "Transitions", comedy: "Comedy and reactions" };
const SFX_TAGS: Record<string, string[]> = {
  whoosh: ["swish", "air", "movement"], swoosh_whip: ["whip", "fast", "swish"], riser_boom: ["riser", "impact", "build up"], glitch: ["digital", "error", "tech"],
  fade_down: ["fade", "swell", "soft"], boing: ["spring", "bounce", "cartoon"], record_scratch: ["freeze", "stop", "dj"], bloop: ["drop", "water", "sweat"],
  question: ["confused", "huh", "rise"], stab: ["shock", "scare", "sting"], ding: ["bell", "highlight", "notification"], camera_flash: ["photo", "zip", "flash"],
  slowmo: ["slow motion", "drop", "dramatic"], steam: ["anger", "hiss", "air"],
};
const AMB_LABEL: Record<string, string> = {
  traffic: "Traffic", birds: "Birds", wind: "Wind", rain: "Rain", crowd: "Crowd murmur", school: "School yard", office: "Office", shop: "Shop with scanner beeps", restaurant: "Restaurant",
  water: "Waves", night: "Night crickets", hum: "Room hum", space: "Space drone", machines: "Machines", arcade: "Arcade bleeps",
};
// each mood in several keys and speeds: a bigger choice for the same cartoon feel
const MUSIC_VARIANTS: { tag: string; shift: number; tempo: number }[] = [
  { tag: "A", shift: 0, tempo: 1 }, { tag: "B", shift: 3, tempo: 0.92 }, { tag: "C", shift: -2, tempo: 1.1 }, { tag: "D", shift: 5, tempo: 1.0 },
];
const SFX_PITCH = [{ tag: "deep", rate: 0.72, label: "deep" }, { tag: "high", rate: 1.38, label: "high" }];

async function buildGenerated(db: Db, dir: string, deadline: number): Promise<{ added: number; notes: string[] }> {
  const have = await existing(db, "generated");
  let added = 0;
  const notes: string[] = [];
  const common = { source: "generated" as const, licence: "Original work (CC0-style, no credit needed)", licence_code: "original" as const, monetizable: true, creator: "AutoTube", attribution: ORIGINAL };
  const put = async (id: string, row: Omit<Row, "source" | "source_id" | "storage_path" | "licence" | "licence_code" | "monetizable" | "format" | "size_bytes">, mp3: string) => {
    if (Date.now() > deadline) return;
    const body = await readFile(mp3);
    const storage_path = `generated/${id}.mp3`;
    await upload(db, storage_path, body, "audio/mpeg");
    await insert(db, { ...common, ...row, source_id: id, format: "mp3", size_bytes: (await stat(mp3)).size, storage_path });
    added++;
  };

  for (const s of SFX_CATALOG) {
    if (s.category === "ambience") continue;
    if (!hasSfx(s.id)) continue;
    const wav = join(dir, `${s.id}.wav`);
    const need = [s.id, ...SFX_PITCH.map((p) => `${s.id}_${p.tag}`)].filter((x) => !have.has(x));
    if (!need.length) continue;
    await writeWav(wav, renderSfx(s.id));
    const group = SFX_GROUP[s.category] ?? cap(s.category);
    const base = SFX_TAGS[s.id] ?? [];
    if (!have.has(s.id)) {
      const mp3 = join(dir, `${s.id}.mp3`);
      await toMp3(wav, mp3, 128);
      await put(s.id, { kind: "sfx", title: s.name, category: group, tags: [s.category, ...base], duration_sec: await seconds(mp3) }, mp3);
    }
    for (const p of SFX_PITCH) {
      const id = `${s.id}_${p.tag}`;
      if (have.has(id)) continue;
      const mp3 = join(dir, `${id}.mp3`);
      await toMp3(wav, mp3, 128, `asetrate=${Math.round(44100 * p.rate)},aresample=44100`);
      await put(id, { kind: "sfx", title: `${s.name} (${p.label})`, category: group, tags: [s.category, p.label, ...base], duration_sec: await seconds(mp3) }, mp3);
    }
  }

  for (const [kind, label] of Object.entries(AMB_LABEL)) {
    const id = `amb_${kind}`;
    if (have.has(id)) continue;
    const wav = join(dir, `${id}.wav`);
    await writeWav(wav, renderAmbience(kind, 30));
    const mp3 = join(dir, `${id}.mp3`);
    await toMp3(wav, mp3, 96);
    await put(id, { kind: "ambience", title: `${label} (30 s loop-friendly)`, category: "Places and ambience", tags: ["ambience", "background", kind], duration_sec: await seconds(mp3) }, mp3);
  }

  for (const mood of MOODS as Mood[]) {
    for (const v of MUSIC_VARIANTS) {
      const id = `music_${mood}_${v.tag.toLowerCase()}`;
      if (have.has(id)) continue;
      const wav = join(dir, `${id}.wav`);
      await writeWav(wav, renderMusic(mood, 48, v.shift, v.tempo));
      const mp3 = join(dir, `${id}.mp3`);
      await toMp3(wav, mp3, 128);
      await put(id, { kind: "music", title: `${cap(mood)} cartoon loop ${v.tag}`, category: cap(mood), mood, tags: [mood, "cartoon", "loop", "instrumental"], duration_sec: await seconds(mp3), bpm: musicBpm(mood, v.tempo) }, mp3);
    }
  }
  if (Date.now() > deadline) notes.push("Ran out of time while making the built-in sounds; the next build continues.");
  return { added, notes };
}

// ------------------------------------------------------------------ 2. Openverse (only licences that allow monetized use)
const API = "https://api.openverse.org/v1/audio/";
const OK_LICENCE = new Set(["cc0", "pdm", "by"]);
const OK_TYPE: Record<string, string> = { mp3: "audio/mpeg", ogg: "audio/ogg", oga: "audio/ogg", wav: "audio/wav", flac: "audio/flac", m4a: "audio/mp4" };
const MAX_BYTES = 12 * 1024 * 1024;

// what to look for: [search words, openverse category, our kind, our category]
const SEARCHES: [string, "sound_effect" | "music", Row["kind"], string][] = [
  ["whoosh", "sound_effect", "sfx", "Transitions"], ["swoosh", "sound_effect", "sfx", "Transitions"], ["riser", "sound_effect", "sfx", "Transitions"],
  ["laugh", "sound_effect", "sfx", "Comedy and reactions"], ["applause", "sound_effect", "sfx", "Crowd"], ["crowd cheering", "sound_effect", "sfx", "Crowd"], ["gasp", "sound_effect", "sfx", "Comedy and reactions"],
  ["cartoon", "sound_effect", "sfx", "Comedy and reactions"], ["boing", "sound_effect", "sfx", "Comedy and reactions"], ["pop", "sound_effect", "sfx", "UI and pops"], ["click", "sound_effect", "sfx", "UI and pops"],
  ["coin", "sound_effect", "sfx", "Game sounds"], ["power up", "sound_effect", "sfx", "Game sounds"], ["explosion", "sound_effect", "sfx", "Impacts and explosions"], ["punch", "sound_effect", "sfx", "Impacts and explosions"],
  ["thunder", "sound_effect", "sfx", "Weather"], ["footsteps", "sound_effect", "sfx", "Movement"], ["door", "sound_effect", "sfx", "Household"], ["phone ringing", "sound_effect", "sfx", "Household"],
  ["car horn", "sound_effect", "sfx", "Vehicles"], ["engine", "sound_effect", "sfx", "Vehicles"], ["magic", "sound_effect", "sfx", "Fantasy"], ["sword", "sound_effect", "sfx", "Fantasy"],
  ["rain", "sound_effect", "ambience", "Places and ambience"], ["city ambience", "sound_effect", "ambience", "Places and ambience"], ["forest birds", "sound_effect", "ambience", "Places and ambience"],
  ["ocean waves", "sound_effect", "ambience", "Places and ambience"], ["crowd murmur", "sound_effect", "ambience", "Places and ambience"],
  ["happy upbeat", "music", "music", "Happy"], ["funny", "music", "music", "Comedy"], ["party dance", "music", "music", "Party"], ["suspense", "music", "music", "Suspense"],
  ["dramatic cinematic", "music", "music", "Dramatic"], ["calm piano", "music", "music", "Calm"], ["energetic action", "music", "music", "Action"], ["lofi chill", "music", "music", "Calm"],
  ["chiptune 8-bit", "music", "music", "Game music"], ["ukulele", "music", "music", "Happy"],
];

type OvAudio = {
  id: string; title?: string; creator?: string; url?: string; foreign_landing_url?: string; license?: string; license_version?: string; license_url?: string;
  attribution?: string; duration?: number; filetype?: string; filesize?: number; tags?: { name?: string }[]; genres?: string[];
};

const LICENCE_NAME: Record<string, string> = { cc0: "CC0 1.0 (public domain dedication)", pdm: "Public Domain Mark 1.0", by: "CC BY" };
const LICENCE_URL: Record<string, string> = { cc0: "https://creativecommons.org/publicdomain/zero/1.0/", pdm: "https://creativecommons.org/publicdomain/mark/1.0/" };

async function fetchJson(url: string, ms = 25000): Promise<{ status: number; json?: { results?: OvAudio[] } }> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { "user-agent": "AutoTubeSoundLibrary/1.0 (+https://autotube-sigma.vercel.app)", accept: "application/json" } });
    if (!r.ok) return { status: r.status };
    return { status: r.status, json: (await r.json()) as { results?: OvAudio[] } };
  } finally {
    clearTimeout(t);
  }
}

async function download(url: string): Promise<Buffer | null> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 60000);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { "user-agent": "AutoTubeSoundLibrary/1.0" } });
    if (!r.ok || !r.body) return null;
    const declared = Number(r.headers.get("content-length") || 0);
    if (declared > MAX_BYTES) return null;
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const c of r.body as unknown as AsyncIterable<Uint8Array>) {
      size += c.length;
      if (size > MAX_BYTES) return null;
      chunks.push(Buffer.from(c));
    }
    return Buffer.concat(chunks);
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

const extOf = (a: OvAudio): string | null => {
  const t = (a.filetype || "").toLowerCase().replace(/^\./, "");
  if (OK_TYPE[t]) return t;
  const m = /\.([a-z0-9]{2,4})(?:\?|$)/i.exec(a.url || "");
  const e = m?.[1]?.toLowerCase();
  return e && OK_TYPE[e] ? e : null;
};

async function buildOpenverse(db: Db, deadline: number, perQuery: number): Promise<{ added: number; skipped: number; notes: string[] }> {
  const have = await existing(db, "openverse");
  const notes: string[] = [];
  let added = 0, skipped = 0;
  for (const [q, cat, kind, ourCat] of SEARCHES) {
    if (Date.now() > deadline) { notes.push("Stopped looking on Openverse because the time was up; the next build continues."); break; }
    const url = `${API}?q=${encodeURIComponent(q)}&category=${cat}&license=cc0,pdm,by&page_size=20&mature=false${kind === "music" ? "&duration=medium" : "&duration=shortest"}`;
    let res;
    try { res = await fetchJson(url); } catch (e) { notes.push(`Openverse "${q}": ${(e as Error).message}`); await sleep(4000); continue; }
    if (res.status === 429) { notes.push("Openverse says too many requests (anonymous limit). The rest will be added in the next build."); break; }
    if (!res.json) { notes.push(`Openverse "${q}": HTTP ${res.status}`); await sleep(3000); continue; }
    let took = 0;
    for (const a of res.json.results ?? []) {
      if (took >= perQuery || Date.now() > deadline) break;
      const lic = (a.license || "").toLowerCase();
      // the licence filter is applied twice: in the search above and here, so a wrong answer from the service can never slip through
      if (!OK_LICENCE.has(lic)) { skipped++; continue; }
      const ext = extOf(a);
      if (!a.url || !ext || !a.id) { skipped++; continue; }
      const id = String(a.id);
      if (have.has(id)) continue;
      if ((a.duration ?? 0) > 6 * 60 * 1000) { skipped++; continue; }
      if (a.filesize && a.filesize > MAX_BYTES) { skipped++; continue; }
      const body = await download(a.url);
      await sleep(600);
      if (!body || body.length < 2000) { skipped++; continue; }
      const title = (a.title || q).replace(/\s+/g, " ").trim().slice(0, 120);
      const version = a.license_version ? ` ${a.license_version}` : "";
      const licName = lic === "by" ? `CC BY${version}` : LICENCE_NAME[lic];
      const attribution =
        lic === "by"
          ? a.attribution || `"${title}" by ${a.creator || "unknown"} is licensed under CC BY${version}.${a.foreign_landing_url ? ` Source: ${a.foreign_landing_url}` : ""}`
          : a.attribution || null;
      const storage_path = `openverse/${id}.${ext}`;
      try {
        await upload(db, storage_path, body, OK_TYPE[ext]);
        await insert(db, {
          kind, title, category: ourCat, mood: kind === "music" ? ourCat.toLowerCase() : null,
          tags: [...new Set([q, ...(a.tags ?? []).map((t) => (t.name || "").toLowerCase()).filter(Boolean).slice(0, 6), ...(a.genres ?? []).slice(0, 2)])].slice(0, 10),
          duration_sec: a.duration ? Math.round(a.duration / 10) / 100 : null, format: ext, size_bytes: body.length,
          source: "openverse", source_id: id, source_url: a.foreign_landing_url ?? null, creator: a.creator ?? null,
          licence: licName, licence_code: lic as "cc0" | "pdm" | "by", licence_url: a.license_url || LICENCE_URL[lic] || (lic === "by" ? `https://creativecommons.org/licenses/by/${a.license_version || "4.0"}/` : null),
          attribution, monetizable: true, storage_path,
        });
        have.add(id);
        added++; took++;
      } catch (e) {
        notes.push((e as Error).message);
      }
    }
    await sleep(3500); // be gentle with the free service
  }
  return { added, skipped, notes: notes.slice(0, 8) };
}

// ------------------------------------------------------------------ entry point
export async function buildSoundLibrary(db: Db, opts: { minutes?: number } = {}): Promise<BuildStatus> {
  const startedAt = new Date().toISOString();
  const deadline = Date.now() + (opts.minutes ?? 25) * 60 * 1000;
  const status: BuildStatus = { state: "running", startedAt, notes: [] };
  const save = async () => { await db.from("site_settings").update({ sound_build_status: status }).eq("id", 1); };
  // the request is cleared first, so a new press while this build runs is not lost
  await db.from("site_settings").update({ sound_build_requested_at: null }).eq("id", 1);
  await save();
  const dir = await mkdtemp(join(tmpdir(), "soundlib-"));
  try {
    const g = await buildGenerated(db, dir, deadline);
    status.generated = g.added;
    status.notes.push(...g.notes);
    await save();
    const o = await buildOpenverse(db, deadline, 4);
    status.openverse = o.added;
    status.skipped = o.skipped;
    status.notes.push(...o.notes);
    status.state = "done";
  } catch (e) {
    status.state = "failed";
    status.notes.push((e as Error).message);
  } finally {
    status.finishedAt = new Date().toISOString();
    await save();
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
  return status;
}
