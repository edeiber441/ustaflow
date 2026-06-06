"use client"

import { useMemo, useState, useTransition } from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { format, parseISO } from "date-fns"
import { es } from "date-fns/locale"
import {
  Archive,
  ArchiveRestore,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  Plus,
  Search,
  X,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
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
import {
  bulkArchiveFacturasAction,
  bulkRestoreFacturasAction,
  type ActionResult,
} from "@/app/(dashboard)/invoices/actions"
import { formatCOP } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Cliente, Factura, EstadoFactura } from "@/types/database"

interface InvoicesTableProps {
  facturas: Factura[]
  clientes: Cliente[]
  showArchived: boolean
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

export function InvoicesTable({
  facturas,
  clientes,
  showArchived,
}: InvoicesTableProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [, startTransition] = useTransition()

  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState<"todos" | EstadoFactura>("todos")
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [bulkBusy, setBulkBusy] = useState(false)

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

  // Para bulk select, solo consideramos las activas (en modo normal) o
  // todas las mostradas (en modo archivado). Las archivadas no son visibles
  // cuando showArchived=false.
  const filteredActive = useMemo(
    () => filtered.filter((f) => f.deleted_at === null),
    [filtered]
  )

  const visibleActiveIds = useMemo(
    () => filteredActive.map((f) => f.id),
    [filteredActive]
  )
  const allVisibleActiveSelected =
    visibleActiveIds.length > 0 &&
    visibleActiveIds.every((id) => selected.has(id))
  const someVisibleActiveSelected =
    !allVisibleActiveSelected &&
    visibleActiveIds.some((id) => selected.has(id))

  const toggleOne = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  const toggleAllVisibleActive = () => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (allVisibleActiveSelected) {
        for (const id of visibleActiveIds) next.delete(id)
      } else {
        for (const id of visibleActiveIds) next.add(id)
      }
      return next
    })
  }
  const clearSelection = () => setSelected(new Set())

  const toggleShowArchived = () => {
    const params = new URLSearchParams(searchParams.toString())
    if (showArchived) params.delete("archived")
    else params.set("archived", "1")
    const qs = params.toString()
    startTransition(() => {
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
      clearSelection()
    })
  }

  const runBulk = (action: "archive" | "restore", ids: string[]) => {
    if (ids.length === 0) return
    setBulkBusy(true)
    const promise: Promise<ActionResult> =
      action === "archive"
        ? bulkArchiveFacturasAction(ids)
        : bulkRestoreFacturasAction(ids)
    promise.then((result) => {
      setBulkBusy(false)
      if (result.ok) {
        toast.success(result.message)
        clearSelection()
        router.refresh()
      } else {
        toast.error(result.message || "Operación fallida")
      }
    })
  }

  const anySelection = selected.size > 0
  const bulkMode: "archive" | "restore" | null = showArchived
    ? anySelection
      ? "restore"
      : null
    : anySelection
      ? "archive"
      : null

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
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="xl"
            onClick={toggleShowArchived}
            aria-pressed={showArchived}
            title={showArchived ? "Ocultar archivadas" : "Mostrar archivadas"}
          >
            {showArchived ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
            {showArchived ? "Ocultar archivadas" : "Mostrar archivadas"}
          </Button>
          <Button
            type="button"
            size="xl"
            onClick={() => router.push("/invoices/new")}
          >
            <Plus className="h-4 w-4" />
            Nueva factura
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox
                  checked={
                    allVisibleActiveSelected
                      ? true
                      : someVisibleActiveSelected
                        ? "indeterminate"
                        : false
                  }
                  onCheckedChange={toggleAllVisibleActive}
                  disabled={visibleActiveIds.length === 0}
                  aria-label="Seleccionar todas las facturas visibles"
                />
              </TableHead>
              <TableHead>Número</TableHead>
              <TableHead className="hidden sm:table-cell">Fecha</TableHead>
              <TableHead>Cliente</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead className="hidden md:table-cell">Estado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableEmpty colSpan={6}>
                <div className="flex flex-col items-center gap-2 py-6 text-center">
                  <FileText className="h-8 w-8 text-muted-foreground/60" />
                  {facturas.length === 0 ? (
                    showArchived ? (
                      <>
                        <p className="text-sm font-medium text-foreground">
                          No tienes facturas archivadas
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Vuelve a la vista normal para ver tus facturas
                          activas.
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-sm font-medium text-foreground">
                          Aún no tienes facturas
                        </p>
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
                    )
                  ) : (
                    <p className="text-sm font-medium text-foreground">
                      Ninguna factura coincide con tu filtro
                    </p>
                  )}
                </div>
              </TableEmpty>
            ) : (
              filtered.map((f) => {
                const cliente = f.cliente_id
                  ? clientesMap.get(f.cliente_id)
                  : null
                const estado = ESTADO_BADGE[f.estado]
                const isArchived = f.deleted_at !== null
                const isChecked = selected.has(f.id)
                return (
                  <TableRow
                    key={f.id}
                    data-state={isChecked ? "selected" : undefined}
                    className={cn(
                      !isArchived && "cursor-pointer",
                      isArchived && "opacity-60"
                    )}
                    onClick={(e) => {
                      // No navegar si el click es sobre el checkbox o la fila está archivada
                      // (click en fila archivada no navega — debe restaurar explícitamente).
                      if (isArchived) return
                      const target = e.target as HTMLElement
                      if (target.closest("[data-checkbox-cell]")) return
                      router.push(`/invoices/${f.id}`)
                    }}
                  >
                    <TableCell data-checkbox-cell className="w-10">
                      <Checkbox
                        checked={isChecked}
                        onCheckedChange={() => toggleOne(f.id)}
                        aria-label={`Seleccionar factura ${f.numero}`}
                        onClick={(e) => e.stopPropagation()}
                      />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/invoices/${f.id}`}
                          className="font-mono font-medium text-foreground hover:underline"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {f.numero}
                        </Link>
                        {isArchived ? (
                          <span
                            className="inline-flex items-center gap-1 rounded-full border border-muted-foreground/30 bg-muted px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground"
                            title={`Archivada el ${new Date(f.deleted_at!).toLocaleDateString()}`}
                          >
                            <Archive className="h-3 w-3" />
                            Archivada
                          </span>
                        ) : null}
                      </div>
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
              {showArchived ? " (incluyendo archivadas)" : ""}
            </span>
            {anySelection ? (
              <span className="text-foreground">
                {selected.size} seleccionada
                {selected.size === 1 ? "" : "s"}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {bulkMode ? (
        <div
          role="region"
          aria-label="Acciones en bloque"
          className="fixed inset-x-0 bottom-6 z-50 mx-auto flex max-w-xl items-center justify-between gap-3 rounded-full border border-border bg-card px-5 py-3 shadow-lg"
          style={{ left: "50%", transform: "translateX(-50%)" }}
        >
          <div className="flex items-center gap-2 text-sm">
            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-2 text-xs font-semibold text-primary-foreground">
              {selected.size}
            </span>
            <span className="text-foreground">
              {selected.size === 1 ? "seleccionada" : "seleccionadas"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={clearSelection}
              disabled={bulkBusy}
            >
              <X className="h-4 w-4" />
              Cancelar
            </Button>
            {bulkMode === "archive" ? (
              <Button
                type="button"
                size="sm"
                onClick={() => runBulk("archive", Array.from(selected))}
                disabled={bulkBusy}
              >
                {bulkBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Archive className="h-4 w-4" />
                )}
                Archivar {selected.size}
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                onClick={() => runBulk("restore", Array.from(selected))}
                disabled={bulkBusy}
              >
                {bulkBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ArchiveRestore className="h-4 w-4" />
                )}
                Restaurar {selected.size}
              </Button>
            )}
          </div>
        </div>
      ) : null}
    </div>
  )
}
