import { AdminUsersTable } from "@/components/admin/admin-users-table"
import { AdminLayout } from "@/components/admin/admin-layout"
import { listUsersAction } from "@/app/(dashboard)/admin/actions"
import { getCurrentUser } from "@/lib/supabase/user"

export default async function AdminUsuariosPage() {
  const [users, currentUser] = await Promise.all([
    listUsersAction(),
    getCurrentUser(),
  ])

  return (
    <AdminLayout
      title="Usuarios"
      description="Crea, configura membresías y gestiona el acceso a la plataforma."
      activeTab="usuarios"
    >
      <AdminUsersTable users={users} currentUserId={currentUser?.id ?? ""} />
    </AdminLayout>
  )
}
