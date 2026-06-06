import { PageHeader } from "@/components/shared/page-header"
import { InvoicesTable } from "@/components/invoices/invoices-table"
import { InvoicesSummary } from "@/components/invoices/invoices-summary"
import { requirePermission } from "@/lib/auth/roles"
import {
  getFacturasSummaryAction,
  listClientesForFacturaAction,
  listFacturasAction,
} from "./actions"

interface PageProps {
  searchParams: Promise<{ archived?: string }>
}

export default async function InvoicesPage({ searchParams }: PageProps) {
  await requirePermission("invoices")
  const sp = await searchParams
  const showArchived = sp.archived === "1"
  const [facturas, clientes, summary] = await Promise.all([
    listFacturasAction({ includeArchived: showArchived }),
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
      <InvoicesTable
        facturas={facturas}
        clientes={clientes}
        showArchived={showArchived}
      />
    </div>
  )
}
