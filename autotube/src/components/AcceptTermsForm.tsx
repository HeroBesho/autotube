"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function AcceptTermsForm() {
  const router = useRouter();
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function accept() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/accept-terms", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Could not save. Please try again.");
      router.push("/studio");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setBusy(false);
    }
  }

  return (
    <div className="mt-5 space-y-4">
      <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink/80">
        <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#d91e2b]" />
        <span>
          I agree to the{" "}
          <Link href="/terms" target="_blank" className="font-semibold text-cobalt underline underline-offset-2">
            Terms of Service
          </Link>{" "}
          and the{" "}
          <Link href="/privacy" target="_blank" className="font-semibold text-cobalt underline underline-offset-2">
            Privacy Policy
          </Link>
          .
        </span>
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <button onClick={accept} disabled={!ok || busy} className="btn-ink w-full">
        {busy ? "Saving..." : "Accept and continue"}
      </button>
      <button
        type="button"
        onClick={async () => {
          await createClient().auth.signOut();
          router.push("/");
          router.refresh();
        }}
        className="w-full text-center text-sm font-semibold text-ink/60 underline underline-offset-2"
      >
        I do not agree, log me out
      </button>
    </div>
  );
}
