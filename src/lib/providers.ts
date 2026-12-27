// The site has four "slots" the creator fills with any provider they like, plus the YouTube connection.
export type Slot = "script" | "voice" | "video" | "art" | "youtube";
export const KEY_SLOTS = ["script", "voice", "video", "art"] as const;
export type KeySlot = (typeof KEY_SLOTS)[number];
// Only these can have a backup provider.
export const BACKUP_SLOTS = ["script", "voice", "video", "art"] as const;
export type BackupSlot = (typeof BACKUP_SLOTS)[number];
export const isBackupSlot = (v: string): v is BackupSlot => (BACKUP_SLOTS as readonly string[]).includes(v);

export type Field = "baseUrl" | "model" | "voice" | "account";

export type SlotConfig = {
  kind: string;
  key?: string;
  baseUrl?: string;
  model?: string;
  voice?: string;
  account?: string; // Cloudflare account id (drawing AI)
  backup?: SlotConfig; // script writer only: used when the main writer fails
};

export type KindInfo = {
  id: string;
  slot: KeySlot;
  name: string;
  free: boolean;
  needsKey: boolean;
  note: string;
  fields: Field[];
  defaults: { baseUrl?: string; model?: string; voice?: string };
  link?: string;
  linkLabel?: string;
  placeholder?: string;
  steps: string[];
};

export const SLOT_INFO: Record<Slot, { title: string; desc: string; defaultKind?: string }> = {
  script: {
    title: "1. Script writer",
    desc: "Writes the idea, title, description, narration and the safety check. Any chat AI with an OpenAI-style API works.",
    defaultKind: "gemini",
  },
  voice: {
    title: "2. Voice",
    desc: "Turns the narration into speech. If you add nothing, the free Edge voice is used.",
    defaultKind: "edge",
  },
  video: {
    title: "3. Video clips",
    desc: "Makes the visuals for each scene. The first option is free, needs no key and always works. If your chosen provider fails, it is used automatically.",
    defaultKind: "motion",
  },
  art: {
    title: "4. Drawing AI",
    desc: "Paints real pictures (props, items, creatures, anything) for the Training tab, so your videos can use proper art. The free option makes about 170 pictures a day.",
    defaultKind: "cloudflare",
  },
  youtube: { title: "YouTube", desc: "Publishes finished videos to your channel." },
};

