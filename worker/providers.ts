import { readFile } from "fs/promises";

// Thin wrappers around each provider's HTTP API. Keys are passed in per call, never stored here.

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class ProviderError extends Error {}

// When a free limit is hit, the provider says when it is over ("Please try again in 1h2m5s", a Retry-After header, "retryDelay": "37s").
// That is kept at the end of the message, because the body itself is cut to 200 characters and the time usually comes after that.
function retryHint(res: Response, full: string): string {
  let secs = Number(res.headers.get("retry-after"));
  if (!Number.isFinite(secs) || secs <= 0) {
    secs = 0;
    const m = /(?:try again|retry) in\s*(?:(\d+)h)?\s*(?:(\d+)m(?!s))?\s*(?:([\d.]+)s)?/i.exec(full);
    if (m) secs = Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
    const d = /"retryDelay"\s*:\s*"([\d.]+)s"/.exec(full);
    if (!secs && d) secs = Number(d[1]);
  }
  return `${secs > 0 ? ` [retry-after ${Math.ceil(secs)}s]` : ""}${/PerDay/.test(full) ? " [daily-quota]" : ""}`;
}

async function ok(res: Response, who: string): Promise<Response> {
  if (res.ok) return res;
  const full = await res.text().catch(() => "");
  const body = full.slice(0, 200).replace(/\s+/g, " ");
  const hint = res.status === 429 || res.status === 503 ? retryHint(res, full) : "";
  throw new ProviderError(`${who} returned ${res.status}${body ? `: ${body}` : ""}${hint}`);
}

// ---------------------------------------------------------------- Any OpenAI-style chat provider
export type LlmCfg = { baseUrl: string; model: string; key: string; backup?: LlmCfg };

