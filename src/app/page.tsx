import { redirect } from "next/navigation";
import Landing from "@/components/landing/Landing";
import AutoEnter from "@/components/AutoEnter";
import { getCurrentProfile } from "@/lib/auth";

export default async function Home() {
  // Signed in already: the dashboard opens by itself. The check also runs in the browser as a backup.
  const profile = await getCurrentProfile().catch(() => null);
  if (profile) redirect("/studio");

  return (
    <>
      <AutoEnter />
      <Landing />
    </>
  );
}
