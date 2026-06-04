import { ArrowDownCircle, ArrowUpCircle, Wallet } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatCOP } from "@/lib/format"
import { cn } from "@/lib/utils"

interface FinanceSummaryProps {
  ingresos: number
  gastos: number
  balance: number
  /** Ingresos generados automáticamente desde facturas pagadas (ganancia neta). */
  gananciaNeta: number
  count: number
}

export function FinanceSummary({
  ingresos,
  gastos,
  balance,
  gananciaNeta,
  count,
}: FinanceSummaryProps) {
  const balancePositive = balance >= 0
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            Ganancia neta
          </CardTitle>
          <Wallet className="h-4 w-4 text-emerald-600" />
        </CardHeader>
        <CardContent>
          <p
            className={cn(
              "text-2xl font-semibold tabular-nums",
              gananciaNeta > 0 ? "text-emerald-600" : "text-foreground",
            )}
          >
            {formatCOP(gananciaNeta)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Generado por facturas pagadas
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            Ingresos
          </CardTitle>
          <ArrowUpCircle className="h-4 w-4 text-emerald-600" />
        </CardHeader>
        <CardContent>
          <p className="text-2xl font-semibold tabular-nums text-emerald-600">
            {formatCOP(ingresos)}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            Gastos
          </CardTitle>
          <ArrowDownCircle className="h-4 w-4 text-rose-600" />
        </CardHeader>
        <CardContent>
          <p className="text-2xl font-semibold tabular-nums text-rose-600">
            {formatCOP(gastos)}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            Balance
          </CardTitle>
          <Wallet
            className={cn(
              "h-4 w-4",
              balancePositive ? "text-emerald-600" : "text-rose-600"
            )}
          />
        </CardHeader>
        <CardContent>
          <p
            className={cn(
              "text-2xl font-semibold tabular-nums",
              balancePositive ? "text-emerald-600" : "text-rose-600"
            )}
          >
            {formatCOP(balance)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {count === 0
              ? "Sin movimientos en el mes"
              : `${count} movimiento${count === 1 ? "" : "s"} en el mes`}
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