function extractJson<T>(raw: string): T {
  // Some models add thinking blocks, code fences or trailing commas around the JSON.
  const text = raw.replace(/<think>[\s\S]*?<\/think>/g, "").replace(/```(?:json)?/gi, "");
  const a = text.indexOf("{");
  const b = text.lastIndexOf("}");
  if (a < 0 || b <= a) throw new ProviderError("The script writer returned an answer that could not be read.");
  const body = text.slice(a, b + 1);
  try {
    return JSON.parse(body) as T;
  } catch {
    try {
      return JSON.parse(body.replace(/,\s*([}\]])/g, "$1")) as T;
    } catch {
      throw new ProviderError("The script writer returned an answer that could not be read.");
    }
  }
}

// Model names that a provider has retired are replaced by one from its live model list.
const resolvedModel = new Map<string, string>();
// Models whose free DAILY allowance is used up (Groq: "tokens per day"): skipped for the rest of this run.
const spentToday = new Set<string>();
const isDaily = (t: string) => /per day|\bTPD\b|\bRPD\b|requests per day|tokens per day/i.test(t);

async function pickModel(cfg: LlmCfg, bad: string): Promise<string | null> {
  try {
    const res = await fetch(`${cfg.baseUrl}/models`, { headers: { Authorization: `Bearer ${cfg.key}` }, signal: AbortSignal.timeout(30000) });
    if (!res.ok) return null;
    const data = (await res.json()) as { data?: { id?: string }[] };
    const ids = (data.data ?? [])
      .map((m) => String(m.id ?? "").replace(/^models\//, ""))
      .filter((id) => id && id !== bad)
      .filter((id) => !/whisper|tts|guard|embed|moderation|image|vision|audio|live|speech|transcribe|rerank|dall|orpheus|safeguard|robotics|aqa|imagen|veo|lyria|compound|preview|thinking|-it$|lite/i.test(id));
    const prefer = [/llama-?3\.3-70b/i, /llama-?4/i, /gpt-oss-120b/i, /gpt-oss-20b/i, /qwen/i, /gemini.*flash/i, /llama.*70b/i, /llama/i, /flash/i, /gpt|mistral|deepseek/i];
    for (const re of prefer) {
      const hit = ids.find((id) => re.test(id));
      if (hit) return hit;
    }
    return ids[0] ?? null;
  } catch {
    return null;
  }
}

export async function chatJson<T>(cfg: LlmCfg, system: string, user: string, temperature = 0.9): Promise<T> {
  // With a backup writer the main one gets only a short chance, then the backup takes over.
  if (cfg.backup) {
    try {
      return await chatOnce<T>({ ...cfg, backup: undefined }, system, user, temperature, [4, 10]);
    } catch (e) {
      console.log(`The main script writer failed (${e instanceof Error ? e.message.slice(0, 120) : "error"}). Using the backup writer.`);
      return chatOnce<T>(cfg.backup, system, user, temperature, [5, 15, 30, 60]);
    }
  }
  return chatOnce<T>(cfg, system, user, temperature, [5, 15, 30, 60, 90]);
}

async function chatOnce<T>(cfg: LlmCfg, system: string, user: string, temperature: number, waits: number[]): Promise<T> {
  // "safeguard"/"guard" models only check content for safety and have tiny limits (2000 tokens a minute): never write scripts with them
  if (/safeguard|guard/i.test(cfg.model) && /groq\.com/.test(cfg.baseUrl)) cfg = { ...cfg, model: "llama-3.3-70b-versatile" };
  const cacheKey = `${cfg.baseUrl}|${cfg.model}`;
  const isGroq = /groq\.com/.test(cfg.baseUrl);
  let cap = 8000;

  // Free providers are often busy for a minute or two, so busy answers are retried before giving up.
  async function send(model: string): Promise<Response | null> {
    const body = JSON.stringify({
      model,
      temperature,
      max_tokens: cap,
      messages: [
        { role: "system", content: `${system}\nReply with one JSON object and nothing else. Do not use markdown.` },
        { role: "user", content: user },
      ],
    });
    let res: Response | null = null;
    for (let attempt = 0; attempt <= waits.length; attempt++) {
      try {
        res = await fetch(`${cfg.baseUrl}/chat/completions`, {
          method: "POST",
          headers: { Authorization: `Bearer ${cfg.key}`, "Content-Type": "application/json" },
          body,
          signal: AbortSignal.timeout(120000),
        });
      } catch {
        res = null;
      }
      const busy = !res || [429, 500, 502, 503, 504].includes(res.status);
      if (res && res.status === 429 && isDaily(await res.clone().text().catch(() => ""))) break; // waiting will not help: it is the daily limit
      if (!busy || attempt === waits.length) break;
      console.log(`The script writer is busy, trying again in ${waits[attempt]}s...`);
      await sleep(waits[attempt] * 1000);
    }
    return res;
  }

  // Free Groq accounts allow only a few thousand tokens a minute per model. The models below have the biggest limits;
  // the small ones (gpt-oss, 8b, ...) can never fit a whole script, so they go last.
  const small = /gpt-oss|safeguard|guard|-8b|qwen3-32b|compound/i;
  function candidates(): string[] {
    const first = resolvedModel.get(cacheKey) ?? cfg.model;
    if (!isGroq) return [first];
    const big = ["meta-llama/llama-4-scout-17b-16e-instruct", "llama-3.3-70b-versatile"];
    const more = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3-32b", "llama-3.1-8b-instant"];
    const all = [...new Set(small.test(first) ? [...big, first, ...more] : [first, ...big, ...more])];
    const live = all.filter((m) => !spentToday.has(`${cfg.baseUrl}|${m}`));
    return live.length ? live : all;
  }

  // Sends the request; when a model refuses it (too large for the plan, not available), the next model is tried.
  async function attempt(): Promise<Response | null> {
    let firstFail: Response | null = null;
    for (const model of candidates()) {
      cap = 8000;
      let res = await send(model);
      if (res && res.status === 413) {
        // Groq: "Request too large ... Limit 12000, Requested 13076": ask for a shorter answer if it still leaves room for a script
        const msg = await res.clone().text().catch(() => "");
        const m = /Limit (\d+), Requested (\d+)/.exec(msg);
        const smaller = m ? cap - (Number(m[2]) - Number(m[1])) - 300 : 0;
        if (smaller >= 5000) {
          cap = smaller;
          console.log(`The request is too large for "${model}" on this plan, asking for a shorter answer (${cap} tokens).`);
          res = await send(model);
        }
      }
      if (!res) continue;
      if (res.status === 429) {
        const msg = await res.clone().text().catch(() => "");
        if (isDaily(msg)) {
          spentToday.add(`${cfg.baseUrl}|${model}`);
          console.log(`"${model}" has used its free daily allowance, trying the next model.`);
          firstFail = firstFail ?? res;
          continue;
        }
      }
      if (res.ok) {
        if (isGroq) resolvedModel.set(cacheKey, model);
        return res;
      }
      if ([413, 404, 400, 403].includes(res.status) && candidates().length > 1) {
        console.log(`"${model}" cannot be used here (${res.status}), trying the next model.`);
        firstFail = firstFail ?? res;
        continue;
      }
      return res;
    }
    return firstFail;
  }

  let res = await attempt();
  if (res && !res.ok && [404, 400].includes(res.status)) {
    const bad = resolvedModel.get(cacheKey) ?? cfg.model;
    const alt = await pickModel(cfg, bad);
    if (alt) {
      console.log(`Model "${bad}" is not available, using "${alt}" instead.`);
      resolvedModel.set(cacheKey, alt);
      res = await send(alt);
    }
  }
  if (!res) throw new ProviderError("The script writer could not be reached. Try again later.");

  // An answer that cannot be read (cut off, or wrapped in extra text) is asked for again a couple of times.
  for (let attempt2 = 0; ; attempt2++) {
    await ok(res!, "The script writer");
    const data = (await res!.json()) as { choices?: { message?: { content?: string }; finish_reason?: string }[] };
    const text = data.choices?.[0]?.message?.content ?? "";
    try {
      return extractJson<T>(text);
    } catch (e) {
      console.log(`Unreadable answer from the script writer (${data.choices?.[0]?.finish_reason ?? "?"}): ${text.slice(0, 200).replace(/\s+/g, " ")}`);
      if (attempt2 >= 2) throw e;
      res = await attempt();
      if (!res) throw new ProviderError("The script writer could not be reached. Try again later.");
    }
  }
}

// OpenAI has a dedicated safety endpoint. Any other provider is asked to review the text instead.
export async function safetyCheck(cfg: LlmCfg, text: string): Promise<{ flagged: boolean; categories: string[] }> {
  if (new URL(cfg.baseUrl).hostname === "api.openai.com") return moderate(cfg.key, text);
  const r = await chatJson<{ flagged?: boolean; categories?: unknown }>(
    cfg,
    "You are a content safety reviewer for a family-friendly YouTube channel. Flag text only if it clearly contains hate, harassment, " +
      "sexual content, graphic violence, self-harm, or instructions that could cause real harm. Do NOT flag factual explainers, science, gaming, history, myth-busting or " +
      'surprising facts, and do not judge whether facts are accurate. Format: {"flagged": boolean, "categories": string[]}.',
    text.slice(0, 8000),
    0
  );
  const cats = Array.isArray(r.categories) ? r.categories.map(String) : [];
  // "misleading / misinformation" is not a safety problem: it used to stop harmless explainers
  const real = cats.filter((c) => !/mislead|misinfo|false|inaccura|accura/i.test(c));
  return { flagged: r.flagged === true && (cats.length === 0 || real.length > 0), categories: real };
}

// ---------------------------------------------------------------- Voices
async function edgeOnce(text: string, voice: string): Promise<Buffer> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mod: any = await import("msedge-tts");
  const tts = new mod.MsEdgeTTS();
  await tts.setMetadata(voice, mod.OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
  const out = tts.toStream(text);
  const stream = out.audioStream ?? out;
  const chunks: Buffer[] = [];
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), 120000);
    stream.on("data", (c: Buffer) => chunks.push(Buffer.from(c)));
    stream.on("end", () => {
      clearTimeout(t);
      resolve();
    });
    stream.on("error", (e: Error) => {
      clearTimeout(t);
      reject(e);
    });
  });
  const buf = Buffer.concat(chunks);
  if (buf.length < 1000) throw new Error("empty audio");
  return buf;
}

// Backup voice when Microsoft's free voice does not answer (it sometimes refuses GitHub's computers): Google's free text-to-speech,
// asked for one short piece at a time. No key needed. It has one voice per language.
async function backupVoice(text: string, voice: string): Promise<Buffer> {
  const lang = (voice.split("-")[0] || "en").toLowerCase();
  const pieces: string[] = [];
  for (const sentence of text.replace(/\s+/g, " ").trim().split(/(?<=[.!?\u061F\u3002])\s+/)) {
    let cur = sentence;
    while (cur.length > 170) {
      const cut = Math.max(cur.lastIndexOf(",", 170), cur.lastIndexOf(" ", 170), 100);
      pieces.push(cur.slice(0, cut).trim());
      cur = cur.slice(cut).trim();
    }
    if (cur) pieces.push(cur);
  }
  const parts: Buffer[] = [];
  for (const [i, q] of pieces.entries()) {
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&total=${pieces.length}&idx=${i}&textlen=${q.length}&tl=${encodeURIComponent(lang)}&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36" }, signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`backup voice answered ${res.status}`);
    parts.push(Buffer.from(await res.arrayBuffer()));
  }
  const buf = Buffer.concat(parts);
  if (buf.length < 1000) throw new Error("empty audio");
  return buf;
}

export async function edgeVoice(text: string, voice: string): Promise<Buffer> {
  let last = "";
  for (let n = 0; n < 3; n++) {
    try {
      return await edgeOnce(text, voice);
    } catch (e) {
      last = e instanceof Error ? e.message : String(e);
      console.log(`Edge voice try ${n + 1} failed: ${last.slice(0, 200)}`);
      if (n < 2) await new Promise((r) => setTimeout(r, 2000 * (n + 1)));
    }
  }
  try {
    console.log("The free Edge voice is not answering, using the backup free voice.");
    return await backupVoice(text, voice);
  } catch (e) {
    console.log(`Backup voice failed: ${e instanceof Error ? e.message : e}`);
    throw new ProviderError("The free voices did not respond. Try again in a few minutes, or choose another voice on the API keys tab.");
  }
}

export async function speechVoice(cfg: { baseUrl: string; model: string; voice: string; key: string }, text: string): Promise<Buffer> {
  const res = await ok(
    await fetch(`${cfg.baseUrl}/audio/speech`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: cfg.model, voice: cfg.voice, input: text, response_format: "mp3" }),
    }),
    "The voice provider"
  );
  return Buffer.from(await res.arrayBuffer());
}

// ---------------------------------------------------------------- Free visuals
export async function freeImage(prompt: string, wide = false): Promise<Buffer> {
  const q = encodeURIComponent(`${prompt}, cinematic, ${wide ? "wide" : "vertical"}, highly detailed, no text`.slice(0, 600));
  let last = "";
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(
        `https://image.pollinations.ai/prompt/${q}?width=${wide ? 1280 : 1080}&height=${wide ? 720 : 1920}&nologo=true&seed=${Math.floor(Math.random() * 1e6)}`,
        { signal: AbortSignal.timeout(90000) }
      );
      if (res.ok && (res.headers.get("content-type") ?? "").startsWith("image/")) return Buffer.from(await res.arrayBuffer());
      last = String(res.status);
    } catch (e) {
      last = e instanceof Error ? e.message : "error";
    }
    await sleep(4000 * (attempt + 1));
  }
  throw new ProviderError(
    `The free picture service did not respond (${last}${last === "402" ? ", it now asks for payment" : ""}). Choose Pexels stock clips for free on the API keys tab.`
  );
}

