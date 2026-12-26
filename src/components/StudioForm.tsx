"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { createClient } from "@/lib/supabase/client";
import { CATEGORIES, DURATIONS, costFor } from "@/lib/credits";
import { burst } from "@/lib/burst";
import { playSound } from "@/lib/sound";
import { useLock } from "@/components/LockPrompt";
import { priceOf } from "@/lib/platform-registry";

type Result = { kind: "ok" | "error"; text: string } | null;

export default function StudioForm({
  userId,
  hiddenCategories = [],
  lockedCategories = [],
  prices = {},
}: {
  userId: string;
  hiddenCategories?: string[];
  lockedCategories?: string[];
  prices?: Record<string, number>;
}) {
  const router = useRouter();
  const { ask } = useLock();
  const [prompt, setPrompt] = useState("");
  const [category, setCategory] = useState("");
  const [duration, setDuration] = useState<number>(30);
  const [isSeries, setIsSeries] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<"quick" | "custom" | null>(null);
  const [result, setResult] = useState<Result>(null);

  async function send(body: Record<string, unknown>, which: "quick" | "custom", from?: HTMLElement) {
    setBusy(which);
    setResult(null);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not start the video.");
      setResult({ kind: "ok", text: `Queued for ${data.cost} credits.` });
      playSound("generate");
      setTimeout(() => playSound("credit"), 380);
      if (from) burst(from);
      if (which === "custom") {
        setPrompt("");
        setFile(null);
      }
      router.refresh();
    } catch (e) {
      setResult({ kind: "error", text: e instanceof Error ? e.message : "Something went wrong." });
    } finally {
      setBusy(null);
    }
  }

  async function submitCustom(e: React.FormEvent) {
    e.preventDefault();
    let thumbnailUrl: string | undefined;

    if (file) {
      if (!file.type.startsWith("image/") || file.size > 4 * 1024 * 1024) {
        setResult({ kind: "error", text: "The thumbnail must be an image under 4 MB." });
        return;
      }
      const supabase = createClient();
      const ext = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
      const path = `${userId}/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("thumbnails").upload(path, file, { contentType: file.type });
      if (error) {
        setResult({ kind: "error", text: "The thumbnail could not be uploaded. Try a different image." });
        return;
      }
      thumbnailUrl = supabase.storage.from("thumbnails").getPublicUrl(path).data.publicUrl;
    }

    await send(
      {
        prompt: prompt.trim() || undefined,
        category: category || undefined,
        duration,
        isSeries,
        thumbnailUrl,
      },
      "custom",
      document.getElementById("create-btn") ?? undefined
    );
  }

  return (
    <div className="space-y-6">
      <section className="panel p-6">
        <h2 className="font-display text-2xl font-bold tracking-tight">Make a video now</h2>
        <p className="mt-1 max-w-[52ch] text-sm text-mist">
          The site picks the idea, category and length, writes the script, renders it, checks it and publishes it.
        </p>
        <button
          onClick={(e) => send({}, "quick", e.currentTarget)}
          disabled={busy !== null}
          className="btn-tally btn-sheen mt-5 px-6 py-3 text-base"
        >
          {busy === "quick" ? "Starting..." : "Generate a video"}
        </button>
      </section>

      <form onSubmit={submitCustom} className="panel space-y-5 p-6">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight">Or choose the details</h2>
          <p className="mt-1 text-sm text-mist">Every field is optional. Anything you skip is chosen for you.</p>
        </div>

        <div>
          <label htmlFor="prompt" className="mb-1.5 block text-sm font-medium">
            Idea
          </label>
          <textarea
            id="prompt"
            rows={3}
            maxLength={600}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="field resize-none"
            placeholder="For example: three myths about speedrunning, told like a nature documentary"
          />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="category" className="mb-1.5 block text-sm font-medium">
              Category
            </label>
            <select
              id="category"
              value={category}
              onChange={(e) => {
                const v = e.target.value;
                if (lockedCategories.includes(v)) {
                  setCategory("");
                  ask({ id: v, label: v, kind: "category" });
                  return;
                }
                setCategory(v);
              }}
              className="field"
            >
              <option value="">Choose for me</option>
              {CATEGORIES.filter((c) => !hiddenCategories.includes(c)).map((c) => (
                <option key={c} value={c}>
                  {lockedCategories.includes(c) ? `🔒 ${c} (locked)` : c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="thumb" className="mb-1.5 block text-sm font-medium">
              Thumbnail
            </label>
            <input
              id="thumb"
              type="file"
              accept="image/*"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="field file:mr-3 file:rounded-md file:border-0 file:bg-ink-line file:px-3 file:py-1 file:text-sm file:font-medium file:text-paper"
            />
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Length</legend>
            <div className="flex gap-2">
              {DURATIONS.map((d) => (
                <label key={d} className="flex-1 cursor-pointer">
                  <input
                    type="radio"
                    name="duration"
                    className="peer sr-only"
                    checked={duration === d}
                    onChange={() => setDuration(d)}
                  />
                  <span className="block rounded-lg border border-ink-line px-3 py-2 text-center text-sm transition peer-checked:border-tally peer-checked:bg-tally/10 peer-checked:text-tally peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-tally">
                    {d}s
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Format</legend>
            <div className="flex gap-2">
              {[
                { v: false, label: "Single video" },
                { v: true, label: "Series" },
              ].map((o) => (
                <label key={o.label} className="flex-1 cursor-pointer">
                  <input
                    type="radio"
                    name="format"
                    className="peer sr-only"
                    checked={isSeries === o.v}
                    onChange={() => setIsSeries(o.v)}
                  />
                  <span className="block rounded-lg border border-ink-line px-3 py-2 text-center text-sm transition peer-checked:border-tally peer-checked:bg-tally/10 peer-checked:text-tally peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-tally">
                    {o.label}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <button id="create-btn" type="submit" disabled={busy !== null} className="btn-ghost">
            {busy === "custom" ? "Starting..." : `Create video (${costFor(duration, priceOf(prices, category || null))} credits)`}
          </button>
          <AnimatePresence mode="wait">
            {result && (
              <motion.p
                key={result.text}
                role="status"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className={`text-sm ${result.kind === "ok" ? "text-tally" : "text-live"}`}
              >
                {result.text}{" "}
                {result.kind === "ok" && (
                  <Link href="/studio/library" className="underline underline-offset-2">
                    Watch progress
                  </Link>
                )}
              </motion.p>
            )}
          </AnimatePresence>
        </div>
      </form>
    </div>
  );
}
