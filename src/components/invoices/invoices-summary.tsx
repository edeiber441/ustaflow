import { CircleDollarSign, CheckCircle2, AlertOctagon, FileText } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatCOP } from "@/lib/format"
import type { FacturasSummary } from "@/app/(dashboard)/invoices/actions"

export function InvoicesSummary({ summary }: { summary: FacturasSummary }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            Total emitido
          </CardTitle>
          <FileText className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <p className="text-2xl font-semibold tabular-nums">
            {formatCOP(summary.totalEmitido)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Pendiente de pago
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            Total pagado
          </CardTitle>
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
        </CardHeader>
        <CardContent>
          <p className="text-2xl font-semibold tabular-nums text-emerald-600">
            {formatCOP(summary.totalPagado)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Cobrado efectivamente
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            No pagado
          </CardTitle>
          <AlertOctagon className="h-4 w-4 text-rose-600" />
        </CardHeader>
        <CardContent>
          <p className="text-2xl font-semibold tabular-nums text-rose-600">
            {formatCOP(summary.totalNoPagado)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Requieren seguimiento
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            Facturas
          </CardTitle>
          <CircleDollarSign className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <p className="text-2xl font-semibold tabular-nums">{summary.count}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Creadas en total
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
