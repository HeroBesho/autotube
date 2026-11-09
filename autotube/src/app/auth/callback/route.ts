import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { TERMS_VERSION } from "@/lib/brand";

const NICHES = ["Gaming", "Facts", "Stories", "News", "Other"];

// Finishes email-confirmation and social sign-in, then opens the studio.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const nextParam = searchParams.get("next");
  const next = nextParam === "/reset-password" ? nextParam : "/studio";

  if (code) {
    const supabase = createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const jar = cookies();
      const niche = jar.get("niche")?.value;
      const {
        data: { user },
      } = await supabase.auth.getUser();

      // Social sign-ups choose their niche on the sign-up card; save it once.
      if (user && niche && NICHES.includes(niche)) {
        const admin = createAdminClient();
        const { data: profile } = await admin.from("profiles").select("preferences").eq("id", user.id).single();
        const prefs = (profile?.preferences ?? {}) as Record<string, unknown>;
        if (!prefs.niche) {
          await admin
            .from("profiles")
            .update({ preferences: { ...prefs, niche } })
            .eq("id", user.id);
        }
      }

      // Social sign-ups that ticked the box on the sign-up card are recorded as accepted.
      if (user && jar.get("terms")?.value === "1") {
        await createAdminClient()
          .from("profiles")
          .update({ terms_accepted_at: new Date().toISOString(), terms_version: TERMS_VERSION })
          .eq("id", user.id)
          .is("terms_accepted_at", null);
      }

      const res = NextResponse.redirect(`${origin}${next}`);
      res.cookies.delete("niche");
      res.cookies.delete("terms");
      return res;
    }
  }

  return NextResponse.redirect(`${origin}/?error=auth`);
}
