import { PageHeader } from "@/components/shared/page-header"
import { ClientsTable } from "@/components/clients/clients-table"
import { requirePermission } from "@/lib/auth/roles"
import { listClientes } from "./actions"

export default async function ClientsPage() {
  await requirePermission("clientes")
  const clientes = await listClientes()

  return (
    <div className="space-y-6">
      <PageHeader
        title="Clientes"
        description="Gestiona tu cartera y exporta a CSV cuando quieras."
      />
      <ClientsTable initialClientes={clientes} />
    </div>
  )
}
