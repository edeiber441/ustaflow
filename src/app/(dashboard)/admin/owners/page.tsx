import { AdminLayout } from "@/components/admin/admin-layout"
import { listTenantsAction } from "@/app/(dashboard)/admin/actions"
import { OwnersGrid } from "@/components/admin/owners-grid"

export const metadata = {
  title: "Negocios · Admin · UstaFlow",
}

export default async function AdminOwnersPage() {
  const tenants = await listTenantsAction()

  return (
    <AdminLayout
      title="Negocios"
      description="Todos los negocios dados de alta en la plataforma. Entra a cada uno para ver su equipo de colaboradores."
      activeTab="owners"
    >
      <OwnersGrid tenants={tenants} />
    </AdminLayout>
  )
}
