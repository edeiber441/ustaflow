"use client"

import { addDays, endOfWeek, format, startOfWeek, isSameWeek } from "date-fns"
import { es } from "date-fns/locale"
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface WeekToolbarProps {
  weekStart: Date
  onWeekChange: (newWeekStart: Date) => void
  totalCitas: number
}

export function WeekToolbar({ weekStart, onWeekChange, totalCitas }: WeekToolbarProps) {
  const weekEnd = endOfWeek(weekStart, { weekStartsOn: 1 })
  const today = new Date()
  const isCurrentWeek = isSameWeek(today, weekStart, { weekStartsOn: 1 })

  const goPrev = () => onWeekChange(addDays(weekStart, -7))
  const goNext = () => onWeekChange(addDays(weekStart, 7))
  const goToday = () => onWeekChange(startOfWeek(today, { weekStartsOn: 1 }))

  // Mostrar el rango: "2 — 8 de junio, 2026" o si es el mismo mes, sin repetir mes
  const sameMonth = weekStart.getMonth() === weekEnd.getMonth()
  const rangeLabel = sameMonth
    ? `${format(weekStart, "d", { locale: es })} – ${format(weekEnd, "d 'de' MMMM, yyyy", { locale: es })}`
    : `${format(weekStart, "d MMM", { locale: es })} – ${format(weekEnd, "d MMM, yyyy", { locale: es })}`

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
          <CalendarIcon className="h-5 w-5" />
          {rangeLabel.charAt(0).toUpperCase() + rangeLabel.slice(1)}
        </h2>
        <p className="text-xs text-muted-foreground">
          {totalCitas === 0
            ? "Sin citas esta semana"
            : `${totalCitas} cita${totalCitas === 1 ? "" : "s"} esta semana`}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={goToday}
          className={cn(isCurrentWeek && "font-semibold")}
        >
          Hoy
        </Button>
        <div className="flex items-center rounded-md border bg-card">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={goPrev}
            className="h-8 w-8 rounded-r-none"
            aria-label="Semana anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="h-8 w-px bg-border" />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={goNext}
            className="h-8 w-8 rounded-l-none"
            aria-label="Semana siguiente"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  )
}
