import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { PAGE_SIZE, SOUND_COLUMNS, cleanQuery, type SoundRow } from "@/lib/sounds";

const params = z.object({
  q: z.string().max(100).optional(),
  kind: z.enum(["music", "sfx", "ambience"]).optional(),
  category: z.string().max(60).optional(),
  licence: z.enum(["original", "cc0", "pdm", "by"]).optional(),
  fav: z.enum(["1"]).optional(),
  offset: z.coerce.number().int().min(0).max(5000).default(0),
});

// Search the library. Everything is checked here on the server; the browser only sends the words and filters.
export async function GET(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const p = params.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!p.success) return NextResponse.json({ error: "Those filters are not valid." }, { status: 400 });
  const { q, kind, category, licence, fav, offset } = p.data;
  const db = createAdminClient();

  let ids: string[] | null = null;
  if (fav) {
    const { data } = await db.from("sound_favorites").select("sound_id").eq("user_id", auth.profile.id).limit(1000);
    ids = (data ?? []).map((r) => r.sound_id as string);
    if (!ids.length) return NextResponse.json({ sounds: [], more: false });
  }

  let query = db.from("sound_library").select(SOUND_COLUMNS).eq("active", true);
  if (ids) query = query.in("id", ids);
  if (kind) query = query.eq("kind", kind);
  if (category) query = query.eq("category", category);
  if (licence) query = query.eq("licence_code", licence);
  const words = cleanQuery(q ?? "");
  if (words) {
    // every word must match the title, category, creator or a tag
    for (const w of words.split(" ").slice(0, 5)) {
      const like = `%${w}%`;
      query = query.or(`title.ilike.${like},category.ilike.${like},creator.ilike.${like},mood.ilike.${like},tags.cs.{${w.toLowerCase()}}`);
    }
  }
  const { data, error } = await query.order("kind").order("category").order("title").range(offset, offset + PAGE_SIZE);
  if (error) return NextResponse.json({ error: "The sound library is not ready yet. The owner needs to run update-24-sound-library.sql." }, { status: 503 });
  const rows = (data ?? []) as unknown as SoundRow[];
  const more = rows.length > PAGE_SIZE;
  const page = rows.slice(0, PAGE_SIZE);

  const { data: favs } = page.length
    ? await db.from("sound_favorites").select("sound_id").eq("user_id", auth.profile.id).in("sound_id", page.map((r) => r.id))
    : { data: [] as { sound_id: string }[] };
  const mine = new Set((favs ?? []).map((f) => f.sound_id as string));
  return NextResponse.json({ sounds: page.map((r) => ({ ...r, fav: mine.has(r.id) })), more });
}
