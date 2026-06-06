import { format, startOfMonth } from "date-fns"
import { Lock } from "lucide-react"
import { PageHeader } from "@/components/shared/page-header"
import { FinanceView } from "@/components/finances/finance-view"
import { getSession, isOwner } from "@/lib/auth/roles"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import type { PeriodRange } from "@/components/shared/period-toolbar"
import { listProductosAction } from "../inventory/actions"
import {
  getMonthlyTrendAction,
  getMonthSummaryAction,
  listMovimientosAction,
} from "./actions"

export default async function FinancesPage() {
  const session = await getSession()
  // Bloqueo duro: Workers NO pueden entrar a Finanzas. Mostramos un panel
  // limpio en lugar de un error de servidor. La RLS en la DB ya impide
  // que un Worker lea/escriba en la tabla.
  if (!session || !(await isOwner())) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Finanzas"
          description="Solo el propietario del negocio puede ver las finanzas."
        />
        <Card className="border-dashed bg-muted/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Lock className="h-4 w-4" />
              Acceso restringido
            </CardTitle>
            <CardDescription>
              Esta sección muestra los ingresos, gastos y la ganancia neta real
              del negocio. Está reservada al propietario.
            </CardDescription>
          </CardHeader>
          <CardContent />
        </Card>
      </div>
    )
  }

  const from = startOfMonth(new Date())
  const to = new Date(from)
  to.setMonth(to.getMonth() + 1)
  const range: PeriodRange = { from, to, preset: "month", anchor: from }

  // FIX: usar fecha en zona LOCAL (date-fns format), no toISOString() (UTC).
  // En UTC-5 (Colombia), toISOString() corre el rango un día y los
  // movimientos del día 1 / último día caían en el mes equivocado.
  const fromISO = format(from, "yyyy-MM-dd")
  const toISO = format(to, "yyyy-MM-dd")

  const [movimientos, summary, trend, productos] = await Promise.all([
    listMovimientosAction(fromISO, toISO),
    getMonthSummaryAction(fromISO, toISO),
    getMonthlyTrendAction(6),
    listProductosAction(),
  ])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Finanzas"
        description="Ingresos, gastos y ganancia neta. Los ingresos se generan automáticamente al cobrar facturas."
      />
      <FinanceView
        initialRange={range}
        initialMovimientos={movimientos}
        initialSummary={summary}
        initialTrend={trend}
        initialProductos={productos}
      />
    </div>
  )
}
