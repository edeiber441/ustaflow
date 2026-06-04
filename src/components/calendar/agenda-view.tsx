"use client"

import { useMemo } from "react"
import { addDays, format, isSameDay, isToday } from "date-fns"
import { es } from "date-fns/locale"
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  User as UserIcon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { getCitaColor } from "@/lib/calendar/cita-color"
import type { Cita, Servicio, Trabajador } from "@/types/database"

interface AgendaViewProps {
  day: Date
  citas: Cita[]
  clientes: { id: string; nombre: string }[]
  trabajadores: Trabajador[]
  servicios: Servicio[]
  onDayChange: (day: Date) => void
  onCitaClick: (cita: Cita) => void
  onCreate: (day: Date) => void
}

const STATUS_LABELS = {
  agendada: "Agendada",
  completada: "Completada",
  cancelada: "Cancelada",
  no_asistio: "No asistió",
} as const

function fmtTime(iso: string): string {
  return format(new Date(iso), "HH:mm")
}

function fmtRange(a: string, b: string): string {
  return `${fmtTime(a)}–${fmtTime(b)}`
}

export function AgendaView({
  day,
  citas,
  clientes,
  trabajadores,
  servicios,
  onDayChange,
  onCitaClick,
  onCreate,
}: AgendaViewProps) {
  const clienteById = useMemo(() => {
    const m = new Map<string, { id: string; nombre: string }>()
    for (const c of clientes) m.set(c.id, c)
    return m
  }, [clientes])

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

  const dayCitas = useMemo(
    () =>
      citas
        .filter((c) => isSameDay(new Date(c.fecha_hora_inicio), day))
        .sort((a, b) =>
          a.fecha_hora_inicio.localeCompare(b.fecha_hora_inicio),
        ),
    [citas, day],
  )

  const label = format(day, "EEEE d 'de' MMMM, yyyy", { locale: es })
  const display = label.charAt(0).toUpperCase() + label.slice(1)
  const today = isToday(day)

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
            <CalendarIcon className="h-5 w-5" />
            {display}
            {today ? (
              <span className="rounded-full bg-foreground/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-foreground">
                Hoy
              </span>
            ) : null}
          </h2>
          <p className="text-xs text-muted-foreground">
            {dayCitas.length === 0
              ? "Sin citas este día"
              : `${dayCitas.length} cita${dayCitas.length === 1 ? "" : "s"} este día`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onDayChange(new Date())}
            className={cn(today && "font-semibold")}
          >
            Hoy
          </Button>
          <div className="flex items-center rounded-md border bg-card">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => onDayChange(addDays(day, -1))}
              className="h-8 w-8 rounded-r-none"
              aria-label="Día anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="h-8 w-px bg-border" />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => onDayChange(addDays(day, 1))}
              className="h-8 w-8 rounded-l-none"
              aria-label="Día siguiente"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={() => onCreate(day)}
          >
            <Plus className="mr-1 h-4 w-4" />
            Nueva cita
          </Button>
        </div>
      </div>

      {dayCitas.length === 0 ? (
        <Card className="border-dashed bg-muted/20">
          <CardHeader>
            <CardTitle className="text-base">Nada en la agenda</CardTitle>
            <CardDescription>
              No tienes citas para este día. Crea una para empezar a llenar
              la agenda.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button type="button" onClick={() => onCreate(day)}>
              <Plus className="mr-2 h-4 w-4" />
              Crear cita este día
            </Button>
          </CardContent>
        </Card>
      ) : (
        <ol className="space-y-2">
          {dayCitas.map((c) => {
            const palette = getCitaColor(c)
            const label = STATUS_LABELS[c.estado]
            const cliente = c.cliente_id
              ? clienteById.get(c.cliente_id)
              : null
            const trabajador = c.trabajador_id
              ? trabajadorById.get(c.trabajador_id)
              : null
            const servicio = c.servicio_id
              ? servicioById.get(c.servicio_id)
              : null
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => onCitaClick(c)}
                  className={cn(
                    "flex w-full items-stretch gap-3 rounded-md border-l-4 border bg-card p-3 text-left text-sm shadow-sm transition-colors hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary",
                    palette.bg,
                    palette.border,
                    palette.text,
                  )}
                  aria-label={`${label} ${fmtRange(c.fecha_hora_inicio, c.fecha_hora_fin)}${servicio?.nombre ? ` · ${servicio.nombre}` : ""}`}
                >
                  <div className="flex w-20 shrink-0 flex-col items-center justify-center rounded bg-background/40 px-2 py-1 font-mono text-xs">
                    <Clock className="mb-0.5 h-3 w-3 opacity-70" />
                    <span className="font-medium tabular-nums">
                      {fmtTime(c.fecha_hora_inicio)}
                    </span>
                    <span className="text-[10px] opacity-70">
                      → {fmtTime(c.fecha_hora_fin)}
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col gap-0.5">
                    <span className="font-medium">
                      {servicio?.nombre ?? "Sin servicio"}
                    </span>
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <UserIcon className="h-3 w-3" />
                        {cliente?.nombre ?? (
                          <span className="italic">Sin cliente</span>
                        )}
                      </span>
                      {trabajador ? (
                        <span>· {trabajador.nombre}</span>
                      ) : null}
                    </span>
                  </div>
                  <div className="flex items-center">
                    <span className="rounded-full bg-background/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
                      {label}
                    </span>
                  </div>
                </button>
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}
