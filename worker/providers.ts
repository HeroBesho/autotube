import { readFile } from "fs/promises";

// Thin wrappers around each provider's HTTP API. Keys are passed in per call, never stored here.

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class ProviderError extends Error {}

async function ok(res: Response, who: string): Promise<Response> {
  if (res.ok) return res;
  const body = (await res.text().catch(() => "")).slice(0, 200).replace(/\s+/g, " ");
  throw new ProviderError(`${who} returned ${res.status}${body ? `: ${body}` : ""}`);
}

// ---------------------------------------------------------------- Any OpenAI-style chat provider
export type LlmCfg = { baseUrl: string; model: string; key: string };

function extractJson<T>(text: string): T {
  const a = text.indexOf("{");
  const b = text.lastIndexOf("}");
  if (a < 0 || b <= a) throw new ProviderError("The script writer returned an answer that could not be read.");
  try {
    return JSON.parse(text.slice(a, b + 1)) as T;
  } catch {
    throw new ProviderError("The script writer returned an answer that could not be read.");
  }
}

export async function chatJson<T>(cfg: LlmCfg, system: string, user: string, temperature = 0.9): Promise<T> {
  const body = JSON.stringify({
    model: cfg.model,
    temperature,
    messages: [
      { role: "system", content: `${system}\nReply with one JSON object and nothing else.` },
      { role: "user", content: user },
    ],
  });

  // Free providers are often busy for a minute or two, so busy answers are retried before giving up.
  const waits = [5, 15, 30, 60, 90];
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
    if (!busy || attempt === waits.length) break;
    console.log(`The script writer is busy, trying again in ${waits[attempt]}s...`);
    await sleep(waits[attempt] * 1000);
  }
  if (!res) throw new ProviderError("The script writer could not be reached. Try again later.");
  await ok(res, "The script writer");

  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return extractJson<T>(data.choices?.[0]?.message?.content ?? "");
}

// OpenAI has a dedicated safety endpoint. Any other provider is asked to review the text instead.
export async function safetyCheck(cfg: LlmCfg, text: string): Promise<{ flagged: boolean; categories: string[] }> {
  if (new URL(cfg.baseUrl).hostname === "api.openai.com") return moderate(cfg.key, text);
  const r = await chatJson<{ flagged?: boolean; categories?: unknown }>(
    cfg,
    "You are a strict content safety reviewer for a family-friendly YouTube channel. Flag text containing hate, harassment, " +
      'sexual content, graphic violence, self-harm, dangerous instructions or misleading claims. Format: {"flagged": boolean, "categories": string[]}.',
    text.slice(0, 8000),
    0
  );
  return { flagged: r.flagged === true, categories: Array.isArray(r.categories) ? r.categories.map(String) : [] };
}

// ---------------------------------------------------------------- Voices
export async function edgeVoice(text: string, voice: string): Promise<Buffer> {
  try {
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
  } catch {
    throw new ProviderError("The free Edge voice did not respond. Try again, or choose another voice on the API keys tab.");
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
export async function freeImage(prompt: string): Promise<Buffer> {
  const q = encodeURIComponent(`${prompt}, cinematic, vertical, highly detailed, no text`.slice(0, 600));
  let last = "";
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(
        `https://image.pollinations.ai/prompt/${q}?width=1080&height=1920&nologo=true&seed=${Math.floor(Math.random() * 1e6)}`,
        { signal: AbortSignal.timeout(90000) }
      );
      if (res.ok && (res.headers.get("content-type") ?? "").startsWith("image/")) return Buffer.from(await res.arrayBuffer());
      last = String(res.status);
    } catch (e) {
      last = e instanceof Error ? e.message : "error";
    }
    await sleep(4000 * (attempt + 1));
  }
  throw new ProviderError(`The free picture service did not respond (${last}). Try again later, or choose another video provider.`);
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
  Stories: "22",
  "News & trends": "25",
  Education: "27",
  Entertainment: "24",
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
          categoryId: YT_CATEGORY[meta.category ?? ""] ?? "24",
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