// Free AI pictures from the community-run Stable Horde. Slow, so every wait is bounded.
export async function hordeImage(prompt: string, wide = false): Promise<Buffer> {
  const base = "https://aihorde.net/api/v2";
  const headers = { apikey: "0000000000", "Content-Type": "application/json", "Client-Agent": "autotube:1.0:site" };
  const submit = await ok(
    await fetch(`${base}/generate/async`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        prompt: `${prompt.slice(0, 700)}, ${wide ? "wide" : "vertical"}, cinematic ### text, watermark, blurry, deformed`,
        params: { width: wide ? 1024 : 576, height: wide ? 576 : 1024, steps: 20, n: 1, sampler_name: "k_euler", cfg_scale: 7 },
        nsfw: false,
        censor_nsfw: true,
        r2: true,
      }),
    }),
    "Stable Horde"
  );
  const { id } = (await submit.json()) as { id: string };

  for (let i = 0; i < 45; i++) {
    await sleep(8000);
    const st = (await (await ok(await fetch(`${base}/generate/check/${id}`, { headers }), "Stable Horde")).json()) as {
      done?: boolean;
      faulted?: boolean;
    };
    if (st.faulted) throw new ProviderError("Stable Horde could not make a picture.");
    if (st.done) {
      const out = (await (await ok(await fetch(`${base}/generate/status/${id}`, { headers }), "Stable Horde")).json()) as {
        generations?: { img?: string }[];
      };
      const img = out.generations?.[0]?.img;
      if (!img) throw new ProviderError("Stable Horde returned no picture.");
      if (img.startsWith("http")) return Buffer.from(await (await ok(await fetch(img), "Stable Horde")).arrayBuffer());
      return Buffer.from(img, "base64");
    }
  }
  // Give up on the queue so it does not keep working for nobody.
  await fetch(`${base}/generate/status/${id}`, { method: "DELETE", headers }).catch(() => undefined);
  throw new ProviderError("Stable Horde was too busy.");
}

