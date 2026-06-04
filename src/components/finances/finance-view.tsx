"use client"

import { useCallback, useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import { PeriodToolbar, type PeriodRange } from "@/components/shared/period-toolbar"
import { FinanceSummary } from "@/components/finances/finance-summary"
import { FinanceDonut } from "@/components/finances/finance-donut"
import { FinanceTrendChart } from "@/components/finances/finance-trend-chart"
import { MovementsTable } from "@/components/finances/movements-table"
import {
  getMonthlyTrendAction,
  getMonthSummaryAction,
  listMovimientosAction,
  type MonthlyTrendPoint,
} from "@/app/(dashboard)/finances/actions"
import type { Movimiento, Producto } from "@/types/database"

interface FinanceViewProps {
  initialRange: PeriodRange
  initialMovimientos: Movimiento[]
  initialSummary: {
    ingresos: number
    gastos: number
    balance: number
    gananciaNeta: number
    count: number
  }
  initialTrend: MonthlyTrendPoint[]
  initialProductos: Producto[]
}

export function FinanceView({
  initialRange,
  initialMovimientos,
  initialSummary,
  initialTrend,
  initialProductos,
}: FinanceViewProps) {
  const router = useRouter()
  const [range, setRange] = useState<PeriodRange>(initialRange)
  const [movimientos, setMovimientos] = useState<Movimiento[]>(initialMovimientos)
  const [summary, setSummary] = useState(initialSummary)
  const [trend, setTrend] = useState<MonthlyTrendPoint[]>(initialTrend)
  const [productos] = useState<Producto[]>(initialProductos)
  const [, startTransition] = useTransition()

  const refresh = useCallback(
    async (target: PeriodRange) => {
      const from = target.from.toISOString().slice(0, 10)
      const to = target.to.toISOString().slice(0, 10)
      const [nextMov, nextSummary, nextTrend] = await Promise.all([
        listMovimientosAction(from, to),
        getMonthSummaryAction(from, to),
        getMonthlyTrendAction(6),
      ])
      setMovimientos(nextMov)
      setSummary(nextSummary)
      setTrend(nextTrend)
    },
    [],
  )

  const handleRangeChange = (next: PeriodRange) => {
    setRange(next)
    startTransition(() => {
      refresh(next).then(() => router.refresh())
    })
  }

  const handleChanged = () => {
    refresh(range).then(() => router.refresh())
  }

  return (
    <div className="space-y-6">
      <PeriodToolbar range={range} onChange={handleRangeChange} />
      <FinanceSummary
        ingresos={summary.ingresos}
        gastos={summary.gastos}
        balance={summary.balance}
        gananciaNeta={summary.gananciaNeta}
        count={summary.count}
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <FinanceTrendChart data={trend} />
        </div>
        <FinanceDonut ingresos={summary.ingresos} gastos={summary.gastos} />
      </div>
      <MovementsTable
        movimientos={movimientos}
        productos={productos}
        onChanged={handleChanged}
      />
    </div>
  )
}
