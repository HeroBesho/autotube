import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

// The quests this person can see, with their real progress counted in the database.
export async function GET() {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const { data, error } = await createAdminClient().rpc("quest_overview", { p_user: auth.profile.id });
  if (error) return NextResponse.json({ quests: [] });
  return NextResponse.json({ quests: Array.isArray(data) ? data : [] });
}
