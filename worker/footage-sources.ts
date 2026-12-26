// Finds footage that may legally be reused, and nothing else. Every clip carries its licence, author and page, and a clip whose licence
// is unclear or does not allow commercial use and editing (NC, ND, share-alike) is never returned.
// Sources: Pexels and Pixabay (free keys, their own free licences), Wikimedia Commons and the Internet Archive (no key, licence checked per file).
// Nothing is taken from YouTube or any other site that does not state a reuse licence.
import type { Resolved } from "./config";

const UA = { "User-Agent": "AutoTubeWorker/1.0 (open-source video tool)" };
const MAX_BYTES = 90 * 1024 * 1024;

export type Clip = {
  url: string;
  source: "pexels" | "pixabay" | "commons" | "archive";
  licence: string;
  author: string;
  page: string;
  /** the licence asks for the author to be named */
  credit: boolean;
  seconds: number; // 0 = unknown until downloaded
  width: number;
  height: number;
  bytes: number;
};

/** Is this licence text one that allows commercial use and editing? */
export function reusableLicence(text: string): { ok: boolean; credit: boolean; name: string } {
  const t = ` ${text.toLowerCase().replace(/[_/]+/g, " ")} `;
  const bad = /non-?commercial|no[ -]?deriv|share[ -]?alike|[ -]nc[ -]|[ -]nd[ -]|[ -]sa[ -]|all rights reserved|fair use|non-?free/;
  if (bad.test(t.replace(/-/g, " ").replace(/\bby /, "by "))) return { ok: false, credit: false, name: text.trim() };
  if (/cc0|cc zero|public domain|\bpdm\b|\bpd\b|no known copyright/.test(t)) return { ok: true, credit: false, name: "Public domain / CC0" };
  if (/\bcc by\b|attribution/.test(t.replace(/-/g, " "))) return { ok: true, credit: true, name: "CC BY" };
  if (/pexels license|pixabay (content )?license/.test(t)) return { ok: true, credit: false, name: text.trim() };
  return { ok: false, credit: false, name: text.trim() };
}

