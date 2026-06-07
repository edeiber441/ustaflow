"use client"

import { useMemo } from "react"
import { addDays, format, isToday } from "date-fns"
import { es } from "date-fns/locale"
import { Plus } from "lucide-react"
import { cn } from "@/lib/utils"
import type { Cita, Servicio, Trabajador } from "@/types/database"
import { AppointmentBlock } from "@/components/calendar/appointment-block"

interface WeekGridProps {
  weekStart: Date // lunes
  citas: Cita[]
  /** minutos desde 00:00 hasta donde empieza la rejilla (default 8*60 = 480) */
  startHour?: number
  /** minutos desde 00:00 hasta donde termina la rejilla (default 20*60 = 1200) */
  endHour?: number
  /** alto en píxeles de cada hora (default 64) */
  hourHeight?: number
  /** resuelve el nombre del cliente a partir de su id */
  resolveClienteNombre?: (clienteId: string | null) => string | undefined
  /** Trabajadores del tenant (para resolver nombres y filtro). */
  trabajadores: Trabajador[]
  /** Servicios del tenant (para resolver nombres). */
  servicios: Servicio[]
  onCellClick: (date: Date, hour: number) => void
  onCitaClick: (cita: Cita) => void
}

const HOUR_HEIGHT_DEFAULT = 40
const START_HOUR_DEFAULT = 0
const END_HOUR_DEFAULT = 24

function getTimeParts(iso: string): { hour: number; minute: number } {
  const d = new Date(iso)
  return { hour: d.getHours(), minute: d.getMinutes() }
}

function minutesSinceMidnight(iso: string): number {
  const { hour, minute } = getTimeParts(iso)
  return hour * 60 + minute
}

