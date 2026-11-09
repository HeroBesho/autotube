"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { TERMS_VERSION } from "@/lib/brand";

type Mode = "signup" | "login" | "forgot";
type OAuthProvider = "google" | "github" | "discord";

const NICHES = ["Gaming", "Facts", "Stories", "News", "Other"] as const;
const ALL_OAUTH: { id: OAuthProvider; label: string }[] = [
  { id: "google", label: "Google" },
  { id: "discord", label: "Discord" },
  { id: "github", label: "GitHub" },
];
// Set NEXT_PUBLIC_OAUTH_PROVIDERS=google,github to show only the providers you turned on in Supabase.
const ENABLED = (process.env.NEXT_PUBLIC_OAUTH_PROVIDERS ?? "google,discord,github")
  .split(",")
  .map((x) => x.trim().toLowerCase());
const OAUTH = ALL_OAUTH.filter((p) => ENABLED.includes(p.id));

export default function AuthCard() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [niche, setNiche] = useState<string>("Gaming");
  const [accepted, setAccepted] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const isSignup = mode === "signup";
  const isForgot = mode === "forgot";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);

    try {
      const supabase = createClient();
      if (isForgot) {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
        });
        if (error) throw error;
        setNotice("If that email has an account, a reset link is on its way. Open it in this same browser.");
      } else if (isSignup) {
        if (!accepted) throw new Error("Please accept the Terms of Service and the Privacy Policy to create an account.");
        if (password.length < 8) throw new Error("Use a password with at least 8 characters.");
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { niche, accepted_terms: true, terms_version: TERMS_VERSION },
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });
        if (error) throw error;
        if (data.session) {
          router.push("/studio");
          router.refresh();
        } else {
          setNotice("Check your inbox and confirm your email to finish signing up.");
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.push("/studio");
        router.refresh();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      setError(
        /url and key are required|supabaseUrl|Failed to fetch/i.test(msg)
          ? "Cannot reach Supabase. Check the three Supabase lines in .env.local, then stop and restart npm run dev."
          : msg || "Something went wrong. Try again."
      );
    } finally {
      setBusy(false);
    }
  }

  async function oauth(provider: OAuthProvider) {
    setError(null);
    if (isSignup && !accepted) {
      setError("Please accept the Terms of Service and the Privacy Policy first.");
      return;
    }
    if (isSignup) document.cookie = `terms=1; path=/; max-age=600; samesite=lax`;
    // The callback route reads this to save the niche on the new account.
    document.cookie = `niche=${encodeURIComponent(niche)}; path=/; max-age=600; samesite=lax`;
    try {
      const { error } = await createClient().auth.signInWithOAuth({
        provider,
        options: { redirectTo: `${window.location.origin}/auth/callback` },
      });
      if (error) setError(error.message);
    } catch {
      setError("Cannot reach Supabase. Check .env.local and restart npm run dev.");
    }
  }

  return (
    <div className="rounded-2xl bg-paper p-6 text-ink shadow-2xl shadow-black/30 sm:p-8">
      <div className="flex gap-1 rounded-lg bg-ink/[0.06] p-1" role="tablist" aria-label="Sign up or log in">
        {(["signup", "login"] as Mode[]).map((m) => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m || (m === "login" && isForgot)}
            onClick={() => {
              setMode(m);
              setError(null);
              setNotice(null);
            }}
            className="relative flex-1 rounded-md px-3 py-2 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-cobalt"
          >
            {(mode === m || (m === "login" && isForgot)) && (
              <motion.span
                layoutId="auth-tab"
                className="absolute inset-0 rounded-md bg-white shadow-sm"
                transition={{ type: "spring", stiffness: 500, damping: 40 }}
              />
            )}
            <span className="relative">{m === "signup" ? "Create account" : "Log in"}</span>
          </button>
        ))}
      </div>

      <h2 className="mt-6 font-display text-2xl font-bold tracking-tight">
        {isForgot ? "Reset your password" : isSignup ? "Start with 30 free credits" : "Welcome back"}
      </h2>
      <p className="mt-1 text-sm text-ink/60">
        {isForgot
          ? "Enter your email and we will send you a link to choose a new password."
          : isSignup
          ? "No card needed. Up to 3 videos a day on the free plan."
          : "Pick up where your channel left off."}
      </p>

      {!isForgot && OAUTH.length > 0 && (
        <>
          <div className={`mt-5 grid gap-2 ${OAUTH.length === 1 ? "grid-cols-1" : OAUTH.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
            {OAUTH.map((p) => (
              <button key={p.id} type="button" onClick={() => oauth(p.id)} className="btn-outline-light">
                {p.label}
              </button>
            ))}
          </div>

          <div className="my-5 flex items-center gap-3 text-xs text-ink/50">
            <span className="h-px flex-1 bg-ink/10" />
            or use your email
            <span className="h-px flex-1 bg-ink/10" />
          </div>
        </>
      )}
      {(isForgot || OAUTH.length === 0) && <div className="mt-5" />}

      <form onSubmit={submit} className="space-y-3">
        <div>
          <label htmlFor="email" className="mb-1 block text-sm font-medium">
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="field-light"
            placeholder="you@example.com"
          />
        </div>
        {!isForgot && (
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="password" className="block text-sm font-medium">
                Password
              </label>
              {mode === "login" && (
                <button
                  type="button"
                  onClick={() => {
                    setMode("forgot");
                    setError(null);
                    setNotice(null);
                  }}
                  className="text-xs font-semibold text-cobalt underline underline-offset-2"
                >
                  Forgot password?
                </button>
              )}
            </div>
            <div className="relative">
              <input
                id="password"
                type={showPw ? "text" : "password"}
                required
                autoComplete={isSignup ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="field-light pr-16"
                placeholder={isSignup ? "At least 8 characters" : "Your password"}
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? "Hide password" : "Show password"}
                aria-pressed={showPw}
                className="absolute inset-y-0 right-2 my-auto h-8 rounded-md px-2 text-xs font-semibold text-ink/70 hover:bg-ink/5 hover:text-ink"
              >
                {showPw ? "Hide" : "Show"}
              </button>
            </div>
          </div>
        )}

        <AnimatePresence initial={false}>
          {isSignup && (
            <motion.fieldset
              key="niche"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="overflow-hidden"
            >
              <legend className="mb-1.5 mt-1 text-sm font-medium">What will your videos be about?</legend>
              <div className="flex flex-wrap gap-2 pb-1">
                {NICHES.map((n) => (
                  <label key={n} className="cursor-pointer">
                    <input
                      type="radio"
                      name="niche"
                      value={n}
                      checked={niche === n}
                      onChange={() => setNiche(n)}
                      className="peer sr-only"
                    />
                    <span className="inline-block rounded-full border border-ink/15 bg-white px-3.5 py-1.5 text-sm transition peer-checked:border-cobalt peer-checked:bg-cobalt peer-checked:text-white peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-cobalt">
                      {n}
                    </span>
                  </label>
                ))}
              </div>
            </motion.fieldset>
          )}
        </AnimatePresence>

        {isSignup ? (
          <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink/80">
            <input
              type="checkbox"
              checked={accepted}
              onChange={(e) => setAccepted(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[#2038FF]"
            />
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
        ) : (
          !isForgot && (
            <p className="text-xs text-ink/60">
              By logging in you agree to the{" "}
              <Link href="/terms" target="_blank" className="underline underline-offset-2">
                Terms
              </Link>{" "}
              and{" "}
              <Link href="/privacy" target="_blank" className="underline underline-offset-2">
                Privacy Policy
              </Link>
              .
            </p>
          )
        )}

        <div aria-live="polite" className="min-h-[1.25rem] text-sm">
          {error && <p className="text-red-600">{error}</p>}
          {notice && <p className="text-cobalt-deep">{notice}</p>}
        </div>

        <button type="submit" disabled={busy} className="btn-ink w-full">
          {busy ? "One moment..." : isForgot ? "Send reset link" : isSignup ? "Create account" : "Log in"}
        </button>
        {isForgot && (
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
              setNotice(null);
            }}
            className="w-full text-center text-sm font-semibold text-cobalt underline underline-offset-2"
          >
            Back to log in
          </button>
        )}
      </form>
    </div>
  );
}