// Any provider with an OpenAI-style /images/generations endpoint.
export async function apiImage(cfg: { baseUrl: string; model: string; key: string }, prompt: string): Promise<Buffer> {
  const res = await ok(
    await fetch(`${cfg.baseUrl}/images/generations`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: cfg.model, prompt: `${prompt.slice(0, 900)}, vertical, no text`, n: 1 }),
      signal: AbortSignal.timeout(120000),
    }),
    "The image provider"
  );
  const data = (await res.json()) as { data?: { b64_json?: string; url?: string }[] };
  const item = data.data?.[0];
  if (item?.b64_json) return Buffer.from(item.b64_json, "base64");
  if (item?.url) return Buffer.from(await (await ok(await fetch(item.url), "The image provider")).arrayBuffer());
  throw new ProviderError("The image provider returned no picture.");
}

export async function pixabayClipUrl(key: string, shot: string): Promise<string> {
  const words = shot.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w.length > 2);
  for (const query of [words.slice(0, 4).join(" "), words.slice(0, 2).join(" "), "nature"].filter(Boolean)) {
    const res = await ok(
      await fetch(`https://pixabay.com/api/videos/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(query)}&per_page=20&safesearch=true`),
      "Pixabay"
    );
    const data = (await res.json()) as { hits?: { videos: Record<string, { url: string }> }[] };
    const hits = data.hits ?? [];
    if (!hits.length) continue;
    const v = hits[Math.floor(Math.random() * hits.length)].videos;
    const pick = v.medium?.url || v.large?.url || v.small?.url;
    if (pick) return pick;
  }
  throw new ProviderError("Pixabay had no clip for one of the scenes.");
}

