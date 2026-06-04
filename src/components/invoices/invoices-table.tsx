"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { format, parseISO } from "date-fns"
import { es } from "date-fns/locale"
import { FileText, Plus, Search } from "lucide-react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { formatCOP } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Cliente, Factura, EstadoFactura } from "@/types/database"

interface InvoicesTableProps {
  facturas: Factura[]
  clientes: Cliente[]
}

const ESTADO_FILTERS: { value: "todos" | EstadoFactura; label: string }[] = [
  { value: "todos", label: "Todos los estados" },
  { value: "emitida", label: "Emitida" },
  { value: "pagada", label: "Pagada" },
  { value: "no_pagada", label: "No pagada" },
]

const ESTADO_BADGE: Record<
  EstadoFactura,
  { label: string; className: string }
> = {
  emitida: {
    label: "Emitida",
    className: "border-foreground/30 bg-foreground/10 text-foreground",
  },
  pagada: {
    label: "Pagada",
    className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  no_pagada: {
    label: "No pagada",
    className: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  },
}

function formatDate(iso: string): string {
  return format(parseISO(iso), "d MMM yyyy", { locale: es })
}

export function InvoicesTable({ facturas, clientes }: InvoicesTableProps) {
  const router = useRouter()
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState<"todos" | EstadoFactura>("todos")

  const clientesMap = useMemo(() => {
    const m = new Map<string, Cliente>()
    for (const c of clientes) m.set(c.id, c)
    return m
  }, [clientes])

  const filtered = useMemo(() => {
    let list = facturas
    if (filter !== "todos") {
      list = list.filter((f) => f.estado === filter)
    }
    const q = query.trim().toLowerCase()
    if (q) {
      list = list.filter((f) => {
        const clienteNombre = f.cliente_id
          ? clientesMap.get(f.cliente_id)?.nombre ?? ""
          : ""
        return (
          f.numero.toLowerCase().includes(q) ||
          clienteNombre.toLowerCase().includes(q)
        )
      })
    }
    return list
  }, [facturas, filter, query, clientesMap])

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar facturas por número o cliente…"
              className="pl-9"
            />
          </div>
          <Select
            value={filter}
            onValueChange={(v) => setFilter(v as "todos" | EstadoFactura)}
          >
            <SelectTrigger className="w-full sm:w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ESTADO_FILTERS.map((f) => (
                <SelectItem key={f.value} value={f.value}>
                  {f.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button type="button" size="xl" onClick={() => router.push("/invoices/new")}>
          <Plus className="h-4 w-4" />
          Nueva factura
        </Button>
      </div>

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Número</TableHead>
              <TableHead className="hidden sm:table-cell">Fecha</TableHead>
              <TableHead>Cliente</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead className="hidden md:table-cell">Estado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableEmpty colSpan={5}>
                <div className="flex flex-col items-center gap-2 py-6 text-center">
                  <FileText className="h-8 w-8 text-muted-foreground/60" />
                  <p className="text-sm font-medium text-foreground">
                    {facturas.length === 0
                      ? "Aún no tienes facturas"
                      : "Ninguna factura coincide con tu filtro"}
                  </p>
                  {facturas.length === 0 ? (
                    <>
                      <p className="text-xs text-muted-foreground">
                        Crea tu primera factura con líneas de detalle.
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        className="mt-2"
                        onClick={() => router.push("/invoices/new")}
                      >
                        <Plus className="mr-2 h-4 w-4" />
                        Crear la primera
                      </Button>
                    </>
                  ) : null}
                </div>
              </TableEmpty>
            ) : (
              filtered.map((f) => {
                const cliente = f.cliente_id
                  ? clientesMap.get(f.cliente_id)
                  : null
                const estado = ESTADO_BADGE[f.estado]
                return (
                  <TableRow
                    key={f.id}
                    className="cursor-pointer"
                    onClick={() => router.push(`/invoices/${f.id}`)}
                  >
                    <TableCell>
                      <Link
                        href={`/invoices/${f.id}`}
                        className="font-mono font-medium text-foreground hover:underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {f.numero}
                      </Link>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell text-muted-foreground">
                      {formatDate(f.fecha_emision)}
                    </TableCell>
                    <TableCell>
                      <span
                        className={cn(
                          !cliente && "italic text-muted-foreground"
                        )}
                      >
                        {cliente?.nombre ?? "Sin cliente"}
                      </span>
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold tabular-nums text-foreground">
                      {formatCOP(Number(f.total))}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <Badge
                        variant="outline"
                        className={cn("border", estado.className)}
                      >
                        {estado.label}
                      </Badge>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
        {filtered.length > 0 ? (
          <div className="flex items-center justify-between border-t border-border px-6 py-4 text-label-sm text-muted-foreground font-label-sm">
            <span>
              Mostrando {filtered.length} de {facturas.length} facturas
            </span>
          </div>
        ) : null}
      </div>
    </div>
  )
}
