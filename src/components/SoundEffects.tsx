"use client";

import { useEffect } from "react";
import { playSound, unlockAudio, type SoundName } from "@/lib/sound";

// Sound for the whole site, in one place. It only listens: presses, tabs, ticks, windows opening and closing, and the green and red
// messages that appear after an action. Every sound obeys the sound settings (on/off and volume) and the browser's autoplay rules.
export default function SoundEffects() {
  useEffect(() => {
    let lastAt = 0;
    const play = (n: SoundName, gap = 60) => {
      const now = Date.now();
      if (now - lastAt < gap) return;
      lastAt = now;
      playSound(n);
    };

    const onDown = (e: PointerEvent) => {
      unlockAudio();
      if (e.button > 0) return;
      const el = (e.target as Element | null)?.closest<HTMLElement>("button,a[href],summary,[role=button],[role=tab],[role=switch],label,input[type=checkbox],input[type=radio]");
      if (!el || el.closest("[data-nosound],.lock-veil")) return;
      if ((el as HTMLButtonElement).disabled || el.getAttribute("aria-disabled") === "true") return;
      if (el.closest("nav,[role=tablist]")) return play("tab");
      if (el.matches("label,input[type=checkbox],input[type=radio],[role=switch]")) {
        if (el.matches("label") && !el.querySelector("input[type=checkbox],input[type=radio]")) return;
        return play("select");
      }
      if (el.getAttribute("aria-label")?.toLowerCase().includes("lock")) return;
      play("click");
    };

    // The last text each message showed, so only a NEW message makes a sound.
    const seen = new WeakMap<Element, string>();
    const judge = (el: Element) => {
      const text = (el.textContent ?? "").trim();
      if (!text || seen.get(el) === text) return;
      seen.set(el, text);
      if (/^\+\d+ credits/.test(text) || /^saving|^checking|loading|\.\.\.$/i.test(text)) return; // the claim button plays its own sound; "Saving..." is not a result
      const cls = el.className?.toString() ?? "";
      if (cls.includes("text-live")) play("error", 250);
      else if (/^queued for \d+ credits/i.test(text)) return; // the forms play the "generate" sound
      else if (cls.includes("text-tally") || cls.includes("text-emerald")) play("success", 250);
    };

    let openState = false;
    const watch = (nodes: NodeList | Node[], added: boolean) => {
      for (const n of Array.from(nodes)) {
        if (!(n instanceof Element)) continue;
        const dlg = n.matches("[role=dialog]") ? n : n.querySelector("[role=dialog]");
        if (dlg && !dlg.matches("[aria-label=Welcome]")) {
          if (added !== openState) {
            openState = added;
            play(added ? "open" : "close", 120);
          }
          if (!added) openState = false;
        }
        if (added) {
          const st = n.matches("[role=status]") ? n : n.querySelector("[role=status]");
          if (st) judge(st);
        }
      }
    };

    const mo = new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === "childList") {
          watch(m.addedNodes, true);
          watch(m.removedNodes, false);
          const st = (m.target as Element).closest?.("[role=status]");
          if (st) judge(st);
        } else {
          const st = (m.target.parentElement ?? null)?.closest("[role=status]");
          if (st) judge(st);
        }
      }
    });
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
    document.addEventListener("pointerdown", onDown, { passive: true });
    return () => {
      mo.disconnect();
      document.removeEventListener("pointerdown", onDown);
    };
  }, []);
  return null;
}
