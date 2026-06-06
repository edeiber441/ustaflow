import { startOfWeek, addDays } from "date-fns"
import { headers } from "next/headers"

import { PageHeader } from "@/components/shared/page-header"
import { CalendarView } from "@/components/calendar/calendar-view"
import { requirePermission } from "@/lib/auth/roles"
import { createAdminClient } from "@/lib/supabase/admin"
import { getCurrentTenant } from "@/lib/auth/membership-server"
import {
  listCitasAction,
  listClientesForSelectAction,
  listServiciosForSelectAction,
  listTrabajadoresFullAction,
} from "./actions"

export default async function CalendarPage() {
  await requirePermission("calendar")
  const tenant = await getCurrentTenant()
  const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 })
  const weekEnd = addDays(weekStart, 7)
  const [citas, clientes, servicios, trabajadores, bookingTokenRow] =
    await Promise.all([
      listCitasAction(weekStart.toISOString(), weekEnd.toISOString()),
      listClientesForSelectAction(),
      listServiciosForSelectAction(),
      listTrabajadoresFullAction(),
      // Lee el token del tenant (server-side, bypasea RLS por si el
      // profile.tenant_id no se sincronizó post-fix 025). Si el tenant
      // no tiene token, queda null y el button lo genera on-the-fly al
      // primer click.
      tenant
        ? createAdminClient()
            .from("tenants")
            .select("public_booking_token")
            .eq("id", tenant.id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ])

  const bookingToken = bookingTokenRow.data?.public_booking_token ?? null
  const h = await headers()
  const host = h.get("x-forwarded-host") ?? h.get("host")
  const proto = h.get("x-forwarded-proto") ?? "http"
  const origin = host ? `${proto}://${host}` : ""
  const bookingUrl = bookingToken ? `${origin}/reservar/${bookingToken}` : ""

  return (
    <div className="space-y-6">
      <PageHeader
        title="Calendario"
        description="Visualiza y gestiona tus citas en una vista semanal."
      />
      <CalendarView
        initialCitas={citas}
        initialClientes={clientes}
        initialServicios={servicios}
        initialTrabajadores={trabajadores}
        initialWeekStartISO={weekStart.toISOString()}
        bookingToken={bookingToken}
        bookingUrl={bookingUrl}
      />
    </div>
  )
}
