"use client"

import { useMemo, useState } from "react"
import { ExternalLink, Package, Pencil, Plus, Search } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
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
import { ProductFormDialog } from "@/components/inventory/product-form-dialog"
import { DeleteProductDialog } from "@/components/inventory/delete-product-dialog"
import { formatCOP } from "@/lib/format"
import type { InventarioCategoria, Producto } from "@/types/database"
import type { ProductoConCategoria } from "@/app/(dashboard)/inventory/actions"

interface ProductsTableProps {
  initialProductos: ProductoConCategoria[]
  initialCategorias: InventarioCategoria[]
  /** URL absoluta del catálogo público del tenant (calculada en server
   *  component con `headers()`). Vacío = tenant no tiene URL pública. */
  catalogoUrl?: string
}

const ALL_CATS = "__all__"
const NO_CAT = "__none__"

export function ProductsTable({
  initialProductos,
  initialCategorias,
  catalogoUrl,
}: ProductsTableProps) {
  const [query, setQuery] = useState("")
  const [categoryFilter, setCategoryFilter] = useState<string>(ALL_CATS)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<ProductoConCategoria | undefined>(
    undefined,
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return initialProductos.filter((p) => {
      const matchQ =
        !q ||
        [p.nombre, p.sku, p.descripcion, p.categoria?.nombre]
          .filter(Boolean)
          .some((f) => (f as string).toLowerCase().includes(q))
      const matchCat =
        categoryFilter === ALL_CATS ||
        (categoryFilter === NO_CAT
          ? !p.categoria
          : p.category_id === categoryFilter)
      return matchQ && matchCat
    })
  }, [initialProductos, query, categoryFilter])

  const openCreate = () => {
    setEditing(undefined)
    setDialogOpen(true)
  }

  const openEdit = (p: ProductoConCategoria) => {
    setEditing(p)
    setDialogOpen(true)
  }
  const handleDialogOpenChange = (next: boolean) => {
    setDialogOpen(next)
    if (!next) setEditing(undefined)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar productos por nombre o SKU…"
            className="pl-9"
          />
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="sm:w-48">
              <SelectValue placeholder="Filtrar por categoría" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_CATS}>Todas las categorías</SelectItem>
              <SelectItem value={NO_CAT}>Sin categoría</SelectItem>
              {initialCategorias.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.nombre}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {catalogoUrl ? (
            <Button
              type="button"
              variant="outline"
              size="xl"
              asChild
            >
              <a
                href={catalogoUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink className="h-4 w-4" />
                Ver catálogo
              </a>
            </Button>
          ) : null}
          <Button type="button" size="xl" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Nuevo producto
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-14" />
              <TableHead>Nombre</TableHead>
              <TableHead className="hidden md:table-cell">SKU</TableHead>
              <TableHead className="hidden sm:table-cell">Precio</TableHead>
              <TableHead>Stock</TableHead>
              <TableHead className="hidden lg:table-cell">Categoría</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableEmpty colSpan={8}>
                <div className="flex flex-col items-center gap-2 py-6 text-center">
                  <Package className="h-8 w-8 text-muted-foreground/60" />
                  <p className="text-sm font-medium text-foreground">
                    {initialProductos.length === 0
                      ? "Aún no tienes productos"
                      : "Ningún producto coincide con tu búsqueda"}
                  </p>
                  {initialProductos.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Empieza creando tu primer producto.
                    </p>
                  ) : null}
                  {initialProductos.length === 0 ? (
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
              filtered.map((p) => {
                const stockNum = Number(p.stock)
                const stockLow = stockNum <= 5
                return (
                  <TableRow key={p.id}>
                    <TableCell className="p-2">
                      <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-md border border-border bg-surface-container-low">
                        {p.imagen_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={p.imagen_url}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Package className="h-4 w-4 text-muted-foreground" />
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="font-medium text-foreground">
                      {p.nombre}
                    </TableCell>
                    <TableCell className="hidden md:table-cell font-mono text-xs text-muted-foreground">
                      {p.sku || "—"}
                    </TableCell>
                    <TableCell className="hidden sm:table-cell font-mono tabular-nums text-foreground">
                      {formatCOP(Number(p.precio))}
                    </TableCell>
                    <TableCell>
                      <Badge variant={stockLow ? "destructive" : "secondary"}>
                        {stockNum.toFixed(2)}
                      </Badge>
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      {p.categoria ? (
                        <Badge
                          variant="secondary"
                          className="font-medium"
                          style={{
                            backgroundColor: `${p.categoria.color}26`,
                            color: p.categoria.color,
                            borderColor: `${p.categoria.color}66`,
                          }}
                        >
                          {p.categoria.nombre}
                        </Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          —
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={p.activo ? "default" : "secondary"}>
                        {p.activo ? "Activo" : "Inactivo"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1 opacity-0 transition-opacity group-hover/row:opacity-100">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Editar a ${p.nombre}`}
                          onClick={() => openEdit(p)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <DeleteProductDialog id={p.id} nombre={p.nombre} />
                      </div>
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
              Mostrando {filtered.length} de {initialProductos.length}{" "}
              productos
            </span>
          </div>
        ) : null}
      </div>

      <ProductFormDialog
        key={editing?.id ?? "new"}
        open={dialogOpen}
        onOpenChange={handleDialogOpenChange}
        producto={editing as Producto | undefined}
        categorias={initialCategorias}
      />
    </div>
  )
}
