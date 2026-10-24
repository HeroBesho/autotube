"use client";

import { useRef, useState } from "react";
import Link from "next/link";

type Phase = "idle" | "starting" | "uploading" | "done";

export default function UploadForm({ connected }: { connected: boolean }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [privacy, setPrivacy] = useState("private");
  const [phase, setPhase] = useState<Phase>("idle");
  const [percent, setPercent] = useState(0);
  const [error, setError] = useState("");
  const [videoId, setVideoId] = useState<string | null>(null);

  function pick(f: File | null) {
    setFile(f);
    setError("");
    if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, "").slice(0, 100));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!file) return setError("Choose a video file first.");
    if (!title.trim()) return setError("Add a title.");
    if (!file.type.startsWith("video/")) return setError("That file is not a video.");

    setPhase("starting");
    const res = await fetch("/api/upload/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, description, privacy, size: file.size, mimeType: file.type }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setPhase("idle");
      return setError(data.error ?? "Could not start the upload.");
    }

    setPhase("uploading");
    setPercent(0);
    // The file goes straight from this browser to YouTube.
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", data.uploadUrl);
    xhr.setRequestHeader("Content-Type", file.type);
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) setPercent(Math.round((ev.loaded / ev.total) * 100));
    };
    xhr.onerror = () => {
      setPhase("idle");
      setError("The upload was interrupted. Check your connection and try again.");
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          setVideoId(JSON.parse(xhr.responseText).id ?? null);
        } catch {
          setVideoId(null);
        }
        setPercent(100);
        setPhase("done");
      } else {
        setPhase("idle");
        setError("YouTube did not accept the video. Try again, or use a common format like MP4.");
      }
    };
    xhr.send(file);
  }

  function reset() {
    setFile(null);
    setTitle("");
    setDescription("");
    setPhase("idle");
    setPercent(0);
    setVideoId(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  if (!connected) {
    return (
      <div className="panel p-6 text-sm">
        <p className="font-semibold text-tally">Connect your YouTube channel first</p>
        <p className="mt-1 text-paper/85">
          Uploads go to your own channel.{" "}
          <Link href="/studio/keys" className="font-semibold text-tally underline underline-offset-2">
            Connect it on the API keys tab
          </Link>
          .
        </p>
      </div>
    );
  }

  if (phase === "done") {
    return (
      <div className="panel p-6">
        <p className="font-display text-lg font-bold">Uploaded to YouTube</p>
        <p className="mt-1 text-sm text-mist">
          YouTube may take a few minutes to finish processing it. It was saved as <strong>{privacy}</strong>.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          {videoId && (
            <a href={`https://studio.youtube.com/video/${videoId}/edit`} target="_blank" rel="noreferrer" className="btn-tally">
              Open in YouTube Studio
            </a>
          )}
          <button onClick={reset} className="btn-ghost">
            Upload another
          </button>
        </div>
      </div>
    );
  }

  const busy = phase !== "idle";

  return (
    <form onSubmit={submit} className="panel space-y-5 p-6">
      <div>
        <label htmlFor="file" className="text-sm font-semibold">
          Video file
        </label>
        <input
          ref={fileRef}
          id="file"
          type="file"
          accept="video/*"
          disabled={busy}
          onChange={(e) => pick(e.target.files?.[0] ?? null)}
          className="field mt-1 w-full"
        />
        {file && <p className="mt-1 text-xs text-mist">{(file.size / 1024 / 1024).toFixed(1)} MB</p>}
      </div>

      <div>
        <label htmlFor="title" className="text-sm font-semibold">
          Title
        </label>
        <input id="title" value={title} maxLength={100} disabled={busy} onChange={(e) => setTitle(e.target.value)} className="field mt-1 w-full" />
      </div>

      <div>
        <label htmlFor="desc" className="text-sm font-semibold">
          Description
        </label>
        <textarea id="desc" rows={5} value={description} maxLength={5000} disabled={busy} onChange={(e) => setDescription(e.target.value)} className="field mt-1 w-full" />
      </div>

      <div>
        <label htmlFor="privacy" className="text-sm font-semibold">
          Visibility
        </label>
        <select id="privacy" value={privacy} disabled={busy} onChange={(e) => setPrivacy(e.target.value)} className="field mt-1 w-full max-w-xs">
          <option value="private">Private</option>
          <option value="unlisted">Unlisted</option>
          <option value="public">Public</option>
        </select>
        <p className="mt-1 text-xs text-mist">Until Google verifies this app, YouTube may force uploads to Private.</p>
      </div>

      {phase === "uploading" && (
        <div role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-2 overflow-hidden rounded-full bg-ink-line">
            <div className="h-full bg-tally transition-all" style={{ width: `${percent}%` }} />
          </div>
          <p className="mt-1 text-sm text-mist">Uploading... {percent}%. Keep this page open.</p>
        </div>
      )}

      <p role="alert" className="min-h-[1.25rem] text-sm text-live">
        {error}
      </p>

      <button type="submit" disabled={busy} className="btn-tally">
        {phase === "starting" ? "Starting..." : phase === "uploading" ? "Uploading..." : "Upload to YouTube"}
      </button>
    </form>
  );
}
