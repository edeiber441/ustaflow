"use client"

import { useMemo } from "react"
import {
  addDays,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
} from "date-fns"
import { es } from "date-fns/locale"
import { Check, Plus } from "lucide-react"
import { cn } from "@/lib/utils"
import { getCitaColor } from "@/lib/calendar/cita-color"
import type { Cita, Servicio, Trabajador } from "@/types/database"
import { MonthToolbar } from "@/components/calendar/month-toolbar"

interface MonthGridProps {
  monthAnchor: Date // cualquier día del mes a mostrar
  citas: Cita[]
  clientes: { id: string; nombre: string }[]
  trabajadores: Trabajador[]
  servicios: Servicio[]
  onMonthChange: (newAnchor: Date) => void
  onDayClick: (day: Date) => void
  onCitaClick: (cita: Cita) => void
  onCreateInDay: (day: Date) => void
}

const MAX_CHIPS_PER_DAY = 3

function ymd(d: Date): string {
  return format(d, "yyyy-MM-dd")
}

export function MonthGrid({
  monthAnchor,
  citas,
  clientes,
  trabajadores,
  servicios,
  onMonthChange,
  onDayClick,
  onCitaClick,
  onCreateInDay,
}: MonthGridProps) {
  const monthStart = useMemo(() => startOfMonth(monthAnchor), [monthAnchor])
  const monthEnd = useMemo(() => endOfMonth(monthAnchor), [monthAnchor])
  // Rejilla 6x7 empezando en lunes
  const gridStart = useMemo(
    () => startOfWeek(monthStart, { weekStartsOn: 1 }),
    [monthStart],
  )
  const gridEnd = useMemo(
    () => endOfWeek(monthEnd, { weekStartsOn: 1 }),
    [monthEnd],
  )

  const days = useMemo(() => {
    const arr: Date[] = []
    for (let d = gridStart; d <= gridEnd; d = addDays(d, 1)) arr.push(d)
    return arr
  }, [gridStart, gridEnd])

  const servicioById = useMemo(() => {
    const m = new Map<string, Servicio>()
    for (const s of servicios) m.set(s.id, s)
    return m
  }, [servicios])

  const clienteById = useMemo(() => {
    const m = new Map<string, { id: string; nombre: string }>()
    for (const c of clientes) m.set(c.id, c)
    return m
  }, [clientes])

  const citasByDay = useMemo(() => {
    const map = new Map<string, Cita[]>()
    for (const c of citas) {
      const key = ymd(new Date(c.fecha_hora_inicio))
      const list = map.get(key) ?? []
      list.push(c)
      map.set(key, list)
    }
    // Ordena cada día por hora de inicio
    for (const list of map.values()) {
      list.sort((a, b) =>
        a.fecha_hora_inicio.localeCompare(b.fecha_hora_inicio),
      )
    }
    return map
  }, [citas])

  const totalCitasDelMes = useMemo(() => {
    let n = 0
    for (const d of days) {
      if (isSameMonth(d, monthStart)) n += citasByDay.get(ymd(d))?.length ?? 0
    }
    return n
  }, [days, monthStart, citasByDay])

  return (
    <div className="space-y-3">
      <MonthToolbar
        monthAnchor={monthAnchor}
        onMonthChange={onMonthChange}
        totalCitas={totalCitasDelMes}
      />

      <div className="overflow-hidden rounded-lg border bg-card">
        {/* Cabecera de días de la semana */}
        <div
          className="grid border-b bg-muted/30"
          style={{ gridTemplateColumns: "repeat(7, 1fr)" }}
        >
          {["L", "M", "X", "J", "V", "S", "D"].map((d, i) => (
            <div
              key={`hdr-${i}`}
              className="border-l px-2 py-1.5 text-center text-[10px] font-medium uppercase tracking-wide text-muted-foreground first:border-l-0"
            >
              {d}
            </div>
          ))}
        </div>

        {/* Rejilla 6x7 */}
        <div
          className="grid"
          style={{
            gridTemplateColumns: "repeat(7, 1fr)",
            gridAutoRows: "minmax(96px, 1fr)",
          }}
        >
          {days.map((day, idx) => {
            const inMonth = isSameMonth(day, monthStart)
            const today = isToday(day)
            const dayKey = ymd(day)
            const dayCitas = citasByDay.get(dayKey) ?? []
            const visibles = dayCitas.slice(0, MAX_CHIPS_PER_DAY)
            const resto = dayCitas.length - visibles.length
            return (
              <div
                key={`d-${idx}`}
                className={cn(
                  "group relative flex flex-col gap-1 border-l border-t p-1.5 text-xs first:border-l-0",
                  inMonth ? "bg-card" : "bg-muted/20 text-muted-foreground",
                )}
              >
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => onDayClick(day)}
                    className={cn(
                      "flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold transition-colors hover:bg-foreground/10 focus-visible:bg-foreground/10 focus-visible:outline-none",
                      today && "bg-foreground text-background hover:bg-foreground/90",
                    )}
                    aria-label={`Ver agenda del ${format(day, "PPP", { locale: es })}`}
                  >
                    {format(day, "d")}
                  </button>
                  <button
                    type="button"
                    onClick={() => onCreateInDay(day)}
                    className="hidden h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-foreground/10 hover:text-foreground group-hover:inline-flex focus-visible:inline-flex focus-visible:outline-none"
                    aria-label={`Crear cita el ${format(day, "PPP", { locale: es })}`}
                    title="Crear cita"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
                <div className="flex flex-1 flex-col gap-0.5 overflow-hidden">
                  {visibles.map((c) => {
                    const hora = format(new Date(c.fecha_hora_inicio), "HH:mm")
                    const servicioNombre = c.servicio_id
                      ? servicioById.get(c.servicio_id)?.nombre
                      : null
                    const clienteNombre = c.cliente_id
                      ? clienteById.get(c.cliente_id)?.nombre
                      : null
                    const palette = getCitaColor(c)
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onCitaClick(c)}
                        className={cn(
                          "flex items-baseline gap-1 truncate rounded px-1 py-0.5 text-left text-[10px] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand-primary",
                          palette.bg,
                          "hover:brightness-95",
                          palette.text,
                          c.estado === "completada" && "opacity-70",
                        )}
                        title={`${hora} · ${servicioNombre ?? "Sin servicio"}${
                          clienteNombre ? ` · ${clienteNombre}` : ""
                        } · ${c.estado}`}
                      >
                        <span className="shrink-0 font-mono tabular-nums">{hora}</span>
                        <span className="min-w-0 flex-1 truncate font-medium">
                          {clienteNombre ?? servicioNombre ?? "Sin cliente"}
                        </span>
                        {c.estado === "completada" ? (
                          <Check
                            className="h-2.5 w-2.5 shrink-0 text-emerald-700 dark:text-emerald-300"
                            aria-label="Cita completada"
                          />
                        ) : null}
                      </button>
                    )
                  })}
                  {resto > 0 ? (
                    <button
                      type="button"
                      onClick={() => onDayClick(day)}
                      className="text-left text-[10px] font-medium text-muted-foreground hover:text-foreground"
                    >
                      + {resto} más
                    </button>
                  ) : null}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {trabajadores.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Tip: crea colaboradores y servicios para ver sus nombres en la
          agenda.
        </p>
      ) : null}
    </div>
  )
}
