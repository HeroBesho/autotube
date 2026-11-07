// Free, key-less sources of what people are looking at right now. Each one is optional: if it is down, the others still work.
const UA = { "User-Agent": "AutoTube/1.0 (trend finder)" };

async function getText(url: string): Promise<string> {
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(String(res.status));
  return res.text();
}

async function googleTrends(geo: string): Promise<string[]> {
  const xml = await getText(`https://trends.google.com/trending/rss?geo=${geo}`);
  return [...xml.matchAll(/<item>[\s\S]*?<title>([\s\S]*?)<\/title>/g)].map((m) => m[1].replace(/<!\[CDATA\[|\]\]>/g, "").trim()).filter(Boolean);
}

async function wikipediaTop(): Promise<string[]> {
  const d = new Date(Date.now() - 2 * 86400000);
  const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/top/en.wikipedia/all-access/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${String(d.getUTCDate()).padStart(2, "0")}`;
  const data = JSON.parse(await getText(url)) as { items?: { articles?: { article: string }[] }[] };
  return (data.items?.[0]?.articles ?? [])
    .map((a) => a.article.replace(/_/g, " "))
    .filter((t) => !/^(Main Page|Special:|Wikipedia:|Portal:|Help:|File:|Category:|Template:|Talk:)/.test(t) && t !== "-")
    .slice(0, 40);
}

async function hackerNews(): Promise<string[]> {
  const data = JSON.parse(await getText("https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=30")) as { hits?: { title?: string }[] };
  return (data.hits ?? []).map((h) => h.title ?? "").filter(Boolean);
}

// A mixed list of trending searches, popular articles and tech headlines.
export async function fetchTrends(): Promise<string[]> {
  const parts = await Promise.allSettled([googleTrends("US"), googleTrends("GB"), wikipediaTop(), hackerNews()]);
  const seen = new Set<string>();
  const out: string[] = [];
  const lists = parts.map((p) => (p.status === "fulfilled" ? p.value : []));
  for (let i = 0; i < 40; i++) {
    for (const l of lists) {
      const t = l[i];
      if (t && !seen.has(t.toLowerCase())) {
        seen.add(t.toLowerCase());
        out.push(t.slice(0, 120));
      }
    }
  }
  return out.slice(0, 80);
}
