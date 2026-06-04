import { SkeletonTable } from "@/components/shared/skeleton-table"

export default function Loading() {
  return <SkeletonTable rows={6} columns={4} />
}
