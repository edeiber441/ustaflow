"use client"

import { useState } from "react"
import { Pencil, Tags } from "lucide-react"

import { Button } from "@/components/ui/button"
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
import { CategoryFormDialog } from "@/components/inventory/category-form-dialog"
import { DeleteCategoryDialog } from "@/components/inventory/delete-category-dialog"
import type { InventarioCategoria } from "@/types/database"

interface CategoriesSectionProps {
  initialCategorias: InventarioCategoria[]
}

export function CategoriesSection({
  initialCategorias,
}: CategoriesSectionProps) {
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<InventarioCategoria | undefined>(
    undefined,
  )

  const openCreate = () => {
    setEditing(undefined)
    setDialogOpen(true)
  }
  const openEdit = (c: InventarioCategoria) => {
    setEditing(c)
    setDialogOpen(true)
  }

  // Al CERRAR, limpiamos `editing`. Así el trigger interno "Nueva categoría"
  // siempre reabre en modo CREAR (antes reusaba la última categoría editada
  // y, peor, la habría ACTUALIZADO al guardar).
  const handleDialogOpenChange = (next: boolean) => {
    setDialogOpen(next)
    if (!next) setEditing(undefined)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
            <Tags className="h-4 w-4" />
            Categorías
          </h2>
          <p className="text-sm text-muted-foreground">
            Agrupa tus productos para filtrarlos y encontrarlos más rápido.
          </p>
        </div>
      <CategoryFormDialog
        key={editing?.id ?? "new"}
        open={dialogOpen}
        onOpenChange={handleDialogOpenChange}
        categoria={editing}
      />
      </div>

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Color</TableHead>
              <TableHead>Nombre</TableHead>
              <TableHead className="hidden md:table-cell">Descripción</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {initialCategorias.length === 0 ? (
              <TableEmpty colSpan={4}>
                <div className="flex flex-col items-center gap-2 py-6 text-center">
                  <Tags className="h-8 w-8 text-muted-foreground/60" />
                  <p className="text-sm font-medium text-foreground">
                    Aún no tienes categorías
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Crea categorías como «Cuidado facial» o «Herramientas» para
                    organizar tu inventario.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    className="mt-2"
                    onClick={openCreate}
                  >
                    Crear la primera
                  </Button>
                </div>
              </TableEmpty>
            ) : (
              initialCategorias.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <span
                        className="h-5 w-5 rounded-md border border-border"
                        style={{ backgroundColor: c.color }}
                        aria-hidden
                      />
                      <code className="font-mono text-xs text-muted-foreground">
                        {c.color}
                      </code>
                    </div>
                  </TableCell>
                  <TableCell className="font-medium text-foreground">
                    <Badge
                      variant="secondary"
                      className="font-medium"
                      style={{
                        backgroundColor: `${c.color}26`,
                        color: c.color,
                        borderColor: `${c.color}66`,
                      }}
                    >
                      {c.nombre}
                    </Badge>
                  </TableCell>
                  <TableCell className="hidden md:table-cell text-sm text-muted-foreground">
                    {c.descripcion || "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Editar ${c.nombre}`}
                        onClick={() => openEdit(c)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <DeleteCategoryDialog id={c.id} nombre={c.nombre} />
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
