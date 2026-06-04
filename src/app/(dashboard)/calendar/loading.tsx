export default function Loading() {
  return (
    <div className="space-y-4" role="status" aria-busy="true" aria-live="polite">
      <div className="h-8 w-40 animate-pulse rounded bg-muted" />
      <div className="grid grid-cols-7 gap-2">
        {Array.from({ length: 7 }).map((_, i) => (
          <div
            key={i}
            className="h-8 animate-pulse rounded bg-muted"
          />
        ))}
      </div>
      <div className="grid grid-cols-7 gap-2">
        {Array.from({ length: 35 }).map((_, i) => (
          <div
            key={i}
            className="h-20 animate-pulse rounded bg-muted/60"
          />
        ))}
      </div>
    </div>
  )
}
