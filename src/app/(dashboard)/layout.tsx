import { Sidebar } from "@/components/layout/sidebar"
import { Header } from "@/components/layout/header"
import { MobileNavProvider } from "@/components/layout/mobile-nav-provider"
import { MembershipBanner } from "@/components/shared/membership-banner"
import { ReadOnlyBanner } from "@/components/shared/read-only-banner"
import { isAdmin } from "@/lib/auth/roles"
import { getCurrentProfile } from "@/lib/auth/membership-server"
import { getTenantMembershipState } from "@/lib/auth/membership-active"
import { getBrandStyle } from "@/lib/branding/server"
import { getVisibleNavItems } from "@/components/layout/nav-items"

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const [
    isAdminUser,
    profile,
    membership,
    brandStyle,
    navItems,
  ] = await Promise.all([
    isAdmin(),
    getCurrentProfile(),
    getTenantMembershipState(),
    getBrandStyle(),
    getVisibleNavItems(),
  ])

  const readOnly = !membership.active

  return (
    <MobileNavProvider items={navItems}>
      <div
        className="flex min-h-screen bg-muted/30"
        style={brandStyle}
        data-brand="applied"
      >
        <Sidebar />
        <div className="flex flex-1 flex-col">
          <Header />
          {!isAdminUser ? <MembershipBanner profile={profile} /> : null}
          {readOnly ? (
            <ReadOnlyBanner
              reason={
                "reason" in membership ? (membership.reason as string) : "inactive"
              }
            />
          ) : null}
          <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
        </div>
      </div>
    </MobileNavProvider>
  )
}
