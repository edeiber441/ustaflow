import "server-only"
import { NotificationBell } from "@/components/notifications/notification-bell"
import { listNotificationsAction } from "@/app/(dashboard)/notifications/actions"
import { getCurrentTenant } from "@/lib/auth/membership-server"
import { getBranding } from "@/lib/branding/server"

/**
 * Server component: lee notificaciones + branding del tenant actual y
 * pasa los datos al client component `NotificationBell`.
 *
 * Se monta en el Header. NO usamos streaming / Suspense aquí — el
 * Header es server-render síncrono (no hay SLO de < 200ms). El dropdown
 * se muestra con un bell vacía si falla la query (no bloquea la página).
 */
export async function NotificationBellServer() {
  const [result, tenant, branding] = await Promise.all([
    listNotificationsAction({ limit: 30 }),
    getCurrentTenant(),
    getBranding(),
  ])

  if (!result.ok) {
    // Si falla, renderizamos el bell sin badge (el server loguea
    // con el `console.error` ya presente en la action).
    return (
      <NotificationBell
        initialItems={[]}
        initialUnreadCount={0}
        ownerWhatsapp={branding.whatsappNumber}
        businessName={branding.businessName ?? tenant?.business_name ?? null}
      />
    )
  }

  return (
    <NotificationBell
      initialItems={result.items}
      initialUnreadCount={result.unreadCount}
      ownerWhatsapp={branding.whatsappNumber}
      businessName={branding.businessName ?? tenant?.business_name ?? null}
    />
  )
}
