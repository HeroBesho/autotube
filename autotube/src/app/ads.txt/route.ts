import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

// Google AdSense checks this file to confirm the site belongs to you.
export async function GET() {
  const { data } = await createAdminClient().from("ad_settings").select("adsense_client").eq("id", 1).single();
  const client = data?.adsense_client as string | null | undefined;
  if (!client || !/^ca-pub-\d+$/.test(client)) return new Response("Not found", { status: 404 });
  return new Response(`google.com, ${client.replace(/^ca-/, "")}, DIRECT, f08c47fec0942fa0\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
