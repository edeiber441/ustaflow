"use client"

import { formatCOP } from "@/lib/format"
import { cn } from "@/lib/utils"

interface FinanceDonutProps {
  ingresos: number
  gastos: number
  className?: string
}

const SIZE = 160
const STROKE = 16
const RADIUS = (SIZE - STROKE) / 2
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

export function FinanceDonut({ ingresos, gastos, className }: FinanceDonutProps) {
  const total = ingresos + gastos
  const ingPct = total > 0 ? ingresos / total : 0
  const gasPct = total > 0 ? gastos / total : 0

  const ingLength = ingPct * CIRCUMFERENCE
  const gasLength = gasPct * CIRCUMFERENCE
  const ingOffset = 0
  const gasOffset = CIRCUMFERENCE - ingLength

  const balance = ingresos - gastos
  const hasData = total > 0

  return (
    <div className={cn("rounded-lg border bg-card p-4", className)}>
      <p className="text-sm font-medium text-muted-foreground">
        Distribución del mes
      </p>

      <div className="mt-3 flex flex-col items-center gap-3 sm:flex-row sm:gap-6">
        <div className="relative" style={{ width: SIZE, height: SIZE }}>
          <svg
            width={SIZE}
            height={SIZE}
            viewBox={`0 0 ${SIZE} ${SIZE}`}
            className="-rotate-90"
            aria-label="Distribución de ingresos y gastos"
          >
            {/* Background ring */}
            <circle
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={RADIUS}
              fill="none"
              stroke="currentColor"
              strokeOpacity={0.08}
              strokeWidth={STROKE}
            />
            {/* Ingresos segment */}
            {hasData && ingresos > 0 ? (
              <circle
                cx={SIZE / 2}
                cy={SIZE / 2}
                r={RADIUS}
                fill="none"
                stroke="rgb(16 185 129)" // emerald-500
                strokeWidth={STROKE}
                strokeDasharray={`${ingLength} ${CIRCUMFERENCE}`}
                strokeDashoffset={-ingOffset}
                strokeLinecap="butt"
                style={{ transition: "stroke-dasharray 200ms ease" }}
              />
            ) : null}
            {/* Gastos segment */}
            {hasData && gastos > 0 ? (
              <circle
                cx={SIZE / 2}
                cy={SIZE / 2}
                r={RADIUS}
                fill="none"
                stroke="rgb(244 63 94)" // rose-500
                strokeWidth={STROKE}
                strokeDasharray={`${gasLength} ${CIRCUMFERENCE}`}
                strokeDashoffset={-gasOffset}
                strokeLinecap="butt"
                style={{ transition: "stroke-dasharray 200ms ease" }}
              />
            ) : null}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
              {balance >= 0 ? "Balance" : "Déficit"}
            </span>
            <span
              className={cn(
                "text-base font-semibold tabular-nums",
                balance >= 0 ? "text-emerald-600" : "text-rose-600"
              )}
            >
              {hasData
                ? `${balance >= 0 ? "+" : "−"}${formatCOP(Math.abs(balance))}`
                : "—"}
            </span>
          </div>
        </div>

        <div className="flex-1 space-y-2 text-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
              <span className="text-muted-foreground">Ingresos</span>
            </div>
            <div className="text-right">
              <p className="font-medium tabular-nums">{formatCOP(ingresos)}</p>
              {hasData ? (
                <p className="text-xs text-muted-foreground">
                  {(ingPct * 100).toFixed(0)}%
                </p>
              ) : null}
            </div>
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
              <span className="text-muted-foreground">Gastos</span>
            </div>
            <div className="text-right">
              <p className="font-medium tabular-nums">{formatCOP(gastos)}</p>
              {hasData ? (
                <p className="text-xs text-muted-foreground">
                  {(gasPct * 100).toFixed(0)}%
                </p>
              ) : null}
            </div>
          </div>
          {!hasData ? (
            <p className="text-xs text-muted-foreground">
              Registra ingresos y gastos para ver la distribución.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  )
}
