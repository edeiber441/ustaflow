"use client"

import { format } from "date-fns"
import { ArrowDown, ArrowUp, Check, Scissors, User } from "lucide-react"
import { cn } from "@/lib/utils"
import { getCitaColor } from "@/lib/calendar/cita-color"
import type { Cita } from "@/types/database"

interface AppointmentBlockProps {
  cita: Cita
  top: number
  height: number
  /** La cita empieza antes del borde superior del grid visible. */
  continuesAbove?: boolean
  /** La cita termina después del borde inferior del grid visible. */
  continuesBelow?: boolean
  clienteNombre?: string
  /** Nombre del colaborador asignado a la cita (resuelto en el padre). */
  trabajadorNombre?: string
  /** Nombre del servicio de la cita (resuelto en el padre). */
  servicioNombre?: string
  onClick: () => void
}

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
  continuesAbove,
  continuesBelow,
  clienteNombre,
  trabajadorNombre,
  servicioNombre,
  onClick,
}: AppointmentBlockProps) {
  const palette = getCitaColor(cita)
  const label = STATUS_LABELS[cita.estado]
  const time = `${formatTime(cita.fecha_hora_inicio)}–${formatTime(cita.fecha_hora_fin)}`

  const ariaParts = [label, time]
  if (clienteNombre) ariaParts.push(`cliente ${clienteNombre}`)
  if (servicioNombre) ariaParts.push(servicioNombre)
  if (trabajadorNombre) ariaParts.push(`colaborador ${trabajadorNombre}`)

  // Tamaños de texto según altura: priorizar legibilidad de cliente + servicio.
  // - height >= 60: muestra cliente y servicio
  // - height >= 36: muestra cliente (servicio truncado como hint)
  // - height < 36: solo cliente (modo "badge")
  const showServicio = height >= 60 && Boolean(servicioNombre)
  const showTrabajador = height >= 60 && Boolean(trabajadorNombre)
  const compact = height < 50

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "absolute left-1 right-1 z-20 overflow-hidden rounded-md border-l-4 border bg-card px-2 text-left text-xs shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary",
        palette.bg,
        palette.border,
        palette.text,
        "hover:brightness-95",
      )}
      style={{ top, height }}
      aria-label={ariaParts.join(" · ")}
      title={ariaParts.join(" · ")}
    >
      <div className="flex items-center justify-between gap-1">
        <span
          className={cn(
            "flex items-center gap-0.5 font-mono font-medium tabular-nums leading-tight",
            compact ? "text-[10px]" : "text-[11px]"
          )}
        >
          {continuesAbove ? (
            <ArrowUp
              className="h-2.5 w-2.5 shrink-0"
              aria-label="La cita continúa antes del rango visible"
            />
          ) : null}
          <span>{time}</span>
          {continuesBelow ? (
            <ArrowDown
              className="h-2.5 w-2.5 shrink-0"
              aria-label="La cita continúa después del rango visible"
            />
          ) : null}
        </span>
        <div className="flex items-center gap-1">
          {cita.estado === "completada" ? (
            <span
              className="inline-flex items-center gap-0.5 rounded-full bg-emerald-600/90 px-1.5 py-px text-[9px] font-bold uppercase tracking-wide text-white"
              title="Cita completada"
              aria-label="Cita completada"
            >
              <Check className="h-2.5 w-2.5" />
              OK
            </span>
          ) : null}
          <span
            className={cn("h-1.5 w-1.5 shrink-0 rounded-full", palette.dot)}
            aria-hidden
          />
        </div>
      </div>
      <div
        className={cn(
          "mt-0.5 flex items-center gap-1 font-semibold leading-tight",
          compact ? "text-[11px]" : "text-xs"
        )}
      >
        <User className="h-3 w-3 shrink-0 opacity-60" />
        <span className="truncate">
          {clienteNombre || (
            <span className="italic font-normal text-muted-foreground">
              Sin cliente
            </span>
          )}
        </span>
      </div>
      {showServicio ? (
        <div
          className={cn(
            "mt-0.5 flex items-center gap-1 truncate leading-tight text-muted-foreground",
            showTrabajador ? "text-[10px]" : "text-[11px]"
          )}
        >
          <Scissors className="h-2.5 w-2.5 shrink-0 opacity-70" />
          <span className="truncate">{servicioNombre}</span>
        </div>
      ) : null}
      {showTrabajador ? (
        <div className="truncate text-[10px] leading-tight text-muted-foreground/80">
          {trabajadorNombre}
        </div>
      ) : null}
    </button>
  )
}
