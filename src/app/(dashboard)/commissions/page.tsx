import { startOfMonth } from "date-fns"
import { PageHeader } from "@/components/shared/page-header"
import { ComissionsView } from "@/components/commissions/commissions-view"
import { requirePermission, isOwner } from "@/lib/auth/roles"
import { listComisionesAction } from "./actions"
import type { PeriodRange } from "@/components/shared/period-toolbar"

export default async function CommissionsPage() {
  await requirePermission("commissions")
  const owner = await isOwner()
  const from = startOfMonth(new Date())
  const to = new Date(from)
  to.setMonth(to.getMonth() + 1)
  const range: PeriodRange = { from, to, preset: "month", anchor: from }

  const summary = await listComisionesAction(
    from.toISOString().slice(0, 10),
    to.toISOString().slice(0, 10),
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title={owner ? "Comisiones" : "Mis comisiones"}
        description={
          owner
            ? "Comisiones generadas por todos los colaboradores. Filtra por periodo."
            : "Tu resumen de comisiones por servicios y productos vendidos."
        }
      />
      <ComissionsView
        initialRange={range}
        initialSummary={summary}
        isOwner={owner}
      />
    </div>
  )
}
