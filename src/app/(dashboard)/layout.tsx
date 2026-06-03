import { Sidebar } from "@/components/layout/sidebar"
import { Header } from "@/components/layout/header"
import { MembershipBanner } from "@/components/shared/membership-banner"
import { isAdmin } from "@/lib/auth/roles"
import { getCurrentProfile } from "@/lib/auth/membership-server"

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const [isAdminUser, profile] = await Promise.all([
    isAdmin(),
    getCurrentProfile(),
  ])

  return (
    <div className="flex min-h-screen bg-muted/30">
      <Sidebar />
      <div className="flex flex-1 flex-col">
        <Header />
        {!isAdminUser ? <MembershipBanner profile={profile} /> : null}
        <main className="flex-1 p-6 lg:p-8">{children}</main>
      </div>
    </div>
  )
}
