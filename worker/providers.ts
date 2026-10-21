import { readFile } from "fs/promises";

// Thin wrappers around each provider's HTTP API. Keys are passed in per call, never stored here.

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class ProviderError extends Error {}

async function ok(res: Response, who: string): Promise<Response> {
  if (res.ok) return res;
  const body = (await res.text().catch(() => "")).slice(0, 200).replace(/\s+/g, " ");
  throw new ProviderError(`${who} returned ${res.status}${body ? `: ${body}` : ""}`);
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
export async function youtubeAccessToken(refreshToken: string): Promise<string> {
  const res = await ok(
    await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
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