export async function pexelsClipUrl(key: string, shot: string): Promise<string> {
  const words = shot.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w.length > 2);
  const queries = [words.slice(0, 5).join(" "), words.slice(0, 2).join(" "), "nature"].filter(Boolean);
  for (const query of queries) {
    const res = await ok(
      await fetch(`https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&orientation=portrait&per_page=10`, {
        headers: { Authorization: key },
      }),
      "Pexels"
    );
    const data = (await res.json()) as { videos?: { video_files: { link: string; file_type: string; height: number }[] }[] };
    const vids = data.videos ?? [];
    if (!vids.length) continue;
    const v = vids[Math.floor(Math.random() * vids.length)];
    const files = v.video_files.filter((f) => f.file_type === "video/mp4").sort((a, b) => a.height - b.height);
    const pick = files.find((f) => f.height >= 1280) ?? files[files.length - 1];
    if (pick) return pick.link;
  }
  throw new ProviderError("Pexels had no clip for one of the scenes.");
}

// ---------------------------------------------------------------- OpenAI
export async function openaiJson<T>(key: string, system: string, user: string): Promise<T> {
  const res = await ok(
    await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        response_format: { type: "json_object" },
        temperature: 0.9,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    }),
    "OpenAI"
  );
  const data = (await res.json()) as { choices: { message: { content: string } }[] };
  try {
    return JSON.parse(data.choices[0].message.content) as T;
  } catch {
    throw new ProviderError("OpenAI returned an answer that could not be read.");
  }
}

export async function moderate(key: string, text: string): Promise<{ flagged: boolean; categories: string[] }> {
  const res = await ok(
    await fetch("https://api.openai.com/v1/moderations", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "omni-moderation-latest", input: text }),
    }),
    "OpenAI moderation"
  );
  const data = (await res.json()) as {
    results: { flagged: boolean; categories: Record<string, boolean> }[];
  };
  const r = data.results[0];
  return { flagged: r.flagged, categories: Object.keys(r.categories).filter((c) => r.categories[c]) };
}

// ---------------------------------------------------------------- fal.ai
export async function falVideo(key: string, prompt: string): Promise<string> {
  const model = process.env.FAL_VIDEO_MODEL || "fal-ai/minimax/video-01";
  const headers = { Authorization: `Key ${key}`, "Content-Type": "application/json" };

  const submit = await ok(
    await fetch(`https://queue.fal.run/${model}`, { method: "POST", headers, body: JSON.stringify({ prompt }) }),
    "fal.ai"
  );
  const job = (await submit.json()) as { status_url: string; response_url: string };

  for (let i = 0; i < 150; i++) {
    await sleep(4000);
    const st = (await (await ok(await fetch(job.status_url, { headers }), "fal.ai")).json()) as { status: string };
    if (st.status === "COMPLETED") break;
    if (i === 149) throw new ProviderError("fal.ai took too long to render a clip.");
  }

  const out = (await (await ok(await fetch(job.response_url, { headers }), "fal.ai")).json()) as {
    video?: { url: string };
  };
  if (!out.video?.url) throw new ProviderError("fal.ai finished but returned no video.");
  return out.video.url;
}

