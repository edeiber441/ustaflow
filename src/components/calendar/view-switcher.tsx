"use client"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export type CalendarViewMode = "week" | "month" | "agenda"

interface ViewSwitcherProps {
  value: CalendarViewMode
  onChange: (mode: CalendarViewMode) => void
  className?: string
}

const OPTIONS: { value: CalendarViewMode; label: string }[] = [
  { value: "week", label: "Semana" },
  { value: "month", label: "Mes" },
  { value: "agenda", label: "Agenda" },
]

export function ViewSwitcher({ value, onChange, className }: ViewSwitcherProps) {
  return (
    <div
      role="tablist"
      aria-label="Vista de calendario"
      className={cn(
        "inline-flex items-center rounded-md border bg-card p-0.5",
        className,
      )}
    >
      {OPTIONS.map((opt) => {
        const active = opt.value === value
        return (
          <Button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            variant={active ? "default" : "ghost"}
            size="sm"
            onClick={() => onChange(opt.value)}
            className={cn(
              "h-7 rounded-sm px-3 text-xs",
              active ? "" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {opt.label}
          </Button>
        )
      })}
    </div>
  )
}
