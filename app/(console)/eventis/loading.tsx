export default function EventisLoading() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading page">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div className="space-y-2">
          <div className="h-7 w-48 rounded-md bg-muted" />
          <div className="h-4 w-80 max-w-full rounded-md bg-muted/70" />
        </div>
        <div className="h-9 w-28 rounded-lg bg-muted" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="rounded-xl border border-border bg-card p-5 space-y-2.5"
          >
            <div className="h-3 w-24 rounded bg-muted/70" />
            <div className="h-6 w-20 rounded bg-muted" />
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <div className="h-4 w-36 rounded bg-muted" />
          <div className="h-8 w-44 rounded-lg bg-muted/70" />
        </div>
        <div className="divide-y divide-border/70">
          {Array.from({ length: 6 }).map((_, index) => (
            <div
              key={index}
              className="flex items-center justify-between gap-4 px-5 py-4"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="h-8 w-8 shrink-0 rounded-full bg-muted" />
                <div className="space-y-1.5 flex-1 max-w-xs">
                  <div className="h-3.5 w-40 rounded bg-muted" />
                  <div className="h-3 w-28 rounded bg-muted/60" />
                </div>
              </div>
              <div className="hidden sm:block h-3.5 w-24 rounded bg-muted/70" />
              <div className="h-3.5 w-16 rounded bg-muted/70" />
              <div className="h-8 w-16 rounded-lg bg-muted" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
