"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { BRAND } from "@/lib/brand";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("Use a password with at least 8 characters.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await createClient().auth.updateUser({ password });
      if (error) throw error;
      router.push("/studio");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : "The link may have expired. Go back and ask for a new reset link."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-cobalt px-5">
      <div className="w-full max-w-md rounded-2xl bg-paper p-6 text-ink shadow-2xl shadow-black/30 sm:p-8">
        <p className="font-display text-lg font-extrabold">{BRAND.name}</p>
        <h1 className="mt-4 font-display text-2xl font-bold tracking-tight">Choose a new password</h1>
        <p className="mt-1 text-sm text-ink/60">Pick a new password for your account. At least 8 characters.</p>
        <form onSubmit={submit} className="mt-5 space-y-3">
          <div>
            <label htmlFor="np" className="mb-1 block text-sm font-medium">
              New password
            </label>
            <div className="relative">
              <input
                id="np"
                type={show ? "text" : "password"}
                required
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="field-light pr-16"
                placeholder="At least 8 characters"
              />
              <button
                type="button"
                onClick={() => setShow((v) => !v)}
                aria-label={show ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-2 my-auto h-8 rounded-md px-2 text-xs font-semibold text-ink/70 hover:bg-ink/5 hover:text-ink"
              >
                {show ? "Hide" : "Show"}
              </button>
            </div>
          </div>
          <div aria-live="polite" className="min-h-[1.25rem] text-sm">
            {error && <p className="text-red-600">{error}</p>}
          </div>
          <button type="submit" disabled={busy} className="btn-ink w-full">
            {busy ? "Saving..." : "Save new password"}
          </button>
        </form>
      </div>
    </main>
  );
}