export const KINDS: KindInfo[] = [
  // ---- script writer
  {
    id: "gemini",
    slot: "script",
    name: "Google Gemini",
    free: true,
    needsKey: true,
    note: "Free tier, no card needed.",
    fields: ["model"],
    defaults: { baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", model: "gemini-3.8-flash" },
    link: "https://aistudio.google.com/apikey",
    linkLabel: "Open Google AI Studio",
    placeholder: "AIza...",
    steps: ["Sign in at aistudio.google.com with a Google account.", "Select Create API key.", "Copy the key and paste it here."],
  },
  {
    id: "groq",
    slot: "script",
    name: "Groq",
    free: true,
    needsKey: true,
    note: "Free tier, very fast.",
    fields: ["model"],
    defaults: { baseUrl: "https://api.groq.com/openai/v1", model: "llama-3.3-70b-versatile" },
    link: "https://console.groq.com/keys",
    linkLabel: "Open Groq keys",
    placeholder: "gsk_...",
    steps: ["Sign up at console.groq.com.", "Open API Keys and select Create API Key.", "Copy the key and paste it here."],
  },
  {
    id: "openrouter",
    slot: "script",
    name: "OpenRouter",
    free: true,
    needsKey: true,
    note: "Many models, some free (names ending in :free).",
    fields: ["model"],
    defaults: { baseUrl: "https://openrouter.ai/api/v1", model: "meta-llama/llama-3.3-70b-instruct:free" },
    link: "https://openrouter.ai/keys",
    linkLabel: "Open OpenRouter keys",
    placeholder: "sk-or-...",
    steps: ["Sign up at openrouter.ai.", "Open Keys and select Create Key.", "Copy the key and paste it here."],
  },
  {
    id: "ollama",
    slot: "script",
    name: "Ollama Cloud",
    free: true,
    needsKey: true,
    note: "Open models like gpt-oss, DeepSeek and Qwen, hosted by Ollama. Has a free plan with limits. Ollama installed on your own PC cannot be reached by this site.",
    fields: ["model"],
    defaults: { baseUrl: "https://ollama.com/v1", model: "gpt-oss:120b" },
    link: "https://ollama.com/settings/keys",
    linkLabel: "Open Ollama keys",
    placeholder: "Your Ollama key",
    steps: [
      "Sign up at ollama.com.",
      "Open Settings, then Keys, and create a key.",
      "Copy the key and paste it here. The model name can be changed to any cloud model from ollama.com/search?c=cloud.",
    ],
  },
  {
    id: "openai",
    slot: "script",
    name: "OpenAI",
    free: false,
    needsKey: true,
    note: "Paid. Needs credit on platform.openai.com.",
    fields: ["model"],
    defaults: { baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini" },
    link: "https://platform.openai.com/api-keys",
    linkLabel: "Open OpenAI API keys",
    placeholder: "sk-...",
    steps: ["Add credit under Billing at platform.openai.com.", "Open API keys and select Create new secret key.", "Copy it right away and paste it here."],
  },
  {
    id: "custom-llm",
    slot: "script",
    name: "Any other (OpenAI-compatible)",
    free: false,
    needsKey: true,
    note: "DeepSeek, Mistral, Together, a local server, anything with a /chat/completions endpoint.",
    fields: ["baseUrl", "model"],
    defaults: {},
    placeholder: "Your API key",
    steps: [
      "Find the provider's base URL, for example https://api.deepseek.com/v1.",
      "Find the model name, for example deepseek-chat.",
      "Paste the base URL, the model and your key below.",
    ],
  },
  // ---- voice
  {
    id: "edge",
    slot: "voice",
    name: "Edge voice (free)",
    free: true,
    needsKey: false,
    note: "No key needed. Natural Microsoft voices.",
    fields: ["voice"],
    defaults: { voice: "en-US-GuyNeural" },
    steps: ["No key needed. Choose a voice name such as en-US-AriaNeural, en-US-GuyNeural or en-GB-RyanNeural, then select Use this."],
  },
  {
    id: "elevenlabs",
    slot: "voice",
    name: "ElevenLabs",
    free: false,
    needsKey: true,
    note: "Best quality. Small free monthly allowance.",
    fields: [],
    defaults: {},
    link: "https://elevenlabs.io/app/settings/api-keys",
    linkLabel: "Open ElevenLabs keys",
    placeholder: "sk_...",
    steps: ["Sign in at elevenlabs.io.", "Open Settings, then API Keys.", "Create a key with Text to Speech allowed, copy it and paste it here."],
  },
  {
    id: "openai-tts",
    slot: "voice",
    name: "OpenAI-style speech",
    free: false,
    needsKey: true,
    note: "OpenAI or any provider with a /audio/speech endpoint.",
    fields: ["baseUrl", "model", "voice"],
    defaults: { baseUrl: "https://api.openai.com/v1", model: "tts-1", voice: "alloy" },
    placeholder: "Your API key",
    steps: ["Use the provider's base URL, speech model name and a voice name.", "Paste them with your key below."],
  },
  // ---- video
  {
    id: "motion",
    slot: "video",
    name: "Text and motion graphics (free, always works)",
    free: true,
    needsKey: false,
    note: "No key needed. Animated colour backgrounds with the narration shown as big captions.",
    fields: [],
    defaults: {},
    steps: ["No key needed. Select Use this."],
  },
  {
    id: "horde",
    slot: "video",
    name: "Stable Horde AI pictures (free, slow)",
    free: true,
    needsKey: false,
    note: "No key needed. Free AI pictures made by volunteers. Can take several minutes, and scenes it cannot finish fall back to text graphics.",
    fields: [],
    defaults: {},
    steps: ["No key needed. Select Use this. Pictures are slow because the service is community run."],
  },
  {
    id: "images-api",
    slot: "video",
    name: "Any image API (OpenAI-style)",
    free: false,
    needsKey: true,
    note: "Together AI has a free FLUX model. OpenAI and others work too. Anything with an /images/generations endpoint.",
    fields: ["baseUrl", "model"],
    defaults: { baseUrl: "https://api.together.xyz/v1", model: "black-forest-labs/FLUX.1-schnell-Free" },
    link: "https://api.together.ai/settings/api-keys",
    linkLabel: "Open Together AI keys",
    placeholder: "Your API key",
    steps: ["Get a key from your image provider.", "Check the provider address and the image model name below.", "Paste your key and save."],
  },
  {
    id: "webphotos",
    slot: "video",
    name: "Real web photos (free, no key)",
    free: true,
    needsKey: false,
    note: "Real photographs of the exact subject (places, people, games, objects) from Wikimedia Commons and Openverse. Used automatically when a stock photo is needed.",
    fields: [],
    defaults: {},
    steps: ["No key needed. Select Use this."],
  },
  {
    id: "unsplash",
    slot: "video",
    name: "Unsplash photos (best quality, free key)",
    free: true,
    needsKey: true,
    note: "Professional photographs, much better than Pexels or Pixabay. The free key allows 50 photo searches per hour. If it is out of searches, the free real web photos are used.",
    fields: [],
    defaults: {},
    link: "https://unsplash.com/oauth/applications/new",
    linkLabel: "Get a free Unsplash key",
    placeholder: "Your Unsplash Access Key",
    steps: ["Sign up at unsplash.com and open unsplash.com/oauth/applications.", "Select New Application, accept the terms and create it.", "Copy the Access Key (not the Secret key) and paste it here."],
  },
  {
    id: "pixabay",
    slot: "video",
    name: "Pixabay stock clips",
    free: true,
    needsKey: true,
    note: "Free stock footage. Another option if Pexels does not work for you.",
    fields: [],
    defaults: {},
    link: "https://pixabay.com/api/docs/",
    linkLabel: "Get a free Pixabay key",
    placeholder: "Your Pixabay key",
    steps: ["Sign up at pixabay.com.", "Open the API documentation page. Your key is shown there once you are logged in.", "Paste it here."],
  },
  {
    id: "pexels",
    slot: "video",
    name: "Pexels stock clips",
    free: true,
    needsKey: true,
    note: "Free real stock footage matched to each scene.",
    fields: [],
    defaults: {},
    link: "https://www.pexels.com/api/",
    linkLabel: "Get a free Pexels key",
    placeholder: "Your Pexels key",
    steps: ["Sign up at pexels.com and open the API page.", "Request a key (it is free and instant).", "Paste it here."],
  },
  {
    id: "images",
    slot: "video",
    name: "Pollinations AI pictures (often unavailable)",
    free: false,
    needsKey: false,
    note: "The free service behind this now asks for payment for many people.",
    fields: [],
    defaults: {},
    steps: ["No key needed, but it often fails now. Choose another option."],
  },
  {
    id: "fal",
    slot: "video",
    name: "fal.ai (AI video)",
    free: false,
    needsKey: true,
    note: "Paid. Real AI-generated video clips.",
    fields: [],
    defaults: {},
    link: "https://fal.ai/dashboard/keys",
    linkLabel: "Open fal.ai keys",
    placeholder: "xxxxxxxx-xxxx-...:xxxxxxxx",
    steps: ["Create an account at fal.ai and add credit.", "Open Keys, select Add key with API scope.", "Copy it and paste it here."],
  },
  {
    id: "replicate",
    slot: "video",
    name: "Replicate (AI video)",
    free: false,
    needsKey: true,
    note: "Paid. Real AI-generated video clips.",
    fields: [],
    defaults: {},
    link: "https://replicate.com/account/api-tokens",
    linkLabel: "Open Replicate tokens",
    placeholder: "r8_...",
    steps: ["Create an account at replicate.com and add billing.", "Open Account, then API tokens.", "Create a token and paste it here."],
  },
  // ---- drawing AI (Training tab)
  {
    id: "cloudflare",
    slot: "art",
    name: "Cloudflare FLUX",
    free: true,
    needsKey: true,
    note: "The best free option. FLUX paints clean, colourful pictures of almost anything. About 170 free pictures a day, no card needed.",
    fields: ["account"],
    defaults: {},
    link: "https://dash.cloudflare.com/?to=/:account/ai/workers-ai",
    linkLabel: "Open Cloudflare Workers AI",
    placeholder: "Your Workers AI API token",
    steps: [
      "Create a free account at cloudflare.com (an email and a password, no card).",
      "Open the Workers AI page (the button below), then press Use REST API.",
      "Press Create a Workers AI API Token, then Create API Token, then Copy API Token.",
      "Copy the Account ID shown under Get Account ID on the same page.",
      "Paste the Account ID and the token below and press Save key.",
    ],
  },
  {
    id: "art-api",
    slot: "art",
    name: "Any image API (OpenAI-style)",
    free: false,
    needsKey: true,
    note: "A second painter with its own free limit. Together AI has a free FLUX model (leave the address and model as they are and paste your Together key). Any provider with an OpenAI-style /images/generations endpoint works.",
    fields: ["baseUrl", "model"],
    defaults: { baseUrl: "https://api.together.xyz/v1", model: "black-forest-labs/FLUX.1-schnell-Free" },
    link: "https://api.together.ai/settings/api-keys",
    linkLabel: "Open Together AI keys",
    placeholder: "Your API key",
    steps: ["Get a key from your image provider.", "Check the provider address and the image model name below.", "Paste your key and save."],
  },
  {
    id: "huggingface",
    slot: "art",
    name: "Hugging Face FLUX (free token)",
    free: true,
    needsKey: true,
    note: "A strong second painter: FLUX.1-schnell on Hugging Face. A free account gets a monthly free allowance, and it is separate from Cloudflare, so it keeps painting when Cloudflare is used up.",
    fields: [],
    defaults: {},
    link: "https://huggingface.co/settings/tokens",
    linkLabel: "Open Hugging Face tokens",
    placeholder: "hf_...",
    steps: [
      "Create a free account at huggingface.co.",
      "Open Settings, then Access Tokens, then Create new token.",
      "Choose the Fine-grained type and tick Make calls to Inference Providers, then create it.",
      "Copy the token (it starts with hf_) and paste it below.",
    ],
  },
  {
    id: "horde-art",
    slot: "art",
    name: "Stable Horde (free, no limit, slow)",
    free: true,
    needsKey: false,
    note: "No key and no daily limit: volunteers paint the pictures. It can take a few minutes per picture, so it is best as the backup that keeps videos going when the others are used up.",
    fields: [],
    defaults: {},
    steps: ["No key needed. Select Use this. Pictures are slow because the service is community run."],
  },
];

export const getKind = (id: string | null | undefined) => KINDS.find((k) => k.id === id);
export const kindsFor = (slot: KeySlot) => KINDS.filter((k) => k.slot === slot);
export const isKeySlot = (v: string): v is KeySlot => (KEY_SLOTS as readonly string[]).includes(v);

// Keys saved before slots existed.
export const LEGACY_PROVIDERS: Record<string, KeySlot> = { openai: "script", elevenlabs: "voice", fal: "video", replicate: "video" };

export type SlotStatus = Partial<
  Record<Slot | "ytapp" | "kaggle", { kind: string | null; last4: string | null; label: string | null; backup?: string | null; scope?: "own" | "shared"; incomplete?: boolean }>
>;

// Only https addresses of public hosts are accepted for custom endpoints.
export function safeBaseUrl(input: string): string | null {
  try {
    const u = new URL(input.trim());
    if (u.protocol !== "https:") return null;
    const h = u.hostname.toLowerCase();
    if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || h.includes(":")) return null;
    if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) return null;
    return u.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}

// Voice names offered for the free Edge voice (any other valid Edge voice name can be typed too).
export const EDGE_VOICES = [
  "en-US-AriaNeural", "en-US-GuyNeural", "en-US-JennyNeural", "en-US-DavisNeural", "en-US-AndrewNeural", "en-US-BrianNeural",
  "en-US-ChristopherNeural", "en-US-EricNeural", "en-US-AvaNeural", "en-US-EmmaNeural", "en-US-SteffanNeural",
  "en-GB-RyanNeural", "en-GB-SoniaNeural", "en-GB-ThomasNeural", "en-AU-WilliamNeural", "en-AU-NatashaNeural", "en-IN-PrabhatNeural",
  "ar-EG-ShakirNeural", "ar-EG-SalmaNeural", "ar-SA-HamedNeural", "fr-FR-HenriNeural", "es-ES-AlvaroNeural", "de-DE-ConradNeural",
];
