"use client";

import { useState } from "react";

// Plays a finished video right in the library, so nobody has to open YouTube to see it.
export default function WatchButton({ url }: { url: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="text-sm font-semibold text-tally underline underline-offset-2">
        Watch here
      </button>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Video player"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setOpen(false)}
        >
          <div className="relative max-h-full" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
            <video src={url} controls autoPlay playsInline className="max-h-[88vh] max-w-full rounded-xl bg-black" />
            <button onClick={() => setOpen(false)} className="btn-ghost mt-3 w-full">
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
}