// ---------------------------------------------------------------- Replicate
export async function replicateVideo(key: string, prompt: string): Promise<string> {
  const model = process.env.REPLICATE_VIDEO_MODEL || "minimax/video-01";
  const headers = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

  const start = await ok(
    await fetch(`https://api.replicate.com/v1/models/${model}/predictions`, {
      method: "POST",
      headers,
      body: JSON.stringify({ input: { prompt } }),
    }),
    "Replicate"
  );
  let pred = (await start.json()) as { status: string; output?: string | string[]; error?: string; urls: { get: string } };

  for (let i = 0; i < 150 && !["succeeded", "failed", "canceled"].includes(pred.status); i++) {
    await sleep(4000);
    pred = (await (await ok(await fetch(pred.urls.get, { headers }), "Replicate")).json()) as typeof pred;
  }
  if (pred.status !== "succeeded") throw new ProviderError(`Replicate could not render a clip (${pred.error ?? pred.status}).`);

  const url = Array.isArray(pred.output) ? pred.output[0] : pred.output;
  if (!url) throw new ProviderError("Replicate finished but returned no video.");
  return url;
}

// ---------------------------------------------------------------- ElevenLabs
export async function elevenVoice(key: string, text: string): Promise<Buffer> {
  const voice = process.env.ELEVENLABS_VOICE_ID || "JBFqnCBsd6RMkjVDRZzb";
  const res = await ok(
    await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({ text, model_id: "eleven_multilingual_v2" }),
    }),
    "ElevenLabs"
  );
  return Buffer.from(await res.arrayBuffer());
}

// ---------------------------------------------------------------- YouTube
export async function youtubeAccessToken(refreshToken: string, app: { clientId: string; clientSecret: string }): Promise<string> {
  const res = await ok(
    await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: app.clientId,
        client_secret: app.clientSecret,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
    }),
    "Google sign-in"
  ).catch(() => {
    throw new ProviderError("YouTube access expired. Reconnect your channel on the API keys tab.");
  });
  return ((await res.json()) as { access_token: string }).access_token;
}

const YT_CATEGORY: Record<string, string> = {
  Gaming: "20",
  "Facts & trivia": "27",
  Facts: "27",
  "Slime ASMR": "24",
  "Eating ASMR": "24",
  Stories: "22",
  "News & trends": "25",
  Education: "27",
  Entertainment: "24",
  "In this town": "24",
  Other: "24",
};

export async function youtubeUpload(
  token: string,
  filePath: string,
  meta: { title: string; description: string; tags: string[]; category: string | null; privacy: string }
): Promise<string> {
  const file = await readFile(filePath);

  const init = await ok(
    await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": "video/mp4",
        "X-Upload-Content-Length": String(file.length),
      },
      body: JSON.stringify({
        snippet: {
          title: meta.title,
          description: meta.description,
          tags: meta.tags,
          categoryId: /^\d+$/.test(meta.category ?? "") ? (meta.category as string) : YT_CATEGORY[meta.category ?? ""] ?? "24",
        },
        status: {
          privacyStatus: meta.privacy,
          selfDeclaredMadeForKids: false,
          // Tells YouTube (and viewers) that the video contains AI-generated content.
          containsSyntheticMedia: true,
        },
      }),
    }),
    "YouTube"
  );

  const location = init.headers.get("location");
  if (!location) throw new ProviderError("YouTube did not return an upload address.");

  const up = await ok(
    await fetch(location, { method: "PUT", headers: { "Content-Type": "video/mp4" }, body: file }),
    "YouTube upload"
  );
  return ((await up.json()) as { id: string }).id;
}

export async function youtubeThumbnail(token: string, videoId: string, imageUrl: string): Promise<void> {
  const img = await fetch(imageUrl);
  if (!img.ok) return;
  const type = img.headers.get("content-type") ?? "image/jpeg";
  await fetch(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${videoId}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": type },
    body: Buffer.from(await img.arrayBuffer()),
  });
  // A failed thumbnail (for example on a channel that is not verified yet) never fails the video.
}

export async function youtubeThumbnailFile(token: string, videoId: string, filePath: string): Promise<void> {
  const body = await readFile(filePath);
  if (body.length > 2 * 1024 * 1024) return; // YouTube's limit for thumbnails
  await fetch(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${videoId}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "image/jpeg" },
    body,
  });
  // Custom thumbnails need a verified channel. A refusal never fails the video.
}

// ---------------------------------------------------------------- Stock photos (for Character Story)
const queryWords = (q: string) => q.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w.length > 2);

export async function pexelsPhotoUrl(key: string, query: string, wide: boolean): Promise<string> {
  const w = queryWords(query);
  for (const q of [w.slice(0, 4).join(" "), w.slice(0, 2).join(" ")].filter(Boolean)) {
    const res = await ok(
      await fetch(`https://api.pexels.com/v1/search?query=${encodeURIComponent(q)}&orientation=${wide ? "landscape" : "portrait"}&per_page=15`, { headers: { Authorization: key } }),
      "Pexels"
    );
    const data = (await res.json()) as { photos?: { src: { large2x?: string; large?: string } }[] };
    const hits = data.photos ?? [];
    if (!hits.length) continue;
    const pick = hits[Math.floor(Math.random() * Math.min(hits.length, 8))].src;
    if (pick.large || pick.large2x) return (pick.large || pick.large2x)!;
  }
  throw new ProviderError("Pexels had no photo for a scene.");
}

