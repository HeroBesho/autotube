import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";

// Counts the click, then sends the visitor to the advertiser's page.
export async function GET(req: NextRequest) {
  const id = z.string().uuid().safeParse(req.nextUrl.searchParams.get("id"));
  if (!id.success) return NextResponse.redirect(new URL("/studio", req.url));

  const { data } = await createAdminClient().rpc("bump_ad_click", { p_id: id.data });
  const dest = typeof data === "string" && /^https?:\/\//i.test(data) ? data : null;
  return NextResponse.redirect(dest ?? new URL("/studio", req.url));
}
