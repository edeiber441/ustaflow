"use client"

import { useCallback, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { addMonths, startOfMonth } from "date-fns"

import { MonthToolbar } from "@/components/finances/month-toolbar"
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
import type { Movimiento } from "@/types/database"

interface FinanceViewProps {
  initialMonthISO: string
  initialMovimientos: Movimiento[]
  initialSummary: { ingresos: number; gastos: number; balance: number; count: number }
  initialTrend: MonthlyTrendPoint[]
}

export function FinanceView({
  initialMonthISO,
  initialMovimientos,
  initialSummary,
  initialTrend,
}: FinanceViewProps) {
  const router = useRouter()
  const [month, setMonth] = useState<Date>(() => new Date(initialMonthISO))
  const [movimientos, setMovimientos] = useState<Movimiento[]>(initialMovimientos)
  const [summary, setSummary] = useState(initialSummary)
  const [trend, setTrend] = useState<MonthlyTrendPoint[]>(initialTrend)
  const [, startTransition] = useTransition()

  const refresh = useCallback(async (anchor: Date) => {
    const from = startOfMonth(anchor).toISOString().slice(0, 10)
    const to = addMonths(startOfMonth(anchor), 1).toISOString().slice(0, 10)
    const [nextMov, nextSummary, nextTrend] = await Promise.all([
      listMovimientosAction(from, to),
      getMonthSummaryAction(from, to),
      getMonthlyTrendAction(6),
    ])
    setMovimientos(nextMov)
    setSummary(nextSummary)
    setTrend(nextTrend)
  }, [])

  const handleMonthChange = (newMonth: Date) => {
    setMonth(newMonth)
    startTransition(() => {
      refresh(newMonth).then(() => router.refresh())
    })
  }

  const handleChanged = () => {
    refresh(month).then(() => router.refresh())
  }

  return (
    <div className="space-y-6">
      <MonthToolbar month={month} onMonthChange={handleMonthChange} />
      <FinanceSummary
        ingresos={summary.ingresos}
        gastos={summary.gastos}
        balance={summary.balance}
        count={summary.count}
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <FinanceTrendChart data={trend} />
        </div>
        <FinanceDonut ingresos={summary.ingresos} gastos={summary.gastos} />
      </div>
      <MovementsTable movimientos={movimientos} onChanged={handleChanged} />
    </div>
  )
}
