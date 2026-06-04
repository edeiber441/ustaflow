import { requirePermission } from "@/lib/auth/roles"
import { PageHeader } from "@/components/shared/page-header"
import { ServicesTable } from "@/components/services/services-table"
import { listServiciosAction } from "./actions"

export default async function ServicesPage() {
  await requirePermission("services")
  const servicios = await listServiciosAction()
  return (
    <div className="space-y-6">
      <PageHeader
        title="Servicios"
        description="Catálogo de servicios que ofreces: precio, duración y descripción."
      />
      <ServicesTable initialServicios={servicios} />
    </div>
  )
}
