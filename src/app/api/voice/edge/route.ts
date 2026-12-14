import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";

export const runtime = "nodejs";
export const maxDuration = 30;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Mod = any;
type V = { name: string; locale: string; gender: string; label: string };
let cache: { at: number; voices: V[] } | null = null;

const SAMPLE: Record<string, string> = {
  en: "Hi! This is how I sound. Pick me if you like my voice.",
  ar: "مرحبا! هذا هو صوتي. اخترني إذا أعجبك.",
  fr: "Salut ! Voici ma voix. Choisis-moi si elle te plaît.",
  es: "¡Hola! Así sueno yo. Elígeme si te gusta mi voz.",
  de: "Hallo! So klinge ich. Wähle mich, wenn dir meine Stimme gefällt.",
  it: "Ciao! Ecco come suono. Scegli me se ti piace la mia voce.",
  pt: "Olá! É assim que eu soo. Escolha-me se gostar da minha voz.",
  tr: "Merhaba! Sesim böyle. Beğendiysen beni seç.",
  ru: "Привет! Вот как я звучу. Выбери меня, если нравится мой голос.",
  hi: "नमस्ते! मेरी आवाज़ ऐसी है। पसंद आए तो मुझे चुनें।",
  ja: "こんにちは！これが私の声です。気に入ったら選んでください。",
  ko: "안녕하세요! 제 목소리예요. 마음에 들면 골라주세요.",
  zh: "你好！这就是我的声音。如果你喜欢，就选我吧。",
  id: "Halo! Beginilah suaraku. Pilih aku kalau kamu suka.",
};

async function list(): Promise<V[]> {
  if (cache && Date.now() - cache.at < 6 * 3600 * 1000) return cache.voices;
  const mod: Mod = await import("msedge-tts");
  const raw = (await new mod.MsEdgeTTS().getVoices()) as { ShortName: string; Locale: string; Gender: string; FriendlyName?: string }[];
  const voices = raw
    .map((v) => ({ name: v.ShortName, locale: v.Locale, gender: v.Gender, label: (v.FriendlyName ?? v.ShortName).replace(/^Microsoft\s+/i, "").replace(/\s*Online \(Natural\)\s*-?\s*/i, " - ") }))
    .sort((a, b) => a.locale.localeCompare(b.locale) || a.name.localeCompare(b.name));
  cache = { at: Date.now(), voices };
  return voices;
}

// GET ?list=1 gives all free Edge voices; GET ?voice=en-US-AriaNeural gives a short spoken sample of that voice.
export async function GET(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const url = new URL(req.url);
  try {
    if (url.searchParams.get("list")) return NextResponse.json({ voices: await list() }, { headers: { "Cache-Control": "private, max-age=3600" } });

    const voice = (url.searchParams.get("voice") ?? "").trim();
    if (!/^[a-z]{2,3}-[A-Z]{2}(-[A-Za-z]+)?-[A-Za-z]+Neural$/.test(voice)) return NextResponse.json({ error: "Unknown voice." }, { status: 400 });
    const text = SAMPLE[voice.slice(0, 2)] ?? SAMPLE.en;
    const mod: Mod = await import("msedge-tts");
    const tts = new mod.MsEdgeTTS();
    await tts.setMetadata(voice, mod.OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const out = tts.toStream(text);
    const stream = out.audioStream ?? out;
    const chunks: Buffer[] = [];
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error("timeout")), 20000);
      stream.on("data", (c: Buffer) => chunks.push(Buffer.from(c)));
      stream.on("end", () => { clearTimeout(t); resolve(); });
      stream.on("error", (e: Error) => { clearTimeout(t); reject(e); });
    });
    const buf = Buffer.concat(chunks);
    if (buf.length < 1000) throw new Error("empty");
    return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "private, max-age=86400" } });
  } catch {
    return NextResponse.json({ error: "The free Edge voice service did not answer. Try again in a moment." }, { status: 502 });
  }
}
