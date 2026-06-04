import { PageHeader } from "@/components/shared/page-header"
import { InvoiceForm } from "@/components/invoices/invoice-form"
import { requirePermission, isOwner } from "@/lib/auth/roles"
import { listProductosAction } from "../../inventory/actions"
import { listServiciosAction } from "../../services/actions"
import { listTrabajadoresAction } from "../../workers/actions"
import { listClientesForFacturaAction } from "../actions"

export default async function NewInvoicePage() {
  await requirePermission("invoices")
  const [clientes, productos, servicios, trabajadores] = await Promise.all([
    listClientesForFacturaAction(),
    listProductosAction(),
    listServiciosAction(),
    listTrabajadoresAction(),
  ])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Nueva factura"
        description="Crea una factura con sus líneas de detalle."
      />
      <InvoiceForm
        mode="create"
        clientes={clientes}
        productos={productos}
        servicios={servicios}
        trabajadores={trabajadores}
        canChangeStatus={await isOwner()}
      />
    </div>
  )
}
