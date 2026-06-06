"use client"

import { useRef, useState, useTransition } from "react"
import { format, startOfMonth } from "date-fns"
import { BadgePercent, UserCircle2, Users } from "lucide-react"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatCOP } from "@/lib/format"
import { PeriodToolbar, type PeriodRange } from "@/components/shared/period-toolbar"
import {
  listComisionesAction,
  type ComisionesSummary,
} from "@/app/(dashboard)/commissions/actions"

interface ComissionsViewProps {
  initialRange: PeriodRange
  initialSummary: ComisionesSummary
  isOwner: boolean
}

function defaultRange(): PeriodRange {
  const from = startOfMonth(new Date())
  const to = new Date(from)
  to.setMonth(to.getMonth() + 1)
  return { from, to, preset: "month", anchor: from }
}

function fmtPct(n: number): string {
  if (!Number.isFinite(n) || n === 0) return "—"
  return `${Number(n).toFixed(2)}%`
}

export function ComissionsView({
  initialRange,
  initialSummary,
  isOwner,
}: ComissionsViewProps) {
  const [range, setRange] = useState<PeriodRange>(initialRange ?? defaultRange())
  const [summary, setSummary] = useState<ComisionesSummary>(initialSummary)
  const [isPending, startTransition] = useTransition()
  // Guarda contra race condition: si el usuario cambia de periodo rápido,
  // la respuesta más vieja podría llegar después y pisar la actual.
  const requestId = useRef(0)

  function refresh(target: PeriodRange) {
    const myId = ++requestId.current
    const from = format(target.from, "yyyy-MM-dd")
    const to = format(target.to, "yyyy-MM-dd")
    startTransition(async () => {
      const next = await listComisionesAction(from, to)
      if (myId !== requestId.current) return
      setSummary(next)
    })
  }

  function handleRangeChange(next: PeriodRange) {
    setRange(next)
    refresh(next)
  }

  // El worker ve "Mis comisiones". El owner ve la lista global.
  const pageTitle = isOwner ? "Comisiones" : "Mis comisiones"
  const pageDescription = isOwner
    ? "Comisiones generadas por todos los colaboradores en el periodo."
    : `Tu resumen de comisiones${summary.selfTrabajadorNombre ? ` · ${summary.selfTrabajadorNombre}` : ""}.`
  const scopeLabel = isOwner
    ? { icon: Users, text: "Todos los colaboradores" }
    : { icon: UserCircle2, text: "Solo tú" }
  const ScopeIcon = scopeLabel.icon

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <PeriodToolbar range={range} onChange={handleRangeChange} />
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md border bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground">
            <ScopeIcon className="h-3.5 w-3.5" />
            {scopeLabel.text}
          </span>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Base comisionable
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-mono text-2xl font-semibold tabular-nums">
              {formatCOP(summary.totalBase)}
            </p>
            <p className="text-xs text-muted-foreground">
              {isOwner
                ? "Total facturado con colaborador asignado"
                : "Total facturado con tu asignación"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Comisiones ganadas
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-mono text-2xl font-semibold tabular-nums">
              {formatCOP(summary.totalComision)}
            </p>
            <p className="text-xs text-muted-foreground">
              {summary.totalServicios} servicio(s) · {summary.totalProductos}{" "}
              producto(s)
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Equivalencia
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-mono text-2xl font-semibold tabular-nums">
              {summary.totalBase > 0
                ? `${((summary.totalComision / summary.totalBase) * 100).toFixed(1)}%`
                : "—"}
            </p>
            <p className="text-xs text-muted-foreground">
              Comisión efectiva sobre la base
            </p>
          </CardContent>
        </Card>
      </div>

      {isOwner ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Por colaborador</CardTitle>
          </CardHeader>
          <CardContent>
            {summary.byTrabajador.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No hay comisiones generadas en este periodo.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Colaborador</TableHead>
                    <TableHead className="text-right">% Servicio</TableHead>
                    <TableHead className="text-right">% Producto</TableHead>
                    <TableHead className="text-right">Servicios</TableHead>
                    <TableHead className="text-right">Productos</TableHead>
                    <TableHead className="text-right">Base</TableHead>
                    <TableHead className="text-right">Comisión</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {summary.byTrabajador.map((t) => (
                    <TableRow key={t.trabajadorId}>
                      <TableCell className="font-medium">{t.trabajador}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        {fmtPct(t.comisionPctServicio)}
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        {fmtPct(t.comisionPctProducto)}
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        {t.servicios}
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        {t.productos}
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        {formatCOP(t.base)}
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums font-semibold">
                        {formatCOP(t.comision)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <BadgePercent className="h-4 w-4" />
            Detalle por factura
          </CardTitle>
        </CardHeader>
        <CardContent>
          {summary.rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Sin líneas de comisión en el periodo.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Factura</TableHead>
                  {isOwner ? <TableHead>Colaborador</TableHead> : null}
                  <TableHead>Tipo</TableHead>
                  <TableHead>Servicio/Producto</TableHead>
                  <TableHead className="text-right">Base</TableHead>
                  <TableHead className="text-right">%</TableHead>
                  <TableHead className="text-right">Comisión</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {summary.rows.map((r) => (
                  <TableRow key={r.linea_id}>
                    <TableCell className="font-mono tabular-nums text-xs">
                      {r.fecha}
                    </TableCell>
                    <TableCell>
                      <span className="font-mono text-xs">{r.numero}</span>
                    </TableCell>
                    {isOwner ? <TableCell>{r.trabajador}</TableCell> : null}
                    <TableCell className="text-xs uppercase tracking-wide text-muted-foreground">
                      {r.linea_tipo}
                    </TableCell>
                    <TableCell className="max-w-[260px] truncate">
                      {r.monto_servicio > 0
                        ? formatCOP(Number(r.monto_servicio))
                        : ""}
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {formatCOP(Number(r.monto_servicio))}
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {r.linea_tipo === "servicio"
                        ? fmtPct(r.comision_pct_servicio)
                        : fmtPct(r.comision_pct_producto)}
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums font-semibold">
                      {formatCOP(Number(r.comision))}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {isPending ? (
        <p className="text-xs text-muted-foreground">Cargando…</p>
      ) : null}

      <p className="sr-only">{pageTitle}</p>
      <p className="sr-only">{pageDescription}</p>
    </div>
  )
}
