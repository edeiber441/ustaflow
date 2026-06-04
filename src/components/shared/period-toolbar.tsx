"use client"

import { useMemo } from "react"
import {
  addDays,
  addMonths,
  addWeeks,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isSameWeek,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subDays,
} from "date-fns"
import { es } from "date-fns/locale"
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

export type PeriodPreset =
  | "today"
  | "week"
  | "month"
  | "last7"
  | "last30"
  | "custom"

export type PeriodRange = {
  /** Inicio del rango (inclusive), siempre a 00:00 local. */
  from: Date
  /** Fin del rango (exclusive), siempre a 00:00 local del día siguiente. */
  to: Date
  preset: PeriodPreset
  /** Anchor: punto de referencia del periodo. Para custom es el día medio. */
  anchor: Date
}

interface PeriodToolbarProps {
  range: PeriodRange
  onChange: (next: PeriodRange) => void
  className?: string
}

const PRESET_ORDER: { id: PeriodPreset; label: string }[] = [
  { id: "today", label: "Hoy" },
  { id: "week", label: "Esta semana" },
  { id: "month", label: "Este mes" },
  { id: "last7", label: "Últimos 7 días" },
  { id: "last30", label: "Últimos 30 días" },
  { id: "custom", label: "Personalizado" },
]

/**
 * Calcula el rango para un preset dado un anchor (el día "central" del
 * periodo: el día que el usuario está mirando). Por ejemplo, "week" con
 * anchor=Mié devuelve Lunes→Domingo de esa semana.
 */
function rangeFor(preset: PeriodPreset, anchor: Date): { from: Date; to: Date } {
  switch (preset) {
    case "today":
      return { from: startOfDay(anchor), to: addDays(startOfDay(anchor), 1) }
    case "week": {
      const from = startOfWeek(anchor, { weekStartsOn: 1 })
      const to = addDays(endOfWeek(anchor, { weekStartsOn: 1 }), 1)
      return { from, to }
    }
    case "month": {
      const from = startOfMonth(anchor)
      const to = addDays(endOfMonth(anchor), 1)
      return { from, to }
    }
    case "last7": {
      const to = addDays(startOfDay(anchor), 1)
      const from = subDays(to, 7)
      return { from, to }
    }
    case "last30": {
      const to = addDays(startOfDay(anchor), 1)
      const from = subDays(to, 30)
      return { from, to }
    }
    case "custom":
      return { from: startOfDay(anchor), to: addDays(startOfDay(anchor), 1) }
  }
}

/** Suma/resta una unidad al anchor según el preset. Devuelve null si no aplica. */
function stepAnchor(
  preset: PeriodPreset,
  anchor: Date,
  direction: 1 | -1,
): Date | null {
  const a = (n: number) => (direction === 1 ? n : -n)
  switch (preset) {
    case "today":
      return addDays(anchor, a(1))
    case "week":
      return addWeeks(anchor, a(1))
    case "month":
      return addMonths(anchor, a(1))
    case "last7":
      return addDays(anchor, a(7))
    case "last30":
      return addDays(anchor, a(30))
    case "custom":
      return null
  }
}

/** Devuelve true si el anchor está en el periodo "actual" del preset. */
function isCurrent(preset: PeriodPreset, anchor: Date): boolean {
  const today = new Date()
  switch (preset) {
    case "today":
      return isSameDay(today, anchor)
    case "week":
      return isSameWeek(today, anchor, { weekStartsOn: 1 })
    case "month":
      return isSameMonth(today, anchor)
    case "last7":
    case "last30":
      // Para los "rolling" periods, el actual siempre incluye hoy
      return true
    case "custom":
      return false
  }
}

