"use client"

import { useCallback, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { format } from "date-fns"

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

  // FIX (race condition): cada refresh recibe un id incremental. Solo la
  // respuesta del refresh MÁS RECIENTE puede escribir el estado. Si el
  // usuario cambia de mes rápido, las respuestas tardías se descartan en
  // lugar de pisar el periodo ya seleccionado.
  const requestId = useRef(0)

  const refresh = useCallback(
    async (target: PeriodRange) => {
      const myId = ++requestId.current
      // FIX (UTC): fecha en zona local, no toISOString().
      const from = format(target.from, "yyyy-MM-dd")
      const to = format(target.to, "yyyy-MM-dd")
      const [nextMov, nextSummary, nextTrend] = await Promise.all([
        listMovimientosAction(from, to),
        getMonthSummaryAction(from, to),
        getMonthlyTrendAction(6),
      ])
      // Descartar si llegó una petición más nueva mientras esperábamos.
      if (myId !== requestId.current) return
      setMovimientos(nextMov)
      setSummary(nextSummary)
      setTrend(nextTrend)
    },
    [],
  )

  const handleRangeChange = (next: PeriodRange) => {
    setRange(next)
    // FIX (#4): refresh() ya re-trae todo vía server actions y hace setState;
    // router.refresh() repetía las mismas queries del RSC. Lo quitamos.
    startTransition(() => {
      void refresh(next)
    })
  }

  const handleChanged = () => {
    // Tras crear/editar/eliminar un movimiento, refrescamos el periodo
    // actual y también el RSC (para mantener server y client en sync).
    startTransition(() => {
      refresh(range).then(() => router.refresh())
    })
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
