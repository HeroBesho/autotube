"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Re-fetches the page data every few seconds while something is still being made.
export default function AutoRefresh({ active, seconds = 6 }: { active: boolean; seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => router.refresh(), seconds * 1000);
    return () => clearInterval(id);
  }, [active, seconds, router]);
  return null;
}
