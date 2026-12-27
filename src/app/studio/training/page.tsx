import { redirect } from "next/navigation";
import { getActiveChannel, getCurrentProfile, gateTab } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import TrainingBoard, { type SavedDrawing } from "@/components/TrainingBoard";
import { getKeyStatus } from "@/lib/keys";

export default async function TrainingPage() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  gateTab(profile, "training");
  const admin = createAdminClient();
  const [{ data }, keys] = await Promise.all([
    admin.from("drawings").select("id,name,prompt,shapes").eq("user_id", profile.id).order("created_at", { ascending: false }),
    getKeyStatus(profile.id, (await getActiveChannel(profile))?.id),
  ]);
  // Painted drawings are pictures kept in storage; the page shows them straight from there.
  const saved: SavedDrawing[] = ((data ?? []) as SavedDrawing[]).map((d) => {
    const shapes = Array.isArray(d.shapes) ? d.shapes : [];
    const first = shapes[0] as { type?: unknown; path?: unknown } | undefined;
    const imageUrl = first?.type === "image" && typeof first.path === "string" ? admin.storage.from("characters").getPublicUrl(first.path).data.publicUrl : undefined;
    return { ...d, shapes: imageUrl ? [] : shapes, imageUrl };
  });
  return (
    <div className="max-w-4xl">
      <h1 className="font-display text-2xl font-bold tracking-tight">Training</h1>
      <p className="mt-2 max-w-[62ch] text-sm text-mist">Teach the AI new things to draw. Paint a picture with the image AI (or draw with shapes), look at it, and press Right to keep it or Wrong to send it to the admin to fix.</p>
      <div className="mt-6">
        <TrainingBoard saved={saved} artReady={Boolean(keys.art)} />
      </div>
    </div>
  );
}
