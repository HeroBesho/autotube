import { redirect } from "next/navigation";
import { getActiveChannel, getCurrentProfile, tabAllowed } from "@/lib/auth";
import { getKeyStatus } from "@/lib/keys";
import InlineAd from "@/components/InlineAd";
import UploadForm from "@/components/UploadForm";

export default async function UploadPage() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/");
  if (!tabAllowed(profile, "upload")) redirect("/studio");
  const status = await getKeyStatus(profile.id, (await getActiveChannel(profile))?.id);

  return (
    <div className="max-w-2xl">
      <h1 className="font-display text-2xl font-bold tracking-tight">Upload a video</h1>
      <p className="mt-2 max-w-[60ch] text-sm text-mist">
        Choose a video from your computer, add a title and description, and it is sent straight to your YouTube channel.
        It does not use credits.
      </p>
      <div className="mt-6">
        <UploadForm connected={Boolean(status.youtube)} />
      </div>
      <div className="mt-6">
        <InlineAd planId={profile.plan_id} offset={4} />
      </div>
    </div>
  );
}
