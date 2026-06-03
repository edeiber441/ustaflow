import { PageHeader } from "@/components/shared/page-header"
import { AdminUsersTable } from "@/components/admin/admin-users-table"
import { listUsersAction } from "@/app/(dashboard)/admin/actions"
import { getCurrentUser } from "@/lib/supabase/user"

export default async function AdminUsuariosPage() {
  const [users, currentUser] = await Promise.all([
    listUsersAction(),
    getCurrentUser(),
  ])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Clientes"
        description="Crea, configura membresías y gestiona el acceso a la plataforma."
      />
      <AdminUsersTable users={users} currentUserId={currentUser?.id ?? ""} />
    </div>
  )
}
