"use client"

import { useMemo, useState } from "react"
import { Pencil, Plus, Search, Sparkles } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { ServiceFormDialog } from "@/components/services/service-form-dialog"
import { DeleteServiceDialog } from "@/components/services/delete-service-dialog"
import { formatCOP } from "@/lib/format"
import type { Servicio } from "@/types/database"

interface ServicesTableProps {
  initialServicios: Servicio[]
}

export function ServicesTable({ initialServicios }: ServicesTableProps) {
  const [query, setQuery] = useState("")
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Servicio | undefined>(undefined)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return initialServicios
    return initialServicios.filter((s) =>
      [s.nombre, s.descripcion]
        .filter(Boolean)
        .some((field) => field!.toLowerCase().includes(q)),
    )
  }, [initialServicios, query])

  const openCreate = () => {
    setEditing(undefined)
    setDialogOpen(true)
  }

  const openEdit = (s: Servicio) => {
    setEditing(s)
    setDialogOpen(true)
  }
  const handleDialogOpenChange = (next: boolean) => {
    setDialogOpen(next)
    if (!next) setEditing(undefined)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar servicios por nombre…"
            className="pl-9"
          />
        </div>
        <div className="flex items-center gap-3">
          <Button type="button" size="xl" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Nuevo servicio
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead className="hidden sm:table-cell">Precio</TableHead>
              <TableHead className="hidden md:table-cell">Duración</TableHead>
              <TableHead className="hidden lg:table-cell">Descripción</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableEmpty colSpan={6}>
                <div className="flex flex-col items-center gap-2 py-6 text-center">
                  <Sparkles className="h-8 w-8 text-muted-foreground/60" />
                  <p className="text-sm font-medium text-foreground">
                    {initialServicios.length === 0
                      ? "Aún no tienes servicios"
                      : "Ningún servicio coincide con tu búsqueda"}
                  </p>
                  {initialServicios.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Empieza creando tu primer servicio.
                    </p>
                  ) : null}
                  {initialServicios.length === 0 ? (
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
              filtered.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium text-foreground">
                    {s.nombre}
                  </TableCell>
                  <TableCell className="hidden sm:table-cell font-mono tabular-nums text-foreground">
                    {formatCOP(Number(s.precio))}
                  </TableCell>
                  <TableCell className="hidden md:table-cell text-muted-foreground">
                    {s.duracion_min != null ? `${s.duracion_min} min` : "—"}
                  </TableCell>
                  <TableCell className="hidden max-w-xs truncate lg:table-cell text-muted-foreground">
                    {s.descripcion || "—"}
                  </TableCell>
                  <TableCell>
                    <Badge variant={s.activo ? "default" : "secondary"}>
                      {s.activo ? "Activo" : "Inactivo"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1 opacity-0 transition-opacity group-hover/row:opacity-100">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Editar a ${s.nombre}`}
                        onClick={() => openEdit(s)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <DeleteServiceDialog id={s.id} nombre={s.nombre} />
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        {filtered.length > 0 ? (
          <div className="flex items-center justify-between border-t border-border px-6 py-4 text-label-sm text-muted-foreground font-label-sm">
            <span>
              Mostrando {filtered.length} de {initialServicios.length} servicios
            </span>
          </div>
        ) : null}
      </div>

      <ServiceFormDialog
        key={editing?.id ?? "new"}
        open={dialogOpen}
        onOpenChange={handleDialogOpenChange}
        servicio={editing}
      />
    </div>
  )
}
