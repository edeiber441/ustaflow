import { SkeletonTable } from "@/components/shared/skeleton-table"

export default function Loading() {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-lg border bg-card p-4">
            <div className="h-3 w-20 animate-pulse rounded bg-muted" />
            <div className="mt-2 h-7 w-16 animate-pulse rounded bg-muted" />
          </div>
        ))}
      </div>
      <SkeletonTable rows={6} columns={4} />
    </div>
  )
}
