interface SkeletonTableProps {
  rows?: number
  columns?: number
}

export function SkeletonTable({ rows = 6, columns = 4 }: SkeletonTableProps) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      className="space-y-3"
    >
      <div className="rounded-lg border bg-card">
        <div className="grid gap-4 border-b p-4" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
          {Array.from({ length: columns }).map((_, i) => (
            <div
              key={i}
              className="h-3 w-20 animate-pulse rounded bg-muted"
            />
          ))}
        </div>
        <div className="divide-y">
          {Array.from({ length: rows }).map((_, r) => (
            <div
              key={r}
              className="grid gap-4 p-4"
              style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: columns }).map((_, c) => (
                <div
                  key={c}
                  className="h-4 animate-pulse rounded bg-muted"
                  style={{ width: `${50 + ((r + c) % 4) * 12}%` }}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
