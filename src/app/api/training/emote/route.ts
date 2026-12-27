import { NextResponse } from "next/server";
import { getActiveChannel, requireUser } from "@/lib/auth";
import { ArtError, editImage, loadArtConfig, toDataUrl } from "@/lib/art-ai";

export const maxDuration = 60;

const FEELINGS: Record<string, string> = {
  neutral: "calm, relaxed, a small neutral mouth",
  happy: "happy, a warm smile, bright cheerful eyes",
  excited: "very excited, huge sparkling eyes, a wide open smiling mouth",
  laughing: "laughing out loud, eyes squeezed shut in joy, a big open mouth",
  sad: "sad, drooping eyebrows, teary shiny eyes, a small downturned mouth",
  angry: "angry, sharp frowning eyebrows, narrowed eyes, a clenched mouth",
  shocked: "shocked, very wide round eyes with tiny pupils, raised eyebrows, a small open mouth",
  scared: "scared, wide trembling eyes, eyebrows raised and pulled together, a wavy mouth",
  confused: "confused, one eyebrow raised, eyes looking sideways, a crooked mouth",
  thinking: "thinking, eyes looking up to one side, one eyebrow slightly raised, lips pressed together",
  love: "in love, heart-shaped sparkling eyes, a soft blushing smile",
  proud: "proud, eyes closed with a confident smile, chin slightly up",
  sleepy: "sleepy, half-closed heavy eyelids, a small yawning mouth",
  cool: "cool and confident, relaxed half-lidded eyes, a small smirk",
  nervous: "nervous, worried eyebrows, eyes glancing aside, a tense wobbly mouth",
};

// Extra pictures for talking and blinking. "<feeling>_open" = the same face with the mouth open as if speaking; "blink" = eyes closed.
const OPEN = "the same facial expression and eyes and eyebrows, but the mouth is open as if speaking in mid-sentence, a medium open mouth, teeth or tongue only if the style has them";
const BLINK = "eyes gently closed in a blink (simple curved lines for closed eyelids), the same calm neutral expression, mouth closed";

// Makes one new face for the character from a reference picture (his head, or an earlier try that needs fixing).
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const form = await req.formData().catch(() => null);
  const image = form?.get("image");
  const emotion = String(form?.get("emotion") ?? "");
  const note = String(form?.get("note") ?? "").trim().slice(0, 300);
  const fix = form?.get("fix") === "1";
  const w = Math.min(1024, Math.max(256, Math.round(Number(form?.get("width")) / 16) * 16 || 512));
  const h = Math.min(1024, Math.max(256, Math.round(Number(form?.get("height")) / 16) * 16 || 512));
  if (!(image instanceof File) || image.size < 100 || image.size > 4_000_000) return NextResponse.json({ error: "Upload the head on the Character tab first." }, { status: 400 });
  const baseFeeling = emotion.replace(/_open$/, "");
  if (emotion !== "blink" && !(baseFeeling in FEELINGS)) return NextResponse.json({ error: "Pick a feeling." }, { status: 400 });

  const cfg = await loadArtConfig(auth.profile.id, (await getActiveChannel(auth.profile))?.id);
  if (!cfg) return NextResponse.json({ error: "Add your Drawing AI on the API keys tab first (it is free).", setup: true }, { status: 400 });

  const keep = "Keep exactly the same character: the same hair, hood, ears, clothes, colours, art style, line quality, head size, angle and framing, on a plain pure white background.";
  const prompt = fix
    ? `Edit image 0. ${keep} Change only this: ${note || "make the face clearer"}.`
    : emotion === "blink"
      ? `Edit image 0. ${keep} Change only the eyes: ${BLINK}.${note ? ` Extra details: ${note}.` : ""}`
      : emotion.endsWith("_open")
        ? `Edit image 0. ${keep} Change only the mouth: ${OPEN}.${note ? ` Extra details: ${note}.` : ""}`
        : `Edit image 0. ${keep} Change only the facial expression to a STRONG, exaggerated cartoon expression: ${FEELINGS[emotion]}. Make the feeling obvious at a glance, with big clear eyes, eyebrows and mouth shapes, thin clean outlines and flat bright colours.${note ? ` Extra details: ${note}.` : ""}`;
  try {
    const img = await editImage(cfg, prompt, Buffer.from(await image.arrayBuffer()), w, h);
    return NextResponse.json({ image: toDataUrl(img) });
  } catch (e) {
    if (e instanceof ArtError) return NextResponse.json({ error: e.message }, { status: e.status });
    return NextResponse.json({ error: "The Drawing AI could not make that face. Try again." }, { status: 502 });
  }
}
