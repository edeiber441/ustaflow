"use client"

import { useMemo, useState } from "react"
import { Download, Pencil, Plus, Search, Users } from "lucide-react"
import { toast } from "sonner"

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
import { ClientFormDialog } from "@/components/clients/client-form-dialog"
import { DeleteClientButton } from "@/components/clients/delete-client-button"
import { datedFilename, downloadCSV, toCSV, type CSVColumn } from "@/lib/csv"
import type { Cliente } from "@/types/database"

interface ClientsTableProps {
  initialClientes: Cliente[]
}

const csvColumns: CSVColumn<Cliente>[] = [
  { key: "nombre", header: "Nombre" },
  { key: "email", header: "Email" },
  { key: "telefono", header: "Teléfono" },
  { key: "notas", header: "Notas" },
  { key: "created_at", header: "Creado" },
]

export function ClientsTable({ initialClientes }: ClientsTableProps) {
  const [query, setQuery] = useState("")
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Cliente | undefined>(undefined)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return initialClientes
    return initialClientes.filter((c) =>
      [c.nombre, c.email, c.telefono, c.notas]
        .filter(Boolean)
        .some((field) => field!.toLowerCase().includes(q))
    )
  }, [initialClientes, query])

  const handleExport = () => {
    if (initialClientes.length === 0) {
      toast.info("No hay clientes para exportar.")
      return
    }
    const csv = toCSV(initialClientes, csvColumns)
    downloadCSV(datedFilename("clientes"), csv)
    toast.success(`${initialClientes.length} cliente(s) exportados.`)
  }

  const openCreate = () => {
    setEditing(undefined)
    setDialogOpen(true)
  }

  const openEdit = (c: Cliente) => {
    setEditing(c)
    setDialogOpen(true)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar clientes…"
            className="pl-9"
          />
        </div>
        <div className="flex items-center gap-3">
          <Button type="button" variant="outline" size="xl" onClick={handleExport}>
            <Download className="h-4 w-4" />
            Exportar CSV
          </Button>
          <Button type="button" size="xl" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Nuevo cliente
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead className="hidden sm:table-cell">Email</TableHead>
              <TableHead className="hidden md:table-cell">Teléfono</TableHead>
              <TableHead className="hidden lg:table-cell">Notas</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableEmpty colSpan={5}>
                <div className="flex flex-col items-center gap-2 py-6 text-center">
                  <Users className="h-8 w-8 text-muted-foreground/60" />
                  <p className="text-sm font-medium text-foreground">
                    {initialClientes.length === 0
                      ? "Aún no tienes clientes"
                      : "Ningún cliente coincide con tu búsqueda"}
                  </p>
                  {initialClientes.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Empieza creando tu primer cliente.
                    </p>
                  ) : null}
                  {initialClientes.length === 0 ? (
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
              filtered.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium text-foreground">
                    {c.nombre}
                  </TableCell>
                  <TableCell className="hidden sm:table-cell text-muted-foreground">
                    {c.email || "—"}
                  </TableCell>
                  <TableCell className="hidden md:table-cell text-muted-foreground">
                    {c.telefono || "—"}
                  </TableCell>
                  <TableCell className="hidden max-w-xs truncate lg:table-cell text-muted-foreground">
                    {c.notas || "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1 opacity-0 transition-opacity group-hover/row:opacity-100">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Editar a ${c.nombre}`}
                        onClick={() => openEdit(c)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <DeleteClientButton id={c.id} nombre={c.nombre} />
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
              Mostrando {filtered.length} de {initialClientes.length} clientes
            </span>
          </div>
        ) : null}
      </div>

      <ClientFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        cliente={editing}
      />
    </div>
  )
}
