import { redirect } from "next/navigation";
import { getCurrentProfile, tabAllowed } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import TrainingBoard, { type SavedDrawing } from "@/components/TrainingBoard";

export default async function TrainingPage() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  if (!tabAllowed(profile, "training")) redirect("/studio");
  const { data } = await createAdminClient().from("drawings").select("id,name,prompt,shapes").eq("user_id", profile.id).order("created_at", { ascending: false });
  return (
    <div className="max-w-4xl">
      <h1 className="font-display text-2xl font-bold tracking-tight">Training</h1>
      <p className="mt-2 max-w-[62ch] text-sm text-mist">Teach the AI new things to draw. Ask, look at it, and press Right to keep it or Wrong to send it to the admin to fix.</p>
      <div className="mt-6">
        <TrainingBoard saved={((data ?? []) as SavedDrawing[]).map((d) => ({ ...d, shapes: Array.isArray(d.shapes) ? d.shapes : [] }))} />
      </div>
    </div>
  );
}
