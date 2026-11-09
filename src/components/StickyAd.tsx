"use client";

import { useEffect, useState } from "react";
import AdBanner, { type AdItem } from "@/components/AdBanner";

// A small ad that stays in the corner while you scroll, on wide screens. It can be closed for the visit.
export default function StickyAd({ ads }: { ads: AdItem[] }) {
  const [closed, setClosed] = useState(true);
  useEffect(() => {
    try {
      setClosed(sessionStorage.getItem("autotube-sticky-ad") === "1");
    } catch {
      setClosed(false);
    }
  }, []);
  if (closed || ads.length === 0) return null;
  return (
    <div className="fixed bottom-4 right-4 z-40 hidden w-64 lg:block">
      <button
        aria-label="Close ad"
        onClick={() => {
          setClosed(true);
          try {
            sessionStorage.setItem("autotube-sticky-ad", "1");
          } catch {
            /* ignore */
          }
        }}
        className="absolute -right-2 -top-2 z-20 grid h-6 w-6 place-items-center rounded-full bg-ink text-xs font-bold text-paper shadow ring-1 ring-ink-line hover:bg-ink-raised"
      >
        ×
      </button>
      <AdBanner ads={ads} offset={3} />
    </div>
  );
}