export function WeekGrid({
  weekStart,
  citas,
  startHour = START_HOUR_DEFAULT,
  endHour = END_HOUR_DEFAULT,
  hourHeight = HOUR_HEIGHT_DEFAULT,
  resolveClienteNombre,
  trabajadores,
  servicios,
  onCellClick,
  onCitaClick,
}: WeekGridProps) {
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart]
  )
  const totalHours = endHour - startHour

  const trabajadorById = useMemo(() => {
    const m = new Map<string, Trabajador>()
    for (const t of trabajadores) m.set(t.id, t)
    return m
  }, [trabajadores])

  const servicioById = useMemo(() => {
    const m = new Map<string, Servicio>()
    for (const s of servicios) m.set(s.id, s)
    return m
  }, [servicios])

  // Agrupa citas por día (YYYY-MM-DD local)
  const citasByDay = useMemo(() => {
    const map = new Map<string, Cita[]>()
    for (const c of citas) {
      const key = new Date(c.fecha_hora_inicio).toDateString()
      const list = map.get(key) ?? []
      list.push(c)
      map.set(key, list)
    }
    return map
  }, [citas])

  const now = new Date()
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const showNowLine =
    nowMinutes >= startHour * 60 && nowMinutes < endHour * 60
  const nowOffset =
    ((nowMinutes - startHour * 60) / 60) * hourHeight

  return (
    <div className="overflow-hidden rounded-lg border bg-card">
        {/* Header de días */}
        <div
          className="grid border-b bg-muted/30"
          style={{ gridTemplateColumns: "60px repeat(7, 1fr)" }}
        >
          <div /> {/* esquina vacía */}
          {days.map((d) => {
            const today = isToday(d)
            return (
              <div
                key={d.toISOString()}
                className={cn(
                  "flex flex-col items-center justify-center border-l py-2 text-xs",
                  today && "bg-foreground/5"
                )}
              >
                <span className="font-medium uppercase tracking-wide text-muted-foreground">
                  {format(d, "EEE", { locale: es })}
                </span>
                <span
                  className={cn(
                    "mt-0.5 text-lg font-semibold",
                    today && "text-foreground"
                  )}
                >
                  {format(d, "d")}
                </span>
              </div>
            )
          })}
        </div>

        {/* Cuerpo scrollable */}
        <div className="relative overflow-y-auto" style={{ maxHeight: "70vh" }}>
          <div
            className="grid"
            style={{
              gridTemplateColumns: "60px repeat(7, 1fr)",
              gridTemplateRows: `repeat(${totalHours}, ${hourHeight}px)`,
            }}
          >
            {/* Columna de horas */}
            {Array.from({ length: totalHours }, (_, i) => {
              const hour = startHour + i
              return (
                <div
                  key={`hour-${hour}`}
                  className="border-b border-r text-right text-[10px] text-muted-foreground"
                >
                  <span className="-mt-2 inline-block pr-2 leading-none">
                    {String(hour).padStart(2, "0")}:00
                  </span>
                </div>
              )
            })}

            {/* Celdas de los 7 días */}
            {days.map((day, dayIdx) => {
              const dayKey = day.toDateString()
              const dayCitas = citasByDay.get(dayKey) ?? []
              return (
                <div
                  key={`day-${dayIdx}`}
                  className="relative col-span-1 border-l"
                  style={{ gridColumn: dayIdx + 2, gridRow: `1 / span ${totalHours}` }}
                >
                  {/* Grid de fondo (filas por hora) */}
                  {Array.from({ length: totalHours }, (_, i) => (
                    <button
                      key={`cell-${dayIdx}-${i}`}
                      type="button"
                      onClick={() => onCellClick(day, startHour + i)}
                      className="group absolute left-0 right-0 w-full border-b hover:bg-muted/40 focus-visible:bg-muted/60 focus-visible:outline-none"
                      style={{
                        top: i * hourHeight,
                        height: hourHeight,
                      }}
                      aria-label={`Crear cita el ${format(day, "PPP", { locale: es })} a las ${String(startHour + i).padStart(2, "0")}:00`}
                    >
                      <span className="pointer-events-none absolute left-1.5 top-1.5 hidden text-[10px] font-medium text-muted-foreground/60 group-hover:inline-flex group-hover:items-center group-hover:gap-1">
                        <Plus className="h-3 w-3" />
                        {String(startHour + i).padStart(2, "0")}:00
                      </span>
                    </button>
                  ))}

                  {/* Indicador "ahora" — solo en el día de hoy */}
                  {isToday(day) && showNowLine ? (
                    <div
                      className="pointer-events-none absolute left-0 right-0 z-10 flex items-center"
                      style={{ top: nowOffset }}
                    >
                      <span className="h-2 w-2 rounded-full bg-destructive" />
                      <span className="h-px flex-1 bg-destructive" />
                    </div>
                  ) : null}

                  {/* Citas */}
                  {dayCitas.map((c) => {
                    const startMin = minutesSinceMidnight(c.fecha_hora_inicio)
                    const endMin = minutesSinceMidnight(c.fecha_hora_fin)
                    const top = ((startMin - startHour * 60) / 60) * hourHeight
                    const bottom = ((endMin - startHour * 60) / 60) * hourHeight
                    // Si está completamente fuera del grid visible, no la
                    // pintamos — el padre (CalendarView) se encarga de
                    // re‑fetchear el rango correcto. Pero si cae parcialmente
                    // fuera (p. ej. 7:00 con grid 8–20), la recortamos al
                    // borde con un indicador de "continúa".
                    if (endMin <= startHour * 60 || startMin >= endHour * 60) {
                      return null
                    }
                    const clippedTop = Math.max(0, top)
                    const clippedBottom = Math.min(totalHours * hourHeight, bottom)
                    const clippedHeight = Math.max(28, clippedBottom - clippedTop)
                    const continuesAbove = startMin < startHour * 60
                    const continuesBelow = endMin > endHour * 60
                    return (
                      <AppointmentBlock
                        key={c.id}
                        cita={c}
                        top={clippedTop}
                        height={clippedHeight}
                        continuesAbove={continuesAbove}
                        continuesBelow={continuesBelow}
                        clienteNombre={resolveClienteNombre?.(c.cliente_id)}
                        trabajadorNombre={
                          c.trabajador_id
                            ? trabajadorById.get(c.trabajador_id)?.nombre
                            : undefined
                        }
                        servicioNombre={
                          c.servicio_id
                            ? servicioById.get(c.servicio_id)?.nombre
                            : undefined
                        }
                        onClick={() => onCitaClick(c)}
                      />
                    )
                  })}
                </div>
              )
            })}
          </div>
        </div>
    </div>
  )
}
