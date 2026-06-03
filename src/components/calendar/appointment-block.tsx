"use client"

import { format } from "date-fns"
import { cn } from "@/lib/utils"
import type { Cita } from "@/types/database"

interface AppointmentBlockProps {
  cita: Cita
  top: number
  height: number
  clienteNombre?: string
  onClick: () => void
}

const STATUS_STYLES = {
  agendada: "border-foreground/40 bg-foreground/10 text-foreground hover:bg-foreground/20",
  completada: "border-emerald-500/40 bg-emerald-500/10 text-emerald-900 hover:bg-emerald-500/20 dark:text-emerald-200",
  cancelada: "border-muted-foreground/30 bg-muted text-muted-foreground line-through opacity-70",
  no_asistio: "border-amber-500/40 bg-amber-500/10 text-amber-900 hover:bg-amber-500/20 dark:text-amber-200",
} as const

const STATUS_LABELS = {
  agendada: "Agendada",
  completada: "Completada",
  cancelada: "Cancelada",
  no_asistio: "No asistió",
} as const

function formatTime(iso: string): string {
  return format(new Date(iso), "HH:mm")
}

export function AppointmentBlock({
  cita,
  top,
  height,
  clienteNombre,
  onClick,
}: AppointmentBlockProps) {
  const style = STATUS_STYLES[cita.estado]
  const label = STATUS_LABELS[cita.estado]
  const time = `${formatTime(cita.fecha_hora_inicio)}–${formatTime(cita.fecha_hora_fin)}`

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "absolute left-1 right-1 z-20 overflow-hidden rounded-md border-l-4 border bg-card px-2 py-1 text-left text-xs shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        style
      )}
      style={{ top, height }}
      aria-label={`${label} ${time}${clienteNombre ? ` con ${clienteNombre}` : ""}`}
    >
      <div className="flex items-start justify-between gap-1">
        <span className="font-mono font-medium tabular-nums">{time}</span>
      </div>
      {clienteNombre ? (
        <div className="truncate font-medium">{clienteNombre}</div>
      ) : (
        <div className="truncate italic text-muted-foreground">Sin cliente</div>
      )}
      {height > 60 ? (
        <div className="mt-0.5 text-[10px] uppercase tracking-wide opacity-70">
          {label}
        </div>
      ) : null}
    </button>
  )
}
