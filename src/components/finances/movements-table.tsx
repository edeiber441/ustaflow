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
  Download,
} from "lucide-react"
import { toast } from "sonner"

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
import { datedFilename, downloadCSV, toCSV, type CSVColumn } from "@/lib/csv"
import { formatCOPDecimal } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Movimiento } from "@/types/database"

interface MovementsTableProps {
  movimientos: Movimiento[]
  onChanged?: () => void
}

const csvColumns: CSVColumn<Movimiento>[] = [
  { key: "fecha", header: "Fecha" },
  { key: "tipo", header: "Tipo" },
  { key: "monto", header: "Monto" },
  { key: "descripcion", header: "Descripción" },
  { key: "created_at", header: "Creado" },
]

type FilterType = "todos" | "ingreso" | "gasto"

function formatDate(iso: string): string {
  return format(parseISO(iso), "EEE d MMM", { locale: es })
}

export function MovementsTable({ movimientos, onChanged }: MovementsTableProps) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Movimiento | undefined>(undefined)
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState<FilterType>("todos")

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

  const handleExport = () => {
    if (movimientos.length === 0) {
      toast.info("No hay movimientos para exportar.")
      return
    }
    const csv = toCSV(movimientos, csvColumns)
    downloadCSV(datedFilename("finanzas"), csv)
    toast.success(`${movimientos.length} movimiento(s) exportados.`)
  }

  const openCreate = () => {
    setEditing(undefined)
    setOpen(true)
  }

  const openEdit = (m: Movimiento) => {
    setEditing(m)
    setOpen(true)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar descripción…"
              className="pl-9"
            />
          </div>
          <Select value={filter} onValueChange={(v) => setFilter(v as FilterType)}>
            <SelectTrigger className="w-full sm:w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos</SelectItem>
              <SelectItem value="ingreso">Solo ingresos</SelectItem>
              <SelectItem value="gasto">Solo gastos</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" onClick={handleExport}>
            <Download className="mr-2 h-4 w-4" />
            Exportar CSV
          </Button>
          <Button type="button" onClick={openCreate}>
            <Plus className="mr-2 h-4 w-4" />
            Nuevo movimiento
          </Button>
        </div>
      </div>

      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Fecha</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead className="hidden sm:table-cell">Descripción</TableHead>
              <TableHead className="text-right">Monto</TableHead>
              <TableHead className="w-16 text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableEmpty colSpan={5}>
                <div className="flex flex-col items-center gap-2 py-6 text-center">
                  <Wallet className="h-8 w-8 text-muted-foreground/60" />
                  <p className="text-sm font-medium">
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
                          Ingreso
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
                        size="icon"
                        className="h-8 w-8"
                        aria-label="Editar movimiento"
                        onClick={() => openEdit(m)}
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
      </div>

      <MovementFormDialog
        open={open}
        onOpenChange={setOpen}
        movimiento={editing}
        onSaved={onChanged}
      />
    </div>
  )
}
