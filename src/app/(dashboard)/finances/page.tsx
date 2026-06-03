import { startOfMonth } from "date-fns"
import { PageHeader } from "@/components/shared/page-header"
import { FinanceView } from "@/components/finances/finance-view"
import {
  getMonthlyTrendAction,
  getMonthSummaryAction,
  listMovimientosAction,
} from "./actions"

export default async function FinancesPage() {
  const month = startOfMonth(new Date())
  const fromISO = month.toISOString().slice(0, 10)
  const to = new Date(month)
  to.setMonth(to.getMonth() + 1)
  const toISO = to.toISOString().slice(0, 10)

  const [movimientos, summary, trend] = await Promise.all([
    listMovimientosAction(fromISO, toISO),
    getMonthSummaryAction(fromISO, toISO),
    getMonthlyTrendAction(6),
  ])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Finanzas"
        description="Registra ingresos y gastos. Visualiza el balance del mes."
      />
      <FinanceView
        initialMonthISO={month.toISOString()}
        initialMovimientos={movimientos}
        initialSummary={summary}
        initialTrend={trend}
      />
    </div>
  )
}
