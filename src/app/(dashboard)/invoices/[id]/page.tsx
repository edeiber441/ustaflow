import { notFound } from "next/navigation"
import { PageHeader } from "@/components/shared/page-header"
import { InvoiceForm } from "@/components/invoices/invoice-form"
import { DianActions } from "@/components/invoices/dian-actions"
import { requirePermission, isOwner } from "@/lib/auth/roles"
import { listProductosAction } from "../../inventory/actions"
import { listServiciosAction } from "../../services/actions"
import { listTrabajadoresAction } from "../../workers/actions"
import {
  getFacturaConLineasAction,
  listClientesForFacturaAction,
} from "../actions"

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function EditInvoicePage({ params }: PageProps) {
  await requirePermission("invoices")
  const { id } = await params
  const [factura, clientes, productos, servicios, trabajadores, owner] =
    await Promise.all([
      getFacturaConLineasAction(id),
      listClientesForFacturaAction(),
      listProductosAction(),
      listServiciosAction(),
      listTrabajadoresAction(),
      isOwner(),
    ])
  if (!factura) notFound()

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Factura ${factura.numero}`}
        description="Edita los datos y líneas de la factura."
      />
      <DianActions
        dianStatus={factura.dian_status}
        dianPdfUrl={factura.dian_pdf_url}
        dianCufe={factura.dian_cufe}
        dianExcluded={factura.dian_excluded}
        canEmit={owner && factura.estado === "pagada"}
        facturaId={factura.id}
      />
      <InvoiceForm
        mode="edit"
        initialFactura={factura}
        clientes={clientes}
        productos={productos}
        servicios={servicios}
        trabajadores={trabajadores}
        canChangeStatus={owner}
      />
    </div>
  )
}
