// A different real voice for every character of an animated video.
// The free Edge voices come in many male and female variants per language, so every person on stage gets a voice of their own (and the same
// person keeps it for the whole video). Where a paid voice service is used, the voices of that service are used when it has several;
// otherwise the pitch of the one voice is shifted (see pitchShift in animation.ts).
import type { VoiceCfg } from "./config";
import type { Cast } from "./animplan";

type Pool = { m: string[]; f: string[] };
export const EDGE_VOICES: Record<string, Pool> = {
  en: { m: ["en-US-GuyNeural", "en-US-ChristopherNeural", "en-GB-RyanNeural", "en-AU-WilliamNeural"], f: ["en-US-JennyNeural", "en-US-AriaNeural", "en-GB-SoniaNeural", "en-AU-NatashaNeural"] },
  ar: { m: ["ar-EG-ShakirNeural", "ar-SA-HamedNeural", "ar-AE-HamdanNeural"], f: ["ar-EG-SalmaNeural", "ar-SA-ZariyahNeural", "ar-AE-FatimaNeural"] },
  es: { m: ["es-ES-AlvaroNeural", "es-MX-JorgeNeural", "es-AR-TomasNeural"], f: ["es-ES-ElviraNeural", "es-MX-DaliaNeural", "es-AR-ElenaNeural"] },
  fr: { m: ["fr-FR-HenriNeural", "fr-CA-AntoineNeural", "fr-BE-GerardNeural"], f: ["fr-FR-DeniseNeural", "fr-CA-SylvieNeural", "fr-BE-CharlineNeural"] },
  de: { m: ["de-DE-ConradNeural", "de-AT-JonasNeural", "de-CH-JanNeural"], f: ["de-DE-KatjaNeural", "de-AT-IngridNeural", "de-CH-LeniNeural"] },
  pt: { m: ["pt-BR-AntonioNeural", "pt-PT-DuarteNeural"], f: ["pt-BR-FranciscaNeural", "pt-PT-RaquelNeural"] },
  it: { m: ["it-IT-DiegoNeural", "it-IT-GiuseppeNeural"], f: ["it-IT-ElsaNeural", "it-IT-IsabellaNeural"] },
  ru: { m: ["ru-RU-DmitryNeural"], f: ["ru-RU-SvetlanaNeural", "ru-RU-DariyaNeural"] },
  tr: { m: ["tr-TR-AhmetNeural"], f: ["tr-TR-EmelNeural"] },
  hi: { m: ["hi-IN-MadhurNeural"], f: ["hi-IN-SwaraNeural"] },
  id: { m: ["id-ID-ArdiNeural"], f: ["id-ID-GadisNeural"] },
  ja: { m: ["ja-JP-KeitaNeural"], f: ["ja-JP-NanamiNeural"] },
  ko: { m: ["ko-KR-InJoonNeural"], f: ["ko-KR-SunHiNeural"] },
  zh: { m: ["zh-CN-YunxiNeural", "zh-CN-YunjianNeural"], f: ["zh-CN-XiaoxiaoNeural", "zh-CN-XiaoyiNeural"] },
};
const OPENAI_VOICES: Pool = { m: ["onyx", "echo", "fable"], f: ["nova", "shimmer", "alloy"] };

/** The look of a character tells the gender of the voice: ponytail and long hair are voiced by a woman, everybody else by a man. */
export const isFemale = (c: Pick<Cast, "hair">) => c.hair === "pony" || c.hair === "long";

export type CastVoice = { cfg: VoiceCfg; pitch: number };

/** One voice for every cast member. The first person keeps the voice the creator chose; the others get a different one. */
export function castVoices(cast: Cast[], base: VoiceCfg, langCode: string, langVoice: string): CastVoice[] {
  const pool = base.kind === "edge" ? EDGE_VOICES[langCode] : base.kind === "openai-tts" ? OPENAI_VOICES : undefined;
  const mainName = base.kind === "edge" ? (langCode !== "en" && base.voice.startsWith("en-") ? langVoice : base.voice) : base.kind === "openai-tts" ? base.voice : "";
  const used = new Set<string>([mainName]);
  const PITCH = [1, 1.1, 0.9, 1.06];
  return cast.map((c, i) => {
    if (i === 0 || !pool) return { cfg: base, pitch: i === 0 ? 1 : PITCH[i % PITCH.length] };
    const list = isFemale(c) ? pool.f : pool.m;
    const name = list.find((v) => !used.has(v));
    if (!name) return { cfg: base, pitch: PITCH[i % PITCH.length] }; // every voice of that kind is taken: same voice, different pitch
    used.add(name);
    return { cfg: base.kind === "edge" ? { kind: "edge", voice: name } : { ...(base as Extract<VoiceCfg, { kind: "openai-tts" }>), voice: name }, pitch: 1 };
  });
}
