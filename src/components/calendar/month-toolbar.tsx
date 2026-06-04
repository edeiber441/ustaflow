"use client"

import { addMonths, format, isSameMonth, startOfMonth } from "date-fns"
import { es } from "date-fns/locale"
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface MonthToolbarProps {
  monthAnchor: Date
  onMonthChange: (newAnchor: Date) => void
  totalCitas: number
}

export function MonthToolbar({
  monthAnchor,
  onMonthChange,
  totalCitas,
}: MonthToolbarProps) {
  const today = new Date()
  const isCurrentMonth = isSameMonth(today, monthAnchor)

  const goPrev = () => onMonthChange(addMonths(monthAnchor, -1))
  const goNext = () => onMonthChange(addMonths(monthAnchor, 1))
  const goToday = () => onMonthChange(startOfMonth(today))

  const label = format(monthAnchor, "LLLL yyyy", { locale: es })
  const display = label.charAt(0).toUpperCase() + label.slice(1)

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
          <CalendarIcon className="h-5 w-5" />
          {display}
        </h2>
        <p className="text-xs text-muted-foreground">
          {totalCitas === 0
            ? "Sin citas este mes"
            : `${totalCitas} cita${totalCitas === 1 ? "" : "s"} este mes`}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={goToday}
          className={cn(isCurrentMonth && "font-semibold")}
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
            aria-label="Mes anterior"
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
            aria-label="Mes siguiente"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  )
}
