import { startOfWeek, addDays } from "date-fns"
import { PageHeader } from "@/components/shared/page-header"
import { CalendarView } from "@/components/calendar/calendar-view"
import { requirePermission } from "@/lib/auth/roles"
import {
  listCitasAction,
  listClientesForSelectAction,
  listServiciosForSelectAction,
  listTrabajadoresFullAction,
} from "./actions"

export default async function CalendarPage() {
  await requirePermission("calendar")
  const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 })
  const weekEnd = addDays(weekStart, 7)
  const [citas, clientes, servicios, trabajadores] = await Promise.all([
    listCitasAction(weekStart.toISOString(), weekEnd.toISOString()),
    listClientesForSelectAction(),
    listServiciosForSelectAction(),
    listTrabajadoresFullAction(),
  ])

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
      />
    </div>
  )
}
