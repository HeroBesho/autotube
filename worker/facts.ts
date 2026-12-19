// Real facts for the writer. The free writer AI invents "facts" (a NASA project that never existed, fake sources) when it has to
// think of a topic by itself. So the topic is first matched to a real Wikipedia article (free, no key) and the writer may only use
// what that article says. If Wikipedia cannot be reached, nothing changes and the old way is used.
import { chatJson, type LlmCfg } from "./providers";

const UA = { "User-Agent": "AutoTubeWorker/1.0 (open-source video tool)" };
type Fact = { title: string; text: string; url: string };

async function getJson(url: string): Promise<unknown> {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

// the plain-text start of an article, or null when it is missing, a list or a "may refer to" page
export async function wikiExtract(title: string): Promise<Fact | null> {
  const api = `https://en.wikipedia.org/w/api.php?action=query&format=json&prop=extracts|pageprops&exlimit=1&explaintext=1&redirects=1&exchars=2600&titles=${encodeURIComponent(title)}`;
  const j = (await getJson(api)) as { query?: { pages?: Record<string, { title?: string; extract?: string; missing?: unknown; pageprops?: Record<string, unknown> }> } };
  const page = Object.values(j.query?.pages ?? {})[0];
  if (!page || page.missing !== undefined || !page.extract || page.pageprops?.disambiguation !== undefined) return null;
  const text = page.extract.replace(/\n{2,}/g, "\n").trim();
  if (text.length < 400 || /may refer to:?$/m.test(text.slice(0, 300))) return null;
  const t = page.title ?? title;
  return { title: t, text, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(t.replace(/ /g, "_"))}` };
}

async function wikiSearch(q: string): Promise<string[]> {
  const j = (await getJson(`https://en.wikipedia.org/w/api.php?action=query&format=json&list=search&srlimit=5&srsearch=${encodeURIComponent(q)}`)) as { query?: { search?: { title?: string }[] } };
  return (j.query?.search ?? []).map((s) => String(s.title ?? "")).filter(Boolean);
}

/** Returns an idea text with a FACT SHEET, plus the real source, or null to keep the normal way. */
export async function groundTopic(
  script: LlmCfg,
  ask: { prompt?: string | null; trends: string[]; categories: string[]; history: string[]; retryNote?: string }
): Promise<{ prompt: string; source: string } | null> {
  try {
    const seed = ask.prompt?.trim()
      ? `The creator's idea: ${ask.prompt}`
      : ask.trends.length
        ? `Trending right now: ${ask.trends.slice(0, 8).join(" | ")}. Pick topics from these that fit one of: ${ask.categories.join("; ")}.`
        : `Pick topics from one of these categories: ${ask.categories.join("; ")}.`;
    const avoid = ask.history.length ? ` Do not pick any of these topics (already made): ${ask.history.slice(0, 60).join(" | ")}.` : "";
    const r = await chatJson<{ articles?: unknown }>(
      script,
      'You help a short-video channel pick a topic that is TRUE. Reply with JSON only: {"articles": string[]} = 5 exact English Wikipedia article titles that really exist, each about one specific, surprising, kid-friendly subject (a real event, person, invention, animal, place, object, phenomenon or game). Never mix two subjects together (no "X inside Y" that you are unsure is real). Skip politics, wars, tragedies, deaths and adult topics.',
      `${seed}${avoid}${ask.retryNote ?? ""}`,
      0.9
    );
    const titles = (Array.isArray(r.articles) ? r.articles : []).map((x) => String(x).slice(0, 120)).filter(Boolean);
    if (ask.prompt?.trim()) titles.push(...(await wikiSearch(ask.prompt.trim().slice(0, 200)).catch(() => [])));
    const done = new Set(ask.history.map((h) => h.toLowerCase()));
    for (const t of titles.slice(0, 9)) {
      const f = await wikiExtract(t).catch(() => null);
      if (!f || done.has(f.title.toLowerCase())) continue;
      return {
        prompt:
          `${ask.prompt?.trim() ? `${ask.prompt.trim()}\n` : ""}Make the video about this REAL subject: "${f.title}". ` +
          `FACT SHEET (from Wikipedia). Use ONLY facts, names, dates and numbers that are written here. Do not add anything from memory and do not invent anything. Pick the most surprising true angle in it.\n"""\n${f.text}\n"""`,
        source: `Wikipedia: ${f.title} (${f.url})`,
      };
    }
  } catch (e) {
    console.log(`Real-facts lookup skipped (${String((e as Error)?.message ?? e).slice(0, 80)}), the writer works from its own knowledge`);
  }
  return null;
}
