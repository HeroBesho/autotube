// Pure helpers shared by the browser and the server (no secrets, nothing server-only here).

export const ART_STYLES = [
  { id: "cute", name: "Cute sticker", lead: "A cute kawaii chibi sticker illustration of", look: "Bold clean dark outline, big glossy highlights, soft cel shading, rich saturated candy colours, adorable rounded proportions, polished mobile-game art." },
  { id: "game", name: "Game item icon", lead: "A polished stylised fantasy game item icon of", look: "Chunky readable shapes, bold dark outline, glossy highlights, rich colours with soft gradients, high detail, like a hit mobile RPG." },
  { id: "cartoon", name: "Bold cartoon", lead: "A bold cartoon illustration of", look: "Thick black outline, flat vibrant colours with simple cel shading, clean vector look, playful and expressive." },
  { id: "painted", name: "Painted storybook", lead: "A beautiful hand-painted storybook illustration of", look: "Soft gouache brushwork, rich warm colours, gentle lighting, delicate detail, charming and cosy, with a thin dark outline." },
  { id: "toy3d", name: "3D toy", lead: "An adorable 3D rendered toy figurine of", look: "Smooth glossy plastic, soft studio lighting, rounded friendly shapes, vibrant colours, Pixar-style render." },
  { id: "pixel", name: "Pixel art", lead: "A crisp retro pixel art sprite of", look: "16-bit video game style, clean square pixels, limited bright palette, strong dark outline." },
] as const;
export type ArtStyleId = (typeof ART_STYLES)[number]["id"];

const LIVING =
  /\b(cat|kitten|dog|puppy|fox|wolf|bear|panda|rabbit|bunny|mouse|hamster|bird|duck|chick|chicken|penguin|owl|eagle|parrot|fish|shark|whale|dolphin|octopus|turtle|frog|snake|dragon|dino|dinosaur|monster|alien|ghost|zombie|skeleton|robot|slime|unicorn|horse|pony|cow|pig|sheep|lamb|monkey|lion|tiger|giraffe|elephant|bee|butterfly|bug|ant|spider|crab|character|mascot|creature|person|boy|girl|man|woman|kid|baby|king|queen|prince|princess|knight|wizard|witch|pirate|ninja|hero|warrior|soldier|gamer|player|astronaut|cowboy|santa|elf|fairy|mermaid|goblin|orc|troll|demon|angel|axolotl|llama|deer|koala|raccoon|squirrel|hedgehog|otter|seal|crocodile|gorilla|bat|worm|snail|ladybug|phoenix|griffin|yeti|bigfoot|mummy|vampire|werewolf)s?\b/i;
const FACE_WORDS = /\b(face|eyes|smil\w*|blush\w*|kawaii face)\b/i;

// What the image model is told. Everything is kept on one plain white background so the browser can cut it out cleanly.
export function buildArtPrompt(subject: string, styleId: string = "cute", tweak = ""): string {
  const st = ART_STYLES.find((s) => s.id === styleId) ?? ART_STYLES[0];
  const what = [subject.trim(), tweak.trim()].filter(Boolean).join(", ");
  const alive = LIVING.test(what) || FACE_WORDS.test(what);
  const who = alive ? "The subject is a lovable character with big expressive eyes." : "The subject is an object, so it has no face, no eyes and no mouth.";
  return `${st.lead} ${what}. ${st.look} ${who} Show the whole subject, centred, with an empty margin around it, isolated on a plain pure white background. No text, no letters, no watermark, no border, no floor and no cast shadow.`.slice(0, 1900);
}

// The stored file of a painted drawing, only when it really belongs to this person.
export function imagePath(shapes: unknown, uid: string): string | null {
  const s = Array.isArray(shapes) ? (shapes[0] as { type?: unknown; path?: unknown } | undefined) : undefined;
  return s?.type === "image" && typeof s.path === "string" && s.path.startsWith(`${uid}/art/`) && !s.path.includes("..") ? s.path : null;
}
