// Shared by the Sounds tab and its API routes.
export type SoundRow = {
  id: string;
  kind: "music" | "sfx" | "ambience";
  title: string;
  category: string;
  mood: string | null;
  tags: string[];
  duration_sec: number | null;
  format: string;
  size_bytes: number | null;
  bpm: number | null;
  source: string;
  source_url: string | null;
  creator: string | null;
  licence: string;
  licence_code: "cc0" | "pdm" | "by" | "original";
  licence_url: string | null;
  attribution: string | null;
  fav?: boolean;
};

export const SOUND_COLUMNS = "id,kind,title,category,mood,tags,duration_sec,format,size_bytes,bpm,source,source_url,creator,licence,licence_code,licence_url,attribution";
export const PAGE_SIZE = 30;

export const KIND_LABEL: Record<string, string> = { music: "Music", sfx: "Sound effects", ambience: "Ambience" };
export const LICENCE_LABEL: Record<string, string> = {
  original: "Original (no credit needed)",
  cc0: "CC0 (no credit needed)",
  pdm: "Public domain (no credit needed)",
  by: "CC BY (credit required)",
};

/** Makes text safe to use inside a PostgREST "or" filter. */
export const cleanQuery = (q: string) => q.replace(/[^\p{L}\p{N} _-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60);

export function fileNameFor(s: Pick<SoundRow, "title" | "format">) {
  const base = s.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "sound";
  return `${base}.${s.format}`;
}
