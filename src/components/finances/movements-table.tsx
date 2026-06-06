"use client"

import { useMemo, useState } from "react"
import { format, parseISO } from "date-fns"
import { es } from "date-fns/locale"
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Pencil,
  Plus,
  Search,
  Wallet,
  Package,
} from "lucide-react"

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
import { MovementFormDialog } from "@/components/finances/movement-form-dialog"
import { formatCOPDecimal } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Movimiento, Producto } from "@/types/database"

interface MovementsTableProps {
  movimientos: Movimiento[]
  productos: Producto[]
  onChanged?: () => void
}

type FilterType = "todos" | "ingreso" | "gasto"

function formatDate(iso: string): string {
  return format(parseISO(iso), "EEE d MMM", { locale: es })
}

export function MovementsTable({
  movimientos,
  productos,
  onChanged,
}: MovementsTableProps) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Movimiento | undefined>(undefined)
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState<FilterType>("todos")

  const productosById = useMemo(() => {
    const m = new Map<string, Producto>()
    for (const p of productos) m.set(p.id, p)
    return m
  }, [productos])

  const filtered = useMemo(() => {
    let list = movimientos
    if (filter !== "todos") {
      list = list.filter((m) => m.tipo === filter)
    }
    const q = query.trim().toLowerCase()
    if (q) {
      list = list.filter((m) =>
        (m.descripcion ?? "").toLowerCase().includes(q)
      )
    }
    return list
  }, [movimientos, query, filter])

  const openCreate = () => {
    setEditing(undefined)
    setOpen(true)
  }

  const openEdit = (m: Movimiento) => {
    setEditing(m)
    setOpen(true)
  }
  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) setEditing(undefined)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar movimientos por descripción…"
              className="pl-9"
            />
          </div>
          <Select value={filter} onValueChange={(v) => setFilter(v as FilterType)}>
            <SelectTrigger className="w-full sm:w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos</SelectItem>
              <SelectItem value="ingreso">Solo ingresos</SelectItem>
              <SelectItem value="gasto">Solo gastos</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-3">
          <Button type="button" size="xl" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Nuevo movimiento
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Fecha</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead className="hidden sm:table-cell">Descripción</TableHead>
              <TableHead className="hidden md:table-cell">Producto</TableHead>
              <TableHead className="text-right">Monto</TableHead>
              <TableHead className="w-16 text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableEmpty colSpan={6}>
                <div className="flex flex-col items-center gap-2 py-6 text-center">
                  <Wallet className="h-8 w-8 text-muted-foreground/60" />
                  <p className="text-sm font-medium text-foreground">
                    {movimientos.length === 0
                      ? "Sin movimientos en el mes"
                      : "Ningún movimiento coincide con tu filtro"}
                  </p>
                  {movimientos.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Empieza registrando un ingreso o gasto.
                    </p>
                  ) : null}
                  {movimientos.length === 0 ? (
                    <Button
                      type="button"
                      size="sm"
                      className="mt-2"
                      onClick={openCreate}
                    >
                      <Plus className="mr-2 h-4 w-4" />
                      Crear el primero
                    </Button>
                  ) : null}
                </div>
              </TableEmpty>
            ) : (
              filtered.map((m) => {
                const isIngreso = m.tipo === "ingreso"
                const producto = m.producto_id
                  ? productosById.get(m.producto_id)
                  : null
                // Si el producto fue borrado del inventario, `producto_id`
                // quedó NULL (FK on delete set null) y `producto` es undefined.
                // Mostramos el snapshot `producto_nombre` con un indicador
                // visual de "eliminado" para que el gasto siga siendo legible.
                const snapshotNombre = !producto
                  ? m.producto_nombre ?? null
                  : null
                const esAuto = m.origen === "factura"
                return (
                  <TableRow key={m.id}>
                    <TableCell className="text-sm text-muted-foreground">
                      {formatDate(m.fecha)}
                    </TableCell>
                    <TableCell>
                      {isIngreso ? (
                        <Badge
                          variant="outline"
                          className="gap-1 border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        >
                          <ArrowUpCircle className="h-3 w-3" />
                          {esAuto ? "Auto" : "Ingreso"}
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="gap-1 border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                        >
                          <ArrowDownCircle className="h-3 w-3" />
                          Gasto
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="hidden sm:table-cell max-w-md truncate text-muted-foreground">
                      {m.descripcion || "—"}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      {producto ? (
                        <span className="inline-flex items-center gap-1.5 rounded-md bg-muted/50 px-2 py-0.5 text-xs">
                          <Package className="h-3 w-3 text-muted-foreground" />
                          {producto.nombre}
                          {m.cantidad > 0 ? (
                            <span className="font-mono tabular-nums text-muted-foreground">
                              +{Number(m.cantidad)}
                            </span>
                          ) : null}
                        </span>
                      ) : snapshotNombre ? (
                        <span
                          className="inline-flex items-center gap-1.5 rounded-md border border-dashed border-muted-foreground/30 bg-muted/20 px-2 py-0.5 text-xs text-muted-foreground line-through decoration-1"
                          title="Este producto fue borrado del inventario. Se muestra el último nombre conocido."
                        >
                          <Package className="h-3 w-3" />
                          {snapshotNombre}
                          {m.cantidad > 0 ? (
                            <span className="font-mono tabular-nums">
                              +{Number(m.cantidad)}
                            </span>
                          ) : null}
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "text-right font-mono font-semibold tabular-nums",
                        isIngreso
                          ? "text-emerald-600"
                          : "text-rose-600"
                      )}
                    >
                      {isIngreso ? "+" : "−"}
                      {formatCOPDecimal(Number(m.monto))}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Editar movimiento"
                        onClick={() => openEdit(m)}
                        className="opacity-0 transition-opacity group-hover/row:opacity-100"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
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
              Mostrando {filtered.length} de {movimientos.length} movimientos
            </span>
          </div>
        ) : null}
      </div>

      <MovementFormDialog
        key={editing?.id ?? "new"}
        open={open}
        onOpenChange={handleOpenChange}
        movimiento={editing}
        productos={productos}
        onSaved={onChanged}
      />
    </div>
  )
}
