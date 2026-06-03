"use client"

import { useState } from "react"
import { formatCOP } from "@/lib/format"
import type { MonthlyTrendPoint } from "@/app/(dashboard)/finances/actions"
import { cn } from "@/lib/utils"

interface FinanceTrendChartProps {
  data: MonthlyTrendPoint[]
  className?: string
}

const HEIGHT = 240
const PADDING = { top: 16, right: 12, bottom: 32, left: 56 }

function formatAxis(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`
  if (value >= 1_000) return `${Math.round(value / 1_000)}K`
  return String(value)
}

function niceMax(value: number): number {
  if (value <= 0) return 100_000
  const magnitude = Math.pow(10, Math.floor(Math.log10(value)))
  const norm = value / magnitude
  let step: number
  if (norm <= 1) step = 1
  else if (norm <= 2) step = 2
  else if (norm <= 5) step = 5
  else step = 10
  return step * magnitude
}

export function FinanceTrendChart({ data, className }: FinanceTrendChartProps) {
  const [hover, setHover] = useState<number | null>(null)

  if (data.length === 0) {
    return (
      <div className={cn("rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground", className)}>
        Sin datos para mostrar.
      </div>
    )
  }

  const maxRaw = Math.max(
    1,
    ...data.flatMap((d) => [d.ingresos, d.gastos])
  )
  const max = niceMax(maxRaw)
  const hasData = data.some((d) => d.ingresos > 0 || d.gastos > 0)

  if (!hasData) {
    return (
      <div className={cn("rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground", className)}>
        Registra tu primer ingreso o gasto para ver la tendencia.
      </div>
    )
  }

  const ticks = 4
  const tickValues = Array.from({ length: ticks + 1 }, (_, i) => (max / ticks) * i)

  return (
    <div className={cn("rounded-lg border bg-card p-4", className)}>
      <div className="mb-2 flex items-center gap-4 text-xs">
        <div className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-emerald-500" />
          <span className="text-muted-foreground">Ingresos</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-rose-500" />
          <span className="text-muted-foreground">Gastos</span>
        </div>
      </div>

      <div className="relative">
        <svg
          viewBox={`0 0 600 ${HEIGHT}`}
          preserveAspectRatio="none"
          className="h-[240px] w-full"
          aria-label="Tendencia de ingresos y gastos"
        >
          {/* Gridlines */}
          {tickValues.map((tv, i) => {
            const y =
              PADDING.top +
              ((HEIGHT - PADDING.top - PADDING.bottom) * (ticks - i)) / ticks
            return (
              <g key={`grid-${i}`}>
                <line
                  x1={PADDING.left}
                  x2={600 - PADDING.right}
                  y1={y}
                  y2={y}
                  stroke="currentColor"
                  strokeOpacity={0.08}
                  strokeWidth={1}
                />
                <text
                  x={PADDING.left - 8}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-muted-foreground"
                  style={{ fontSize: 10 }}
                >
                  {formatAxis(tv)}
                </text>
              </g>
            )
          })}

          {/* Bars */}
          {data.map((d, i) => {
            const slotWidth = (600 - PADDING.left - PADDING.right) / data.length
            const barWidth = Math.min(28, slotWidth * 0.35)
            const groupX = PADDING.left + slotWidth * i + slotWidth / 2
            const chartH = HEIGHT - PADDING.top - PADDING.bottom
            const ingH = (d.ingresos / max) * chartH
            const gasH = (d.gastos / max) * chartH

            const isHover = hover === i
            return (
              <g
                key={d.key}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                tabIndex={0}
                style={{ cursor: "pointer" }}
              >
                {/* Hit area */}
                <rect
                  x={groupX - slotWidth / 2}
                  y={PADDING.top}
                  width={slotWidth}
                  height={chartH}
                  fill="transparent"
                />
                {/* Income bar */}
                {d.ingresos > 0 ? (
                  <rect
                    x={groupX - barWidth - 2}
                    y={PADDING.top + chartH - ingH}
                    width={barWidth}
                    height={ingH}
                    rx={3}
                    className="fill-emerald-500"
                    opacity={isHover ? 1 : 0.85}
                  />
                ) : null}
                {/* Expense bar */}
                {d.gastos > 0 ? (
                  <rect
                    x={groupX + 2}
                    y={PADDING.top + chartH - gasH}
                    width={barWidth}
                    height={gasH}
                    rx={3}
                    className="fill-rose-500"
                    opacity={isHover ? 1 : 0.85}
                  />
                ) : null}
                {/* Month label */}
                <text
                  x={groupX}
                  y={HEIGHT - PADDING.bottom + 18}
                  textAnchor="middle"
                  className={cn(
                    "fill-muted-foreground",
                    isHover && "fill-foreground"
                  )}
                  style={{ fontSize: 11, fontWeight: isHover ? 600 : 400 }}
                >
                  {d.shortLabel}
                </text>
                {/* Balance annotation when hovering */}
                {isHover ? (
                  <text
                    x={groupX}
                    y={PADDING.top - 4}
                    textAnchor="middle"
                    className={cn(
                      d.balance >= 0 ? "fill-emerald-600" : "fill-rose-600"
                    )}
                    style={{ fontSize: 11, fontWeight: 600 }}
                  >
                    {d.balance >= 0 ? "+" : "−"}
                    {formatCOP(Math.abs(d.balance))}
                  </text>
                ) : null}
              </g>
            )
          })}
        </svg>

        {hover !== null && data[hover] ? (
          <div
            className="pointer-events-none absolute left-1/2 top-1 z-20 -translate-x-1/2 -translate-y-full rounded-md border bg-popover px-3 py-2 text-xs shadow-md"
            aria-live="polite"
          >
            <p className="mb-1 font-medium">{data[hover].longLabel}</p>
            <p className="text-emerald-600">↑ {formatCOP(data[hover].ingresos)}</p>
            <p className="text-rose-600">↓ {formatCOP(data[hover].gastos)}</p>
            <p
              className={cn(
                "mt-1 border-t pt-1 font-medium",
                data[hover].balance >= 0 ? "text-emerald-700" : "text-rose-700"
              )}
            >
              Balance: {data[hover].balance >= 0 ? "+" : "−"}
              {formatCOP(Math.abs(data[hover].balance))}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  )
}
