"use client";

import { useEffect } from "react";

// Gives every button on the site an instant visual answer the moment it is pressed, before anything has loaded.
// It only adds a short CSS pulse (see .tapped in globals.css). What the button then does is up to the button.
export default function TapFeedback() {
  useEffect(() => {
    const SEL = "button, [role='button'], [role='switch'], [role='menuitem'], a.btn-tally, a.btn-ghost, summary";
    function tap(e: Event) {
      const t = e.target;
      if (!(t instanceof Element)) return;
      const el = t.closest<HTMLElement>(SEL);
      if (!el || (el as HTMLButtonElement).disabled || el.getAttribute("aria-disabled") === "true") return;
      el.classList.remove("tapped");
      void el.offsetWidth; // restart the animation when pressed again quickly
      el.classList.add("tapped");
      window.setTimeout(() => el.classList.remove("tapped"), 520);
    }
    // pointerdown fires before click and before the finger is lifted, so the answer is immediate on touch screens too
    document.addEventListener("pointerdown", tap, true);
    return () => document.removeEventListener("pointerdown", tap, true);
  }, []);
  return null;
}
