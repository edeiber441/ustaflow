"use client"

import { useCallback, useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import {
  addDays,
  endOfMonth,
  endOfWeek,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from "date-fns"
import { Plus } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { WeekGrid } from "@/components/calendar/week-grid"
import { WeekToolbar } from "@/components/calendar/week-toolbar"
import { MonthGrid } from "@/components/calendar/month-grid"
import { AgendaView } from "@/components/calendar/agenda-view"
import { ViewSwitcher, type CalendarViewMode } from "@/components/calendar/view-switcher"
import { AppointmentFormDialog } from "@/components/calendar/appointment-form-dialog"
import { CalendarShareButton } from "@/components/calendar/calendar-share-button"
import {
  listCitasAction,
  listClientesForSelectAction,
  listServiciosForSelectAction,
  listTrabajadoresFullAction,
} from "@/app/(dashboard)/calendar/actions"
import type { Cita, Servicio, Trabajador } from "@/types/database"

interface CalendarViewProps {
  initialCitas: Cita[]
  initialClientes: { id: string; nombre: string }[]
  initialServicios: Servicio[]
  initialTrabajadores: Trabajador[]
  initialWeekStartISO: string
  /** Token del tenant para el link público de reservas. */
  bookingToken: string | null
  /** URL absoluta del link público, ya armada con el host del request. */
  bookingUrl: string
}

const FILTER_ALL = "__all__"

function weekRange(weekStart: Date): { from: Date; to: Date } {
  const ws = startOfWeek(weekStart, { weekStartsOn: 1 })
  return { from: ws, to: addDays(ws, 7) }
}

function monthRange(anchor: Date): { from: Date; to: Date } {
  const ms = startOfMonth(anchor)
  const me = endOfMonth(anchor)
  return {
    from: startOfWeek(ms, { weekStartsOn: 1 }),
    to: addDays(endOfWeek(me, { weekStartsOn: 1 }), 1),
  }
}

function dayRange(day: Date): { from: Date; to: Date } {
  const ds = startOfDay(day)
  return { from: ds, to: addDays(ds, 1) }
}

export function CalendarView({
  initialCitas,
  initialClientes,
  initialServicios,
  initialTrabajadores,
  initialWeekStartISO,
  bookingToken,
  bookingUrl,
}: CalendarViewProps) {
  const router = useRouter()
  const [viewMode, setViewMode] = useState<CalendarViewMode>("week")
  const [weekStart, setWeekStart] = useState<Date>(() =>
    parseISO(initialWeekStartISO),
  )
  const [monthAnchor, setMonthAnchor] = useState<Date>(() => startOfMonth(new Date()))
  const [selectedDay, setSelectedDay] = useState<Date>(() => new Date())

  const [citas, setCitas] = useState<Cita[]>(initialCitas)
  const [clientes, setClientes] = useState(initialClientes)
  const [servicios, setServicios] = useState<Servicio[]>(initialServicios)
  const [trabajadores, setTrabajadores] = useState<Trabajador[]>(initialTrabajadores)

  const [filterTrabajador, setFilterTrabajador] = useState<string>(FILTER_ALL)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Cita | undefined>(undefined)
  const [prefill, setPrefill] = useState<{ date?: Date; hour?: number }>({})
  const [, startTransition] = useTransition()

  const refresh = useCallback(
    async (from: Date, to: Date) => {
      const fromISO = from.toISOString()
      const toISO = to.toISOString()
      const [nextCitas, nextClientes, nextServicios, nextTrabajadores] =
        await Promise.all([
          listCitasAction(fromISO, toISO),
          listClientesForSelectAction(),
          listServiciosForSelectAction(),
          listTrabajadoresFullAction(),
        ])
      setCitas(nextCitas)
      setClientes(nextClientes)
      setServicios(nextServicios)
      setTrabajadores(nextTrabajadores)
    },
    [],
  )

  const navigateAndRefresh = useCallback(
    (newView: CalendarViewMode, anchor: Date) => {
      let range: { from: Date; to: Date }
      if (newView === "week") range = weekRange(anchor)
      else if (newView === "month") range = monthRange(anchor)
      else range = dayRange(anchor)
      setViewMode(newView)
      startTransition(() => {
        refresh(range.from, range.to).then(() => router.refresh())
      })
    },
    [refresh, router],
  )

  const handleWeekChange = (newWeekStart: Date) => {
    setWeekStart(newWeekStart)
    navigateAndRefresh("week", newWeekStart)
  }

  const handleMonthChange = (newAnchor: Date) => {
    setMonthAnchor(newAnchor)
    navigateAndRefresh("month", newAnchor)
  }

  const handleDayChange = (newDay: Date) => {
    setSelectedDay(newDay)
    navigateAndRefresh("agenda", newDay)
  }

  /** Click en un día del MonthGrid → abre agenda de ese día. */
  const handleDayClickFromMonth = (day: Date) => {
    setSelectedDay(day)
    navigateAndRefresh("agenda", day)
  }

  /** Cambio de vista desde el switcher (no se mueve el ancla). */
  const handleViewChange = (newView: CalendarViewMode) => {
    const anchor =
      newView === "week"
        ? weekStart
        : newView === "month"
          ? monthAnchor
          : selectedDay
    navigateAndRefresh(newView, anchor)
  }

  const openCreate = (date?: Date, hour?: number) => {
    setEditing(undefined)
    setPrefill({ date, hour })
    setDialogOpen(true)
  }

  const openEdit = (c: Cita) => {
    setEditing(c)
    setPrefill({})
    setDialogOpen(true)
  }

  /** Citas filtradas por colaborador (afecta a las 3 vistas). */
  const filteredCitas = useMemo(() => {
    if (filterTrabajador === FILTER_ALL) return citas
    return citas.filter((c) => c.trabajador_id === filterTrabajador)
  }, [citas, filterTrabajador])

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <ViewSwitcher value={viewMode} onChange={handleViewChange} />
        {viewMode !== "agenda" ? (
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={filterTrabajador}
              onValueChange={setFilterTrabajador}
            >
              <SelectTrigger
                id="filter-trabajador"
                className="h-8 w-[200px] text-xs"
              >
                <SelectValue placeholder="Filtrar colaborador" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={FILTER_ALL}>Todos los colaboradores</SelectItem>
                {trabajadores.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.nombre}
                    {!t.activo ? " (inactivo)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <CalendarShareButton
              initialToken={bookingToken}
              initialUrl={bookingUrl}
            />
          </div>
        ) : null}
      </div>

      {viewMode === "week" ? (
        <>
          <WeekToolbar
            weekStart={weekStart}
            onWeekChange={handleWeekChange}
            totalCitas={citas.length}
          />
          <WeekGrid
            weekStart={weekStart}
            citas={filteredCitas}
            trabajadores={trabajadores}
            servicios={servicios}
            resolveClienteNombre={(id) =>
              id ? clientes.find((c) => c.id === id)?.nombre : undefined
            }
            onCellClick={(date, hour) => openCreate(date, hour)}
            onCitaClick={(c) => openEdit(c)}
          />
          <div className="flex justify-end">
            <Button onClick={() => openCreate()} size="sm">
              <Plus className="mr-2 h-4 w-4" />
              Nueva cita
            </Button>
          </div>
        </>
      ) : null}

      {viewMode === "month" ? (
        <MonthGrid
          monthAnchor={monthAnchor}
          citas={filteredCitas}
          clientes={clientes}
          trabajadores={trabajadores}
          servicios={servicios}
          onMonthChange={handleMonthChange}
          onDayClick={handleDayClickFromMonth}
          onCitaClick={(c) => openEdit(c)}
          onCreateInDay={(d) => openCreate(d)}
        />
      ) : null}

      {viewMode === "agenda" ? (
        <AgendaView
          day={selectedDay}
          citas={filteredCitas}
          clientes={clientes}
          trabajadores={trabajadores}
          servicios={servicios}
          onDayChange={handleDayChange}
          onCitaClick={(c) => openEdit(c)}
          onCreate={(d) => openCreate(d)}
        />
      ) : null}

      <AppointmentFormDialog
        key={editing?.id ?? "new"}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        cita={editing}
        initialDate={prefill.date}
        initialHour={prefill.hour}
        clientes={clientes}
        trabajadores={trabajadores.map((t) => ({
          id: t.id,
          nombre: t.nombre,
        }))}
        servicios={servicios}
        onSaved={() => {
          // Refresca con el rango actual de la vista activa
          const range =
            viewMode === "week"
              ? weekRange(weekStart)
              : viewMode === "month"
                ? monthRange(monthAnchor)
                : dayRange(selectedDay)
          refresh(range.from, range.to).then(() => router.refresh())
        }}
      />
    </div>
  )
}
