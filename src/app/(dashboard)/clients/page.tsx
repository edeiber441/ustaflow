import { PageHeader } from "@/components/shared/page-header"
import { ClientsTable } from "@/components/clients/clients-table"
import { isOwner, requirePermission } from "@/lib/auth/roles"
import { listClientes } from "./actions"

interface PageProps {
  searchParams: Promise<{ archived?: string }>
}

export default async function ClientsPage({ searchParams }: PageProps) {
  await requirePermission("clientes")
  const sp = await searchParams
  const showArchived = sp.archived === "1"
  const [clientes, canDelete] = await Promise.all([
    listClientes({ includeArchived: showArchived }),
    isOwner(),
  ])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Clientes"
        description="Gestiona tu cartera y exporta a CSV cuando quieras."
      />
      <ClientsTable
        initialClientes={clientes}
        showArchived={showArchived}
        canDelete={canDelete}
      />
    </div>
  )
}
