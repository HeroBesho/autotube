// What a user must set up before videos can be made. Voice and video have free defaults, so they never block.
export function missingSetup(have: Iterable<string>): string[] {
  const s = new Set(have);
  const out: string[] = [];
  if (!s.has("script") && !s.has("openai")) out.push("a script writer key (a free Gemini key works)");
  if (!s.has("youtube")) {
    if (!s.has("ytapp")) out.push("your own Google app ID and secret");
    out.push("your YouTube channel");
  }
  return out;
}
