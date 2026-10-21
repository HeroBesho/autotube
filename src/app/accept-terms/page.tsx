import { redirect } from "next/navigation";
import { getCurrentProfile, hasAcceptedTerms } from "@/lib/auth";
import { BRAND } from "@/lib/brand";
import AcceptTermsForm from "@/components/AcceptTermsForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Accept the terms", robots: { index: false } };

export default async function AcceptTermsPage() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/");
  if (hasAcceptedTerms(profile)) redirect("/studio");

  return (
    <main className="grid min-h-screen place-items-center bg-cobalt px-5 py-10">
      <div className="w-full max-w-md rounded-2xl bg-paper p-6 text-ink shadow-2xl shadow-black/30 sm:p-8">
        <p className="font-display text-lg font-extrabold">{BRAND.name}</p>
        <h1 className="mt-4 font-display text-2xl font-bold tracking-tight">One last step</h1>
        <p className="mt-1 text-sm text-ink/60">
          To use {BRAND.name} you need to accept our Terms of Service and Privacy Policy. Read them first if you like. They open in a new tab.
        </p>
        <AcceptTermsForm />
      </div>
    </main>
  );
}
