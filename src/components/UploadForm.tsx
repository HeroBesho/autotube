"use client";

import { useEffect, useRef, useState } from "react";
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
  const [topic, setTopic] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiNote, setAiNote] = useState("");
  const [thumbOn, setThumbOn] = useState(false);
  const [thumbText, setThumbText] = useState("");
  const [frame, setFrame] = useState(0.1);
  const [thumbNote, setThumbNote] = useState("");
  const [customImg, setCustomImg] = useState<HTMLImageElement | null>(null);
  const videoEl = useRef<HTMLVideoElement>(null);
  const canvasEl = useRef<HTMLCanvasElement>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!file) return setVideoUrl(null);
    const u = URL.createObjectURL(file);
    setVideoUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  // Draws the chosen frame (or an uploaded picture) with the text on top, 1280x720.
  function draw() {
    const c = canvasEl.current;
    if (!c) return;
    const g = c.getContext("2d");
    if (!g) return;
    c.width = 1280;
    c.height = 720;
    g.fillStyle = "#120808";
    g.fillRect(0, 0, 1280, 720);
    const src: CanvasImageSource | null = customImg ?? (videoEl.current && videoEl.current.readyState >= 2 ? videoEl.current : null);
    if (src) {
      const w = customImg ? customImg.naturalWidth : videoEl.current!.videoWidth;
      const h = customImg ? customImg.naturalHeight : videoEl.current!.videoHeight;
      if (w && h) {
        const k = Math.max(1280 / w, 720 / h);
        g.drawImage(src, (1280 - w * k) / 2, (720 - h * k) / 2, w * k, h * k);
      }
    }
    const t = thumbText.trim().toUpperCase();
    if (t) {
      const grad = g.createLinearGradient(0, 380, 0, 720);
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(1, "rgba(0,0,0,0.75)");
      g.fillStyle = grad;
      g.fillRect(0, 380, 1280, 340);
      let size = 140;
      g.font = `900 ${size}px system-ui, Arial, sans-serif`;
      while (g.measureText(t).width > 1180 && size > 40) {
        size -= 6;
        g.font = `900 ${size}px system-ui, Arial, sans-serif`;
      }
      g.textAlign = "center";
      g.textBaseline = "alphabetic";
      g.lineWidth = Math.max(8, size / 9);
      g.lineJoin = "round";
      g.strokeStyle = "#000";
      g.strokeText(t, 640, 660);
      g.fillStyle = "#ffd400";
      g.fillText(t, 640, 660);
    }
  }

  useEffect(() => {
    if (thumbOn) draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thumbOn, thumbText, customImg, videoUrl]);

  function seek(v: number) {
    setFrame(v);
    setCustomImg(null);
    const el = videoEl.current;
    if (el && el.duration && isFinite(el.duration)) el.currentTime = Math.min(el.duration - 0.05, v * el.duration);
  }

  function pickImage(f: File | null) {
    if (!f) return;
    const img = new Image();
    img.onload = () => setCustomImg(img);
    img.src = URL.createObjectURL(f);
  }

  async function writeWithAi() {
    setAiNote("");
    if (topic.trim().length < 3) return setAiNote("Say a few words about the video first.");
    setAiBusy(true);
    try {
      const res = await fetch("/api/upload/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, title }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAiNote(d.error ?? "The AI could not write it. Try again.");
      } else {
        setTitle(d.title ?? title);
        setDescription(d.description ?? description);
        setTags(Array.isArray(d.tags) ? d.tags : []);
        if (d.thumbText) setThumbText(d.thumbText);
        setAiNote("Done. Edit anything you like before uploading.");
      }
    } catch {
      setAiNote("The AI could not be reached. Try again.");
    }
    setAiBusy(false);
  }

  async function sendThumbnail(id: string) {
    const c = canvasEl.current;
    if (!c) return;
    draw();
    const blob: Blob | null = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.9));
    if (!blob) return setThumbNote("The thumbnail could not be made.");
    const form = new FormData();
    form.append("videoId", id);
    form.append("image", blob, "thumbnail.jpg");
    const res = await fetch("/api/upload/thumbnail", { method: "POST", body: form }).catch(() => null);
    const d = res ? await res.json().catch(() => ({})) : {};
    setThumbNote(res?.ok ? "Thumbnail set." : d.error ?? "The thumbnail could not be sent.");
  }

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
      body: JSON.stringify({ title, description, privacy, tags, size: file.size, mimeType: file.type }),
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
        let id: string | null = null;
        try {
          id = JSON.parse(xhr.responseText).id ?? null;
        } catch {
          id = null;
        }
        setVideoId(id);
        if (id && thumbOn) void sendThumbnail(id);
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
    setTags([]);
    setTopic("");
    setAiNote("");
    setThumbNote("");
    setThumbText("");
    setThumbOn(false);
    setCustomImg(null);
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
        {thumbNote && <p className="mt-2 text-sm text-paper/85">{thumbNote}</p>}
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

      <div className="rounded-xl border border-ink-line p-4">
        <p className="text-sm font-semibold">Let AI write it</p>
        <p className="mt-1 text-xs text-mist">Say what the video is about. The AI writes the title, description, tags and thumbnail text using your own script writer key.</p>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input value={topic} maxLength={500} disabled={busy || aiBusy} onChange={(e) => setTopic(e.target.value)} placeholder="Example: my best clutch in Valorant ranked" className="field w-full" />
          <button type="button" onClick={writeWithAi} disabled={busy || aiBusy} className="btn-tally shrink-0">
            {aiBusy ? "Writing..." : "Write with AI"}
          </button>
        </div>
        {aiNote && <p className="mt-2 text-xs text-paper/85">{aiNote}</p>}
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

      <div className="rounded-xl border border-ink-line p-4">
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={thumbOn} disabled={busy} onChange={(e) => setThumbOn(e.target.checked)} />
          Make a thumbnail
        </label>
        <p className="mt-1 text-xs text-mist">Pick a frame from your video or use your own picture, and add short text. Custom thumbnails need a verified YouTube channel.</p>
        {videoUrl && <video ref={videoEl} src={videoUrl} muted preload="auto" className="hidden" onLoadedData={() => seek(frame)} onSeeked={draw} />}
        {thumbOn && (
          <div className="mt-3 space-y-3">
            <canvas ref={canvasEl} className="w-full max-w-md rounded-lg border border-ink-line" />
            {file && (
              <div>
                <label htmlFor="frame" className="text-xs font-semibold">Frame</label>
                <input id="frame" type="range" min={0} max={1} step={0.01} value={frame} disabled={busy} onChange={(e) => seek(Number(e.target.value))} className="w-full max-w-md" />
              </div>
            )}
            <input value={thumbText} maxLength={40} disabled={busy} onChange={(e) => setThumbText(e.target.value)} placeholder="Thumbnail text (2 to 4 words)" className="field w-full max-w-md" />
            <div>
              <label htmlFor="img" className="text-xs font-semibold">Or use your own picture</label>
              <input id="img" type="file" accept="image/*" disabled={busy} onChange={(e) => pickImage(e.target.files?.[0] ?? null)} className="field mt-1 w-full max-w-md" />
            </div>
          </div>
        )}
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
