"use client";

import { useEffect, useRef } from "react";

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

// One Google AdSense unit. Google chooses the ad. The AdSense script is loaded once in the studio layout.
export default function AdSenseUnit({ client, slot }: { client: string; slot: string }) {
  const pushed = useRef(false);

  useEffect(() => {
    if (pushed.current) return;
    pushed.current = true;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      /* AdSense may be blocked by the browser; nothing to show then */
    }
  }, []);

  return (
    <aside aria-label="Advertisement" className="overflow-hidden rounded-xl border border-ink-line bg-ink-raised/60 px-2 py-2">
      <p className="px-1 pb-1 text-[10px] font-semibold uppercase tracking-wide text-mist">Ad</p>
      <ins
        className="adsbygoogle"
        style={{ display: "block", minHeight: 90 }}
        data-ad-client={client}
        data-ad-slot={slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  );
}
