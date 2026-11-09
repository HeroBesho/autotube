"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

// If the browser still holds a sign-in, go straight to the dashboard instead of showing the sign-up page.
export default function AutoEnter() {
  const router = useRouter();
  useEffect(() => {
    let live = true;
    createClient()
      .auth.getSession()
      .then(({ data }) => {
        if (live && data.session) router.replace("/studio");
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [router]);
  return null;
}