export function PeriodToolbar({ range, onChange, className }: PeriodToolbarProps) {
  const today = useMemo(() => new Date(), [])

  function applyPreset(preset: PeriodPreset) {
    if (preset === "custom") {
      // Mantener el rango actual si ya es custom; si no, abrir el mes actual
      const from = range.preset === "custom" ? range.from : startOfMonth(today)
      const to = range.preset === "custom" ? range.to : addDays(endOfMonth(today), 1)
      onChange({ from, to, preset: "custom", anchor: today })
      return
    }
    const { from, to } = rangeFor(preset, today)
    onChange({ from, to, preset, anchor: today })
  }

  function goPrev() {
    const next = stepAnchor(range.preset, range.anchor, -1)
    if (!next) return
    const r = rangeFor(range.preset, next)
    onChange({ ...r, preset: range.preset, anchor: next })
  }

  function goNext() {
    const next = stepAnchor(range.preset, range.anchor, 1)
    if (!next) return
    const r = rangeFor(range.preset, next)
    onChange({ ...r, preset: range.preset, anchor: next })
  }

  function goToday() {
    const r = rangeFor(range.preset, today)
    onChange({ ...r, preset: range.preset, anchor: today })
  }

  function setCustomFrom(value: string) {
    const d = new Date(`${value}T00:00:00`)
    if (Number.isNaN(d.getTime())) return
    const to =
      range.to > d ? range.to : addDays(d, 1)
    onChange({ from: d, to, preset: "custom", anchor: d })
  }

  function setCustomTo(value: string) {
    const d = new Date(`${value}T00:00:00`)
    if (Number.isNaN(d.getTime())) return
    // to es exclusive: si el usuario quiere incluir el día X, debe poner X+1
    const to = addDays(d, 1)
    const from = range.from < to ? range.from : subDays(to, 1)
    onChange({ from, to, preset: "custom", anchor: from })
  }

  const showCurrentButton = range.preset !== "custom" && !isCurrent(range.preset, range.anchor)
  const canStep = range.preset !== "custom"

  const label = useMemo(() => {
    if (range.preset === "custom") {
      return `${format(range.from, "d MMM yyyy", { locale: es })} – ${format(
        subDays(range.to, 1),
        "d MMM yyyy",
        { locale: es },
      )}`
    }
    const l = format(range.anchor, "LLLL yyyy", { locale: es })
    return l.charAt(0).toUpperCase() + l.slice(1)
  }, [range])

  const fromStr = format(range.from, "yyyy-MM-dd")
  const toStr = format(subDays(range.to, 1), "yyyy-MM-dd")

  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
          <CalendarIcon className="h-5 w-5" />
          {label}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {showCurrentButton ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={goToday}
            >
              {range.preset === "today"
                ? "Ir a hoy"
                : range.preset === "week"
                ? "Esta semana"
                : range.preset === "month"
                ? "Este mes"
                : "Hoy"}
            </Button>
          ) : null}
          <div className="flex items-center rounded-md border bg-card">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={goPrev}
              disabled={!canStep}
              className="h-8 w-8 rounded-r-none"
              aria-label="Periodo anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="h-8 w-px bg-border" />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={goNext}
              disabled={!canStep}
              className="h-8 w-8 rounded-l-none"
              aria-label="Periodo siguiente"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1 rounded-md border bg-card p-1">
          {PRESET_ORDER.map((p) => {
            const active = range.preset === p.id
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className={cn(
                  "rounded-sm px-2.5 py-1 text-xs font-medium transition-colors",
                  active
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {p.label}
              </button>
            )
          })}
        </div>

        {range.preset === "custom" ? (
          <div className="flex flex-wrap items-center gap-2 rounded-md border bg-card px-3 py-1.5">
            <label className="text-xs text-muted-foreground">Desde</label>
            <Input
              type="date"
              value={fromStr}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="h-7 w-[150px] text-xs"
              max={toStr}
            />
            <span className="text-xs text-muted-foreground">→</span>
            <label className="text-xs text-muted-foreground">Hasta</label>
            <Input
              type="date"
              value={toStr}
              onChange={(e) => setCustomTo(e.target.value)}
              className="h-7 w-[150px] text-xs"
              min={fromStr}
            />
            <span className="text-xs text-muted-foreground">
              ({Math.max(1, Math.round((range.to.getTime() - range.from.getTime()) / 86400000))}{" "}
              {Math.round((range.to.getTime() - range.from.getTime()) / 86400000) === 1
                ? "día"
                : "días"})
            </span>
          </div>
        ) : null}
      </div>
    </div>
  )
}
