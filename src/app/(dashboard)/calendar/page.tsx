import { startOfWeek, addDays } from "date-fns"
import { PageHeader } from "@/components/shared/page-header"
import { CalendarView } from "@/components/calendar/calendar-view"
import { listCitasAction, listClientesForSelectAction } from "./actions"

export default async function CalendarPage() {
  const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 })
  const weekEnd = addDays(weekStart, 7)
  const [citas, clientes] = await Promise.all([
    listCitasAction(weekStart.toISOString(), weekEnd.toISOString()),
    listClientesForSelectAction(),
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
        initialWeekStartISO={weekStart.toISOString()}
      />
    </div>
  )
}
