import { PageHeader } from "@/components/shared/page-header"
import { InvoiceForm } from "@/components/invoices/invoice-form"
import { listClientesForFacturaAction } from "../actions"

export default async function NewInvoicePage() {
  const clientes = await listClientesForFacturaAction()

  return (
    <div className="space-y-6">
      <PageHeader
        title="Nueva factura"
        description="Crea una factura con sus líneas de detalle."
      />
      <InvoiceForm mode="create" clientes={clientes} />
    </div>
  )
}