// archive.org stores a licence as an address, for example http://creativecommons.org/licenses/by/4.0/
function licenceFromUrl(u: string): string {
  const s = u.toLowerCase();
  if (s.includes("publicdomain/zero")) return "CC0";
  if (s.includes("publicdomain/mark")) return "Public domain";
  const m = s.match(/creativecommons\.org\/licenses\/([a-z-]+)\//);
  return m ? `CC ${m[1].toUpperCase()}` : u;
}

async function getJson(url: string, headers: Record<string, string> = {}): Promise<unknown> {
  const r = await fetch(url, { headers: { ...UA, ...headers }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

const strip = (s: unknown) => String(s ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, 120);

async function pexels(key: string, q: string): Promise<Clip[]> {
  const j = (await getJson(`https://api.pexels.com/videos/search?query=${encodeURIComponent(q)}&per_page=15&size=medium`, { Authorization: key })) as {
    videos?: { url?: string; duration?: number; user?: { name?: string }; video_files?: { link?: string; width?: number; height?: number; file_type?: string }[] }[];
  };
  const out: Clip[] = [];
  for (const v of j.videos ?? []) {
    const files = (v.video_files ?? []).filter((f) => f.file_type === "video/mp4" && f.link && (f.width ?? 0) >= 720 && (f.width ?? 0) <= 2600);
    // best: portrait and tall enough for a full screen, else the sharpest
    files.sort((a, b) => Number((b.height ?? 0) > (b.width ?? 0)) - Number((a.height ?? 0) > (a.width ?? 0)) || (b.height ?? 0) - (a.height ?? 0));
    const f = files.find((x) => (x.height ?? 0) > (x.width ?? 0) && (x.height ?? 0) >= 1280) ?? files.find((x) => (x.height ?? 0) >= 1080) ?? files[0];
    if (!f?.link) continue;
    out.push({ url: f.link, source: "pexels", licence: "Pexels License (free to use, no credit needed)", author: strip(v.user?.name), page: String(v.url ?? "https://www.pexels.com/videos/"), credit: false, seconds: Number(v.duration) || 0, width: f.width ?? 0, height: f.height ?? 0, bytes: 0 });
  }
  return out;
}

async function pixabay(key: string, q: string): Promise<Clip[]> {
  const j = (await getJson(`https://pixabay.com/api/videos/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&per_page=20&safesearch=true`)) as {
    hits?: { pageURL?: string; duration?: number; user?: string; videos?: Record<string, { url?: string; width?: number; height?: number; size?: number }> }[];
  };
  const out: Clip[] = [];
  for (const h of j.hits ?? []) {
    const f = [h.videos?.large, h.videos?.medium].find((x) => x?.url && (x.width ?? 0) >= 720);
    if (!f?.url) continue;
    out.push({ url: f.url, source: "pixabay", licence: "Pixabay Content License (free to use, no credit needed)", author: strip(h.user), page: String(h.pageURL ?? "https://pixabay.com/videos/"), credit: false, seconds: Number(h.duration) || 0, width: f.width ?? 0, height: f.height ?? 0, bytes: Number(f.size) || 0 });
  }
  return out;
}

async function commons(q: string): Promise<Clip[]> {
  const api =
    "https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=20" +
    `&gsrsearch=${encodeURIComponent(`${q} filetype:video`)}&prop=imageinfo&iiprop=${encodeURIComponent("url|size|mime|extmetadata|mediatype")}&iiextmetadatafilter=${encodeURIComponent("LicenseShortName|Artist|UsageTerms")}`;
  const j = (await getJson(api)) as {
    query?: { pages?: Record<string, { title?: string; imageinfo?: { url?: string; descriptionurl?: string; size?: number; width?: number; height?: number; duration?: number; mime?: string; mediatype?: string; extmetadata?: Record<string, { value?: string }> }[] }> };
  };
  const out: Clip[] = [];
  for (const p of Object.values(j.query?.pages ?? {})) {
    const i = p.imageinfo?.[0];
    if (!i?.url || !(i.mediatype === "VIDEO" || /^video\//.test(i.mime ?? ""))) continue;
    if ((i.size ?? 0) > MAX_BYTES) continue;
    const lic = reusableLicence(strip(i.extmetadata?.LicenseShortName?.value));
    if (!lic.ok) continue;
    out.push({ url: i.url, source: "commons", licence: strip(i.extmetadata?.LicenseShortName?.value), author: strip(i.extmetadata?.Artist?.value), page: i.descriptionurl ?? "https://commons.wikimedia.org/", credit: lic.credit, seconds: Number(i.duration) || 0, width: i.width ?? 0, height: i.height ?? 0, bytes: i.size ?? 0 });
  }
  return out;
}

async function archive(q: string): Promise<Clip[]> {
  const query = `(${q.replace(/[()":]/g, " ")}) AND mediatype:movies AND licenseurl:*`;
  const j = (await getJson(`https://archive.org/advancedsearch.php?q=${encodeURIComponent(query)}&fl%5B%5D=identifier&fl%5B%5D=title&fl%5B%5D=licenseurl&fl%5B%5D=creator&rows=20&output=json`)) as {
    response?: { docs?: { identifier?: string; title?: string; licenseurl?: string | string[]; creator?: string | string[] }[] };
  };
  const out: Clip[] = [];
  for (const d of (j.response?.docs ?? []).slice(0, 12)) {
    const lu = Array.isArray(d.licenseurl) ? d.licenseurl[0] : d.licenseurl;
    if (!d.identifier || !lu) continue;
    const name = licenceFromUrl(lu);
    const lic = reusableLicence(name);
    if (!lic.ok) continue;
    try {
      const m = (await getJson(`https://archive.org/metadata/${encodeURIComponent(d.identifier)}`)) as { files?: { name?: string; format?: string; size?: string; length?: string; width?: string; height?: string }[] };
      const f = (m.files ?? []).find((x) => /\.mp4$/i.test(x.name ?? "") && /mpeg4|h\.264/i.test(x.format ?? "") && Number(x.size) > 0 && Number(x.size) <= MAX_BYTES);
      if (!f?.name) continue;
      const creator = Array.isArray(d.creator) ? d.creator[0] : d.creator;
      out.push({ url: `https://archive.org/download/${encodeURIComponent(d.identifier)}/${encodeURIComponent(f.name)}`, source: "archive", licence: name, author: strip(creator), page: `https://archive.org/details/${d.identifier}`, credit: lic.credit, seconds: Number(f.length) || 0, width: Number(f.width) || 0, height: Number(f.height) || 0, bytes: Number(f.size) });
    } catch {
      /* one item that cannot be read is skipped */
    }
  }
  return out;
}

/** Keys of the free stock sites the person chose as their video provider (main or backup), or set on the worker. */
function stockKeys(cfg: Resolved): { pexels?: string; pixabay?: string } {
  const k: { pexels?: string; pixabay?: string } = {};
  for (const v of cfg.videos ?? [cfg.video]) {
    if (v.kind === "pexels") k.pexels ??= v.key;
    if (v.kind === "pixabay") k.pixabay ??= v.key;
  }
  k.pexels ??= process.env.PEXELS_API_KEY || undefined;
  k.pixabay ??= process.env.PIXABAY_API_KEY || undefined;
  return k;
}

export const hasStockKey = (cfg: Resolved) => Object.values(stockKeys(cfg)).some(Boolean);

/** Reusable clips for the search phrases, best first. `used` holds clips already published on this channel. */
export async function findFootage(cfg: Resolved, queries: string[], used: Set<string>, log: (s: string) => void): Promise<Clip[]> {
  const keys = stockKeys(cfg);
  const seen = new Set<string>();
  const found: Clip[] = [];
  for (const q of queries) {
    const jobs: Promise<Clip[]>[] = [];
    if (keys.pexels) jobs.push(pexels(keys.pexels, q));
    if (keys.pixabay) jobs.push(pixabay(keys.pixabay, q));
    jobs.push(commons(q), archive(q));
    const names = [keys.pexels ? "Pexels" : "", keys.pixabay ? "Pixabay" : "", "Wikimedia Commons", "Internet Archive"].filter(Boolean);
    const results = await Promise.all(jobs.map((p, n) => p.catch((e) => { log(`${names[n]} search for "${q}" failed: ${String((e as Error)?.message ?? e).slice(0, 80)}`); return [] as Clip[]; })));
    for (const c of results.flat()) {
      if (seen.has(c.url) || used.has(c.url)) continue;
      if (c.seconds && c.seconds < 3) continue;
      seen.add(c.url);
      found.push(c);
    }
    log(`footage for "${q}": ${found.length} usable clips so far`);
    if (found.length >= 8) break;
  }
  const rank = (c: Clip) =>
    (c.source === "pexels" || c.source === "pixabay" ? 0 : c.source === "commons" ? 10 : 12) + (c.height > c.width ? 0 : 3) + (c.height >= 1080 ? 0 : 4) + (c.seconds && c.seconds < 5 ? 2 : 0);
  return found.sort((a, b) => rank(a) - rank(b));
}

export async function downloadClip(c: Clip, to: string): Promise<void> {
  const { writeFile } = await import("fs/promises");
  const r = await fetch(c.url, { headers: UA, signal: AbortSignal.timeout(120000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const len = Number(r.headers.get("content-length") ?? 0);
  if (len > MAX_BYTES) throw new Error("the file is too big");
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > MAX_BYTES) throw new Error("the file is too big");
  await writeFile(to, buf);
}
