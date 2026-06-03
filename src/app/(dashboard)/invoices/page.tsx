import { PageHeader } from "@/components/shared/page-header"
import { InvoicesTable } from "@/components/invoices/invoices-table"
import { InvoicesSummary } from "@/components/invoices/invoices-summary"
import {
  getFacturasSummaryAction,
  listClientesForFacturaAction,
  listFacturasAction,
} from "./actions"

export default async function InvoicesPage() {
  const [facturas, clientes, summary] = await Promise.all([
    listFacturasAction(),
    listClientesForFacturaAction(),
    getFacturasSummaryAction(),
  ])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Facturas"
        description="Crea, gestiona y da seguimiento a tus facturas."
      />
      <InvoicesSummary summary={summary} />
      <InvoicesTable facturas={facturas} clientes={clientes} />
    </div>
  )
}
