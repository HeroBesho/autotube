"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { createClient } from "@/lib/supabase/client";

type Tab = { href: string; label: string };

export default function StudioNav({ isAdmin, hidden = [] }: { isAdmin: boolean; hidden?: string[] }) {
  const pathname = usePathname();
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
  ].filter((t) => !hidden.includes(t.href.split("/")[2] ?? ""));

  const isActive = (href: string) => (href === "/studio" ? pathname === href : pathname.startsWith(href));

  return (
    <nav aria-label="Main" className="-mb-px flex gap-1 overflow-x-auto">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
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
      ))}
    </nav>
  );
}

export function SignOutButton() {
  const router = useRouter();
  return (
    <button
      className="text-sm text-mist transition hover:text-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-tally"
      onClick={async () => {
        await createClient().auth.signOut();
        router.push("/");
        router.refresh();
      }}
    >
      Log out
    </button>
  );
}
