"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

export type AdItem = { id: string; title: string; image_url: string };

// A picture ad. With more than one ad they take turns. `offset` lets two banners show different ads.
export default function AdBanner({ ads, offset = 0 }: { ads: AdItem[]; offset?: number }) {
  const [i, setI] = useState(offset);

  useEffect(() => {
    if (ads.length < 2) return;
    const id = setInterval(() => setI((n) => n + 1), 8000);
    return () => clearInterval(id);
  }, [ads.length]);

  if (ads.length === 0) return null;
  const ad = ads[((i % ads.length) + ads.length) % ads.length];

  return (
    <aside aria-label="Advertisement" className="relative overflow-hidden rounded-xl border border-ink-line bg-ink-raised">
      <span className="absolute left-2 top-2 z-10 rounded bg-ink/80 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-mist">
        Ad
      </span>
      <AnimatePresence mode="wait" initial={false}>
        <motion.a
          key={ad.id}
          href={`/api/ads/click?id=${ad.id}`}
          target="_blank"
          rel="sponsored noopener noreferrer"
          className="block"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4 }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={ad.image_url} alt={ad.title} className="max-h-32 w-full object-cover sm:max-h-40" loading="lazy" />
        </motion.a>
      </AnimatePresence>
    </aside>
  );
}
