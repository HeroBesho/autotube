"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { createClient } from "@/lib/supabase/client";
import { useLock } from "@/components/LockPrompt";
import { tabId, visibleTabs, type StudioTab } from "@/lib/studio-tabs";

// The phone's menu: a bar at the bottom of the screen with the four most used tabs and a "More" sheet with the rest.
// Tabs a plan does not include stay in the list with a lock and explain how to unlock them, like on a computer.
const MAIN = ["", "story", "library", "keys"];

const ICONS: Record<string, string> = {
  "": "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  story: "M4 4h16v12H8l-4 4z",
  library: "M4 5h4v14H4zM10 5h4v14h-4zM16 6l4 1-3 12-4-1z",
  keys: "M14 7a4 4 0 1 1-3.5 6L3 20v-3l2-2h2v-2h2l1.5-1.5A4 4 0 0 1 14 7z",
  more: "M5 12h.01M12 12h.01M19 12h.01",
};

export default function MobileNav({ isAdmin, hidden = [], siteHidden = [] }: { isAdmin: boolean; hidden?: string[]; siteHidden?: string[] }) {
  const pathname = usePathname();
  const router = useRouter();
  const { ask } = useLock();
  const [more, setMore] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  useEffect(() => {
    setPending(null);
    setMore(false);
  }, [pathname]);

  const all = visibleTabs(isAdmin, siteHidden);
  const main = MAIN.map((id) => all.find((t) => tabId(t) === id)).filter((t): t is StudioTab => Boolean(t));
  const rest = all.filter((t) => !main.includes(t));
  const locked = (t: StudioTab) => hidden.includes(tabId(t)) && tabId(t) !== "plan";
  const here = pending ?? pathname;
  const active = (t: StudioTab) => (t.href === "/studio" ? here === t.href : here.startsWith(t.href));

  const pressLocked = (t: StudioTab) => {
    setMore(false);
    ask({ id: tabId(t) || t.label, label: t.label, kind: "tab" });
  };

  const barItem = "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-tally";

  return (
    <>
      <AnimatePresence>
        {more && (
          <motion.div className="fixed inset-0 z-40 bg-black/60 md:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMore(false)}>
            <motion.div
              role="dialog"
              aria-label="More"
              className="absolute inset-x-0 bottom-0 max-h-[80dvh] overflow-y-auto rounded-t-3xl border-t border-ink-line bg-ink-raised p-4 pb-24"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 36 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-ink-line" aria-hidden="true" />
              <ul className="grid grid-cols-2 gap-2">
                {rest.map((t) => (
                  <li key={t.href}>
                    {locked(t) ? (
                      <button type="button" onClick={() => pressLocked(t)} className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-ink-line px-4 text-left text-sm font-semibold text-mist/80">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <rect x="4" y="11" width="16" height="10" rx="2" />
                          <path d="M8 11V8a4 4 0 0 1 8 0v3" />
                        </svg>
                        {t.label}
                      </button>
                    ) : (
                      <Link
                        href={t.href}
                        onClick={() => setPending(t.href)}
                        className={`flex min-h-12 items-center rounded-xl border px-4 text-sm font-semibold ${active(t) ? "border-tally bg-tally/10 text-tally" : "border-ink-line text-paper"}`}
                      >
                        {t.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="mt-3 flex min-h-12 w-full items-center justify-center rounded-xl border border-ink-line text-sm font-semibold text-live"
                onClick={async (e) => {
                  e.currentTarget.textContent = "Logging out...";
                  await createClient().auth.signOut();
                  router.push("/");
                  router.refresh();
                }}
              >
                Log out
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <nav id="mobile-nav" aria-label="Menu" className="fixed inset-x-0 bottom-0 z-50 flex border-t border-ink-line bg-ink-raised/95 backdrop-blur md:hidden">
        {main.map((t) => {
          const id = tabId(t);
          const icon = ICONS[id] ?? ICONS.more;
          const body = (
            <>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={icon} />
              </svg>
              {t.label}
            </>
          );
          return locked(t) ? (
            <button key={t.href} type="button" className={`${barItem} text-mist/70`} onClick={() => pressLocked(t)} aria-label={`${t.label} is locked`}>
              {body}
            </button>
          ) : (
            <Link key={t.href} href={t.href} onClick={() => setPending(t.href)} aria-current={active(t) ? "page" : undefined} className={`${barItem} ${active(t) ? "text-tally" : "text-mist"}`}>
              {body}
            </Link>
          );
        })}
        <button type="button" className={`${barItem} ${more ? "text-tally" : "text-mist"}`} aria-expanded={more} onClick={() => setMore((v) => !v)}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
            <path d={ICONS.more} />
          </svg>
          More
        </button>
      </nav>
    </>
  );
}
