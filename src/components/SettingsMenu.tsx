"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { createClient } from "@/lib/supabase/client";
import { useStudioSettings, type StudioSettings } from "@/components/StudioShell";

const TOGGLES: { key: keyof StudioSettings; label: string; hint: string }[] = [
  { key: "animations", label: "Animations", hint: "Turn off for a calmer, faster page" },
  { key: "cursor", label: "Cursor ring", hint: "The ring that follows your mouse" },
  { key: "confetti", label: "Confetti", hint: "When a video starts" },
];

export default function SettingsMenu({
  email,
  planName,
  isAdmin,
}: {
  email: string;
  planName: string;
  isAdmin: boolean;
}) {
  const router = useRouter();
  const { settings, set } = useStudioSettings();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const item =
    "block rounded-lg px-3 py-2 text-sm text-paper/90 transition hover:bg-ink-line/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-tally";

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-label="Settings"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((v) => !v)}
        className="grid h-9 w-9 place-items-center rounded-lg text-mist transition hover:bg-ink-raised hover:text-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-tally"
      >
        <motion.svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          animate={{ rotate: open ? 90 : 0 }}
          transition={{ type: "spring", stiffness: 300, damping: 20 }}
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5h0a1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
        </motion.svg>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.18 }}
            style={{ transformOrigin: "top left" }}
            className="absolute left-0 top-full z-50 mt-2 w-72 rounded-2xl border border-ink-line bg-ink-raised p-3 shadow-slate"
          >
            <div className="px-3 pb-3 pt-1">
              <p className="truncate text-sm font-semibold">{email}</p>
              <p className="text-xs text-mist">{planName} plan</p>
            </div>

            <div className="border-t border-ink-line py-2">
              {TOGGLES.map((t) => (
                <div key={t.key} className="flex items-center justify-between gap-3 px-3 py-2">
                  <div>
                    <p className="text-sm">{t.label}</p>
                    <p className="text-xs text-mist">{t.hint}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings[t.key]}
                    aria-label={t.label}
                    onClick={() => set({ [t.key]: !settings[t.key] } as Partial<StudioSettings>)}
                    className={`relative h-6 w-10 shrink-0 rounded-full transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-tally ${
                      settings[t.key] ? "bg-tally" : "bg-ink-line"
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 h-5 w-5 rounded-full shadow transition-all ${
                        settings[t.key] ? "left-[1.1rem] bg-ink" : "left-0.5 bg-paper"
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>

            <div className="border-t border-ink-line pt-2">
              <Link href="/studio/settings" className={item} onClick={() => setOpen(false)}>
                All settings
              </Link>
              <Link href="/studio/upload" className={item} onClick={() => setOpen(false)}>
                Upload a video
              </Link>
              <Link href="/studio/plan" className={item} onClick={() => setOpen(false)}>
                Plan and credits
              </Link>
              <Link href="/studio/keys" className={item} onClick={() => setOpen(false)}>
                API keys
              </Link>
              <Link href="/reset-password" className={item} onClick={() => setOpen(false)}>
                Change password
              </Link>
              {isAdmin && (
                <Link href="/studio/admin" className={item} onClick={() => setOpen(false)}>
                  Admin panel
                </Link>
              )}
              <button
                type="button"
                className={`${item} w-full text-left text-live`}
                onClick={async (e) => {
                  e.currentTarget.textContent = "Logging out...";
                  await createClient().auth.signOut();
                  router.push("/");
                  router.refresh();
                }}
              >
                Log out
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
