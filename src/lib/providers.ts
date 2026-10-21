export type ProviderId = "openai" | "fal" | "replicate" | "elevenlabs" | "youtube";

export type ProviderInfo = {
  id: ProviderId;
  name: string;
  job: string;
  link: string;
  linkLabel: string;
  steps: string[];
  placeholder?: string;
};

export const PROVIDERS: ProviderInfo[] = [
  {
    id: "openai",
    name: "OpenAI",
    job: "Writes the video idea, title, description and runs the safety check.",
    link: "https://platform.openai.com/api-keys",
    linkLabel: "Open OpenAI API keys",
    placeholder: "sk-...",
    steps: [
      "Sign in at platform.openai.com and add a payment method under Billing.",
      "Open API keys and select Create new secret key.",
      "Name it after this site, create it, and copy the key right away. OpenAI shows it only once.",
      "Paste it here and select Save key.",
    ],
  },
  {
    id: "fal",
    name: "fal.ai",
    job: "Renders the video clips. Use this or Replicate.",
    link: "https://fal.ai/dashboard/keys",
    linkLabel: "Open fal.ai keys",
    placeholder: "xxxxxxxx-xxxx-...:xxxxxxxx",
    steps: [
      "Create an account at fal.ai and add credit under Billing.",
      "Open Keys in the dashboard and select Add key.",
      "Choose the API scope, create the key and copy it.",
      "Paste it here and select Save key.",
    ],
  },
  {
    id: "replicate",
    name: "Replicate",
    job: "Renders the video clips. Use this or fal.ai.",
    link: "https://replicate.com/account/api-tokens",
    linkLabel: "Open Replicate tokens",
    placeholder: "r8_...",
    steps: [
      "Create an account at replicate.com and add a payment method under Billing.",
      "Open Account, then API tokens.",
      "Create a token, name it, and copy it.",
      "Paste it here and select Save key.",
    ],
  },
  {
    id: "elevenlabs",
    name: "ElevenLabs",
    job: "Creates the voice-over for each video.",
    link: "https://elevenlabs.io/app/settings/api-keys",
    linkLabel: "Open ElevenLabs keys",
    placeholder: "sk_...",
    steps: [
      "Sign in at elevenlabs.io. The free plan works for testing.",
      "Open Settings, then API Keys.",
      "Select Create API Key, allow Text to Speech, and copy the key.",
      "Paste it here and select Save key.",
    ],
  },
  {
    id: "youtube",
    name: "YouTube",
    job: "Publishes finished videos to your channel.",
    link: "https://www.youtube.com/create_channel",
    linkLabel: "Create a YouTube channel",
    steps: [
      "Make sure you already have a YouTube channel on the Google account you want to use.",
      "Select Connect channel. Google will ask you to allow uploads.",
      "Pick the channel and confirm. You never paste a key for YouTube.",
    ],
  },
];

export const VIDEO_PROVIDERS: ProviderId[] = ["fal", "replicate"];

export function isProvider(v: string): v is ProviderId {
  return PROVIDERS.some((p) => p.id === v);
}
