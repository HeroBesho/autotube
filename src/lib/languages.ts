// Languages the videos can be made in. "voice" is the free Edge voice used when the language is not English.
export const LANGUAGES = [
  { code: "en", name: "English", voice: "en-US-GuyNeural" },
  { code: "ar", name: "Arabic (العربية)", voice: "ar-EG-ShakirNeural" },
  { code: "es", name: "Spanish (Español)", voice: "es-ES-AlvaroNeural" },
  { code: "fr", name: "French (Français)", voice: "fr-FR-HenriNeural" },
  { code: "de", name: "German (Deutsch)", voice: "de-DE-ConradNeural" },
  { code: "pt", name: "Portuguese (Português)", voice: "pt-BR-AntonioNeural" },
  { code: "it", name: "Italian (Italiano)", voice: "it-IT-DiegoNeural" },
  { code: "ru", name: "Russian (Русский)", voice: "ru-RU-DmitryNeural" },
  { code: "tr", name: "Turkish (Türkçe)", voice: "tr-TR-AhmetNeural" },
  { code: "hi", name: "Hindi (हिन्दी)", voice: "hi-IN-MadhurNeural" },
  { code: "id", name: "Indonesian (Bahasa)", voice: "id-ID-ArdiNeural" },
  { code: "ja", name: "Japanese (日本語)", voice: "ja-JP-KeitaNeural" },
  { code: "ko", name: "Korean (한국어)", voice: "ko-KR-InJoonNeural" },
  { code: "zh", name: "Chinese (中文)", voice: "zh-CN-YunxiNeural" },
] as const;

export const TONES = [
  { id: "friendly", name: "Friendly and clear" },
  { id: "energetic", name: "Energetic and exciting" },
  { id: "calm", name: "Calm and relaxing" },
  { id: "funny", name: "Funny and playful" },
  { id: "serious", name: "Serious and informative" },
] as const;

export const PRIVACY = ["private", "unlisted", "public"] as const;

export const languageFor = (code: unknown) => LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0];
