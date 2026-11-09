// Shown the moment a tab is clicked, while its data loads, so the studio never feels stuck.
export default function Loading() {
  return (
    <div className="max-w-5xl animate-pulse" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-56 rounded-lg bg-ink-raised" />
      <div className="mt-3 h-4 w-80 max-w-full rounded bg-ink-raised/70" />
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <div className="h-40 rounded-2xl bg-ink-raised" />
        <div className="h-40 rounded-2xl bg-ink-raised" />
        <div className="h-56 rounded-2xl bg-ink-raised sm:col-span-2" />
      </div>
    </div>
  );
}
