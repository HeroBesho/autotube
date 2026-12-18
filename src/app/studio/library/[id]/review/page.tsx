import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import ScriptEditor, { type EditScene } from "@/components/ScriptEditor";

export const dynamic = "force-dynamic";

export default async function ReviewPage({ params }: { params: { id: string } }) {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/");
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) notFound();
  const { data: v } = await createAdminClient().from("videos").select("id,status,plan").eq("id", params.id).eq("user_id", profile.id).maybeSingle();
  if (!v) notFound();
  if (v.status !== "review") redirect(`/studio/library/${v.id}`);
  const plan = v.plan as { title?: string; description?: string; scenes?: Record<string, unknown>[] } | null;
  const scenes: EditScene[] = (plan?.scenes ?? []).map((s, i) => ({
    from: i,
    narration: String(s.narration ?? ""),
    emote: String(s.emote ?? "neutral"),
    action: String(s.action ?? "none"),
    mark: typeof s.mark === "string" ? s.mark : null,
    subject: typeof s.subject === "string" ? s.subject : null,
    prompt: String(s.prompt ?? ""),
    text: String(s.text ?? ""),
    outro: Boolean(s.outro),
  }));
  return (
    <div className="max-w-3xl space-y-4">
      <Link href="/studio/library" className="text-sm text-mist underline underline-offset-2">Back to the library</Link>
      <header>
        <h1 className="font-display text-2xl font-bold tracking-tight">Review the script</h1>
        <p className="mt-1 text-sm text-mist">Change anything you want, move or remove scenes, then press Make the video. Nothing is drawn or recorded until you approve.</p>
      </header>
      <ScriptEditor id={v.id} title={plan?.title ?? ""} description={plan?.description ?? ""} initial={scenes} />
    </div>
  );
}