export async function pixabayPhotoUrl(key: string, query: string, wide: boolean): Promise<string> {
  const w = queryWords(query);
  for (const q of [w.slice(0, 4).join(" "), w.slice(0, 2).join(" ")].filter(Boolean)) {
    const res = await ok(
      await fetch(`https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&image_type=photo&orientation=${wide ? "horizontal" : "vertical"}&per_page=20&safesearch=true`),
      "Pixabay"
    );
    const data = (await res.json()) as { hits?: { largeImageURL?: string; webformatURL?: string }[] };
    const hits = data.hits ?? [];
    if (!hits.length) continue;
    const pick = hits[Math.floor(Math.random() * Math.min(hits.length, 8))];
    const u = pick.largeImageURL || pick.webformatURL;
    if (u) return u;
  }
  throw new ProviderError("Pixabay had no photo for a scene.");
}

// ---------------------------------------------------------------- Better real photos
// Unsplash: very high quality photographs. Needs a free key.
export async function unsplashPhotoUrl(key: string, query: string, wide: boolean): Promise<string> {
  const w = queryWords(query);
  for (const q of [w.slice(0, 4).join(" "), w.slice(0, 2).join(" ")].filter(Boolean)) {
    const res = await ok(
      await fetch(`https://api.unsplash.com/search/photos?query=${encodeURIComponent(q)}&orientation=${wide ? "landscape" : "portrait"}&per_page=12&content_filter=high`, {
        headers: { Authorization: `Client-ID ${key}`, "Accept-Version": "v1" },
      }),
      "Unsplash"
    );
    const data = (await res.json()) as { results?: { urls?: { regular?: string; full?: string } }[] };
    const hits = (data.results ?? []).filter((r) => r.urls?.regular);
    if (!hits.length) continue;
    return hits[Math.floor(Math.random() * Math.min(hits.length, 4))].urls!.regular!;
  }
  throw new ProviderError("Unsplash had no photo for a scene.");
}

const UA = { "User-Agent": "AutoTube/1.0 (https://autotube-sigma.vercel.app; video maker)" };
// Never use a picture whose title or tags point to adult or disturbing content (nudity, sexual, gore, violence), whatever the search was.
const ADULT = /(nude|naked|nudity|topless|nsfw|erotic|porn|sexual|sexy|\bsex\b|lingerie|underwear|bikini|swimsuit|brassiere|\bbra\b|breast|nipple|genital|penis|vagina|vulva|buttock|\bass\b|fetish|bdsm|stripper|striptease|prostitut|brothel|orgasm|masturbat|sperm|cleavage|boudoir|pin-?up|lap dance|gore|corpse|cadaver|dead body|autopsy|mutilat|beheading|execution|lynching|massacre|murder victim|suicide|self-harm|abortion|bloody|wound|injur|\bgun\b|shooting victim|terror|swastika|nazi)/i;
const BAD_TITLE = /\b(logo|icon|flag|map|diagram|coat of arms|stamp|signature|chart|svg|seal|emblem|banner|poster|cover)\b/i;

// Wikimedia Commons: millions of real photographs of specific places, people, objects, games and events. No key needed.
export type PhotoOpts = { credits?: string[]; used?: Set<string> };
// Stock sites that put their name across the picture: never used.
const WATERMARKED = /(shutterstock|gettyimages|alamy|istockphoto|depositphotos|dreamstime|123rf|adobestock|stock\.adobe|bigstockphoto|canstockphoto|pond5|agefotostock)/i;
const strip = (t: string) => t.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, 80);

