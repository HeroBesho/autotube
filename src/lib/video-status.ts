export const ACTIVE_STATUSES = ["queued", "writing", "safety", "rendering", "voicing", "uploading"] as const;

// Position of each status in the pipeline: write, safety check, render, voice, upload, live.
export const STAGE_INDEX: Record<string, number> = {
  queued: 0,
  writing: 1,
  safety: 2,
  rendering: 3,
  voicing: 4,
  uploading: 5,
  published: 6,
};

export const STATUS_LABELS: Record<string, { text: string; tone: string }> = {
  queued: { text: "Queued", tone: "bg-ink-line text-paper" },
  writing: { text: "Writing", tone: "bg-tally/15 text-tally" },
  safety: { text: "Safety check", tone: "bg-tally/15 text-tally" },
  rendering: { text: "Rendering", tone: "bg-tally/15 text-tally" },
  voicing: { text: "Voice / AI clips", tone: "bg-tally/15 text-tally" },
  uploading: { text: "Uploading", tone: "bg-tally/15 text-tally" },
  review: { text: "Waiting for your OK", tone: "bg-amber-400/15 text-amber-300" },
  published: { text: "Published", tone: "bg-emerald-400/15 text-emerald-300" },
  failed: { text: "Failed", tone: "bg-live/15 text-live" },
  blocked: { text: "Blocked by safety check", tone: "bg-live/15 text-live" },
};

export type VideoRow = {
  id: string;
  status: string;
  source: string;
  title: string | null;
  prompt: string | null;
  category: string | null;
  duration_sec: number;
  is_series: boolean;
  youtube_video_id: string | null;
  error: string | null;
  created_at: string;
  has_plan?: boolean;
  has_render?: boolean;
  watch_url?: string | null; // a temporary link to the finished video, for the library player
};
