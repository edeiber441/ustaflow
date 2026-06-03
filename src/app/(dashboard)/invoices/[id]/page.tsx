import { notFound } from "next/navigation"
import { PageHeader } from "@/components/shared/page-header"
import { InvoiceForm } from "@/components/invoices/invoice-form"
import {
  getFacturaConLineasAction,
  listClientesForFacturaAction,
} from "../actions"

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function EditInvoicePage({ params }: PageProps) {
  const { id } = await params
  const [factura, clientes] = await Promise.all([
    getFacturaConLineasAction(id),
    listClientesForFacturaAction(),
  ])
  if (!factura) notFound()

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Factura ${factura.numero}`}
        description="Edita los datos y líneas de la factura."
      />
      <InvoiceForm
        mode="edit"
        initialFactura={factura}
        clientes={clientes}
      />
    </div>
  )
}
