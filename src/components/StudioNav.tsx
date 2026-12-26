"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { createClient } from "@/lib/supabase/client";
import { useLock } from "@/components/LockPrompt";
import { unlockAudio } from "@/lib/sound";

type Tab = { href: string; label: string };

export default function StudioNav({ isAdmin, hidden = [], siteHidden = [] }: { isAdmin: boolean; hidden?: string[]; siteHidden?: string[] }) {
  const pathname = usePathname();
  const { ask } = useLock();
  // The tab you pressed lights up at once; the page behind it can take a moment to load.
  const [pending, setPending] = useState<string | null>(null);
  useEffect(() => setPending(null), [pathname]);
  const tabs: Tab[] = [
    { href: "/studio", label: "Studio" },
    { href: "/studio/channels", label: "Channels" },
    { href: "/studio/story", label: "Story" },
    { href: "/studio/character", label: "Character" },
    { href: "/studio/training", label: "Training" },
    { href: "/studio/library", label: "Library" },
    { href: "/studio/upload", label: "Upload" },
    { href: "/studio/keys", label: "API keys" },
    { href: "/studio/plan", label: "Plan" },
    { href: "/studio/settings", label: "Settings" },
    ...(isAdmin ? [{ href: "/studio/admin", label: "Admin" }] : []),
  ].filter((t) => !siteHidden.includes(t.href.split("/")[2] ?? ""));
  // Tabs the plan does not include stay visible with a chain; pressing one explains how to unlock it.
  const lockedTab = (t: Tab) => hidden.includes(t.href.split("/")[2] ?? "") && t.href !== "/studio/plan";

  const here = pending ?? pathname;
  const isActive = (href: string) => (href === "/studio" ? here === href : here.startsWith(href));

  return (
    <nav aria-label="Main" className="-mb-px flex gap-1 overflow-x-auto">
      {tabs.map((t) =>
        lockedTab(t) ? (
          <button
            key={t.href}
            type="button"
            onClick={() => {
              unlockAudio();
              ask({ id: t.href.split("/")[2] ?? t.label, label: t.label, kind: "tab" });
            }}
            className="relative flex items-center gap-1.5 whitespace-nowrap px-4 py-3 text-sm font-semibold text-mist/70 transition hover:text-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-tally"
            aria-label={`${t.label} is locked`}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="4" y="11" width="16" height="10" rx="2" />
              <path d="M8 11V8a4 4 0 0 1 8 0v3" />
            </svg>
            {t.label}
          </button>
        ) : (
        <Link
          key={t.href}
          href={t.href}
          onClick={() => setPending(t.href)}
          aria-current={isActive(t.href) ? "page" : undefined}
          className={`relative whitespace-nowrap px-4 py-3 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-tally ${
            isActive(t.href) ? "text-paper" : "text-mist hover:text-paper"
          }`}
        >
          {t.label}
          {isActive(t.href) && (
            <motion.span
              layoutId="studio-tab"
              className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-tally"
              transition={{ type: "spring", stiffness: 500, damping: 40 }}
            />
          )}
        </Link>
        ),
      )}
    </nav>
  );
}

export function SignOutButton() {
  const router = useRouter();
  const [out, setOut] = useState(false);
  return (
    <button
      disabled={out}
      className="text-sm text-mist transition hover:text-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-tally"
      onClick={async () => {
        setOut(true);
        await createClient().auth.signOut();
        router.push("/");
        router.refresh();
      }}
    >
      {out ? "Logging out..." : "Log out"}
    </button>
  );
}
