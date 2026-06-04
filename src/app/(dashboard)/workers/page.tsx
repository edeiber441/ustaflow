import { requirePermission } from "@/lib/auth/roles"
import { PageHeader } from "@/components/shared/page-header"
import { WorkersTable } from "@/components/workers/workers-table"
import { listTrabajadoresAction } from "./actions"

export default async function WorkersPage() {
  const session = await requirePermission("workers")
  const trabajadores = await listTrabajadoresAction()
  const canManageAccess =
    session.isSuperAdmin || session.role === "owner"
  return (
    <div className="space-y-6">
      <PageHeader
        title="Colaboradores"
        description="Personal con comisión: nombre, contacto y porcentaje sobre servicios."
      />
      <WorkersTable
        initialTrabajadores={trabajadores}
        canManageAccess={canManageAccess}
      />
    </div>
  )
}