async function commonsPhotoUrl(query: string, wide: boolean, opts: PhotoOpts = {}): Promise<string | null> {
  const words = queryWords(query);
  for (const q of [words.slice(0, 4).join(" "), words.slice(0, 2).join(" ")].filter(Boolean)) {
    const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q + " filetype:bitmap")}&gsrnamespace=6&gsrlimit=20&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiextmetadatafilter=LicenseShortName|Artist|Restrictions|NonFree&iiurlwidth=1600&format=json&origin=*`;
    const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) });
    if (!res.ok) continue;
    const data = (await res.json()) as { query?: { pages?: Record<string, { title?: string; imageinfo?: { thumburl?: string; url?: string; width?: number; height?: number; mime?: string; extmetadata?: Record<string, { value?: string }> }[] }> } };
    const pages = Object.values(data.query?.pages ?? {});
    const lower = q.toLowerCase();
    const scored = pages
      .map((p) => ({ p, i: p.imageinfo?.[0], t: (p.title ?? "").toLowerCase() }))
      .filter((x) => {
        // only free licences: public domain, CC0 or Creative Commons attribution (credited in the description); nothing restricted
        const m = x.i?.extmetadata ?? {};
        const lic = m.LicenseShortName?.value ?? "";
        return /^(public domain|pd|cc0|cc[- ]by(?![- ]nc|[- ]nd))/i.test(lic) && !m.Restrictions?.value && !m.NonFree?.value;
      })
      .filter((x) => !ADULT.test(x.t) && !ADULT.test(x.i?.extmetadata?.Artist?.value ?? "")).filter((x) => x.i && /image\/(jpeg|png)/.test(x.i.mime ?? "") && (x.i.width ?? 0) >= 900 && (x.i.height ?? 0) >= 600 && !(BAD_TITLE.test(x.t) && !BAD_TITLE.test(lower)))
      .map((x) => {
        const aspect = (x.i!.width ?? 1) / (x.i!.height ?? 1);
        const fit = wide ? (aspect >= 1.2 ? 1 : 0) : aspect <= 1.1 ? 1 : 0.4;
        const hits = words.filter((w) => x.t.includes(w.toLowerCase())).length;
        return { u: x.i!.thumburl || x.i!.url, s: hits * 2 + fit, i: x.i!, title: x.p.title ?? "" };
      })
      .filter((x) => x.u && !opts.used?.has(x.u))
      .sort((a, b) => b.s - a.s);
    if (scored.length) {
      const pick = scored[Math.floor(Math.random() * Math.min(scored.length, 3))];
      const lic = pick.i.extmetadata?.LicenseShortName?.value ?? "";
      if (!/^(public domain|pd|cc0)/i.test(lic)) opts.credits?.push(`"${pick.title.replace(/^File:/, "").replace(/\.\w+$/, "")}" by ${strip(pick.i.extmetadata?.Artist?.value ?? "unknown")} (${lic}), Wikimedia Commons`);
      opts.used?.add(pick.u!);
      return pick.u!;
    }
  }
  return null;
}

// Openverse: real photos from Flickr, Wikimedia and others that may be reused. No key needed.
async function openversePhotoUrl(query: string, wide: boolean, opts: PhotoOpts = {}): Promise<string | null> {
  const words = queryWords(query);
  for (const q of [words.slice(0, 4).join(" "), words.slice(0, 2).join(" ")].filter(Boolean)) {
    const res = await fetch(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=20&category=photograph&aspect_ratio=${wide ? "wide" : "tall"}&size=large&mature=false&license=cc0,pdm,by`, { headers: UA, signal: AbortSignal.timeout(20000) });
    if (!res.ok) continue;
    const data = (await res.json()) as { results?: { url?: string; thumbnail?: string; width?: number; height?: number; title?: string; license?: string; license_version?: string; creator?: string; foreign_landing_url?: string }[] };
    const hits = (data.results ?? []).filter((r) => r.url && (r.width ?? 0) >= 900 && !WATERMARKED.test(`${r.url} ${r.foreign_landing_url ?? ""} ${r.title ?? ""}`) && !ADULT.test(`${r.title ?? ""} ${r.url} ${((r as { tags?: { name?: string }[] }).tags ?? []).map((t) => t.name).join(" ")}`) && !opts.used?.has(r.url));
    if (hits.length) {
      const pick = hits[Math.floor(Math.random() * Math.min(hits.length, 4))];
      if (pick.license === "by") opts.credits?.push(`"${(pick.title ?? "Photo").slice(0, 60)}" by ${(pick.creator ?? "unknown").slice(0, 50)} (CC BY ${pick.license_version ?? ""}), ${pick.foreign_landing_url ?? "Openverse"}`);
      opts.used?.add(pick.url!);
      return pick.url!;
    }
  }
  return null;
}

// Free, no key: tries real photographs of the exact subject from Wikimedia Commons, then Openverse.
export async function webPhotoUrl(query: string, wide: boolean, opts: PhotoOpts = {}): Promise<string> {
  for (const f of [commonsPhotoUrl, openversePhotoUrl]) {
    try {
      const u = await f(query, wide, opts);
      if (u) return u;
    } catch {
      /* try the next source */
    }
  }
  throw new ProviderError("No real photo was found for a scene.");
}
