"use client"

import { useCallback, useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { startOfWeek, endOfWeek, addDays, parseISO } from "date-fns"
import { Plus } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { WeekGrid } from "@/components/calendar/week-grid"
import { WeekToolbar } from "@/components/calendar/week-toolbar"
import { AppointmentFormDialog } from "@/components/calendar/appointment-form-dialog"
import {
  listCitasAction,
  listClientesForSelectAction,
} from "@/app/(dashboard)/calendar/actions"
import type { Cita } from "@/types/database"

interface CalendarViewProps {
  initialCitas: Cita[]
  initialClientes: { id: string; nombre: string }[]
  initialWeekStartISO: string
}

export function CalendarView({
  initialCitas,
  initialClientes,
  initialWeekStartISO,
}: CalendarViewProps) {
  const router = useRouter()
  const [weekStart, setWeekStart] = useState<Date>(() =>
    parseISO(initialWeekStartISO)
  )
  const [citas, setCitas] = useState<Cita[]>(initialCitas)
  const [clientes, setClientes] = useState(initialClientes)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Cita | undefined>(undefined)
  const [prefill, setPrefill] = useState<{ date?: Date; hour?: number }>({})
  const [, startTransition] = useTransition()

  const refresh = useCallback(
    async (anchor: Date) => {
      const ws = startOfWeek(anchor, { weekStartsOn: 1 })
      const we = addDays(endOfWeek(anchor, { weekStartsOn: 1 }), 1)
      const fromISO = ws.toISOString()
      const toISO = we.toISOString()
      const [nextCitas, nextClientes] = await Promise.all([
        listCitasAction(fromISO, toISO),
        listClientesForSelectAction(),
      ])
      setCitas(nextCitas)
      setClientes(nextClientes)
    },
    []
  )

  const handleWeekChange = (newWeekStart: Date) => {
    setWeekStart(newWeekStart)
    startTransition(() => {
      refresh(newWeekStart).then(() => {
        router.refresh()
      })
    })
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

  const totalCitas = useMemo(() => citas.length, [citas])

  return (
    <div className="space-y-4">
      <WeekToolbar
        weekStart={weekStart}
        onWeekChange={handleWeekChange}
        totalCitas={totalCitas}
      />

      {clientes.length === 0 ? (
        <Card className="border-dashed bg-muted/20">
          <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
            <div className="space-y-1">
              <CardTitle className="text-base">Aún no tienes clientes</CardTitle>
              <CardDescription>
                Puedes crear citas sin asignar cliente, o primero crear uno.
              </CardDescription>
            </div>
            <Button asChild variant="outline" size="sm">
              <a href="/clients">Crear cliente</a>
            </Button>
          </CardHeader>
        </Card>
      ) : null}

      <WeekGrid
        weekStart={weekStart}
        citas={citas}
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

      <AppointmentFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        cita={editing}
        initialDate={prefill.date}
        initialHour={prefill.hour}
        clientes={clientes}
        onSaved={() => {
          refresh(weekStart).then(() => router.refresh())
        }}
      />
    </div>
  )
}
