"use client"

import { useMemo, useState } from "react"
import { Key, Pencil, Plus, Search, UserCog } from "lucide-react"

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
import { WorkerFormDialog } from "@/components/workers/worker-form-dialog"
import { DeleteWorkerDialog } from "@/components/workers/delete-worker-dialog"
import { WorkerAccessDialog } from "@/components/workers/worker-access-dialog"
import type { Trabajador } from "@/types/database"

interface WorkersTableProps {
  initialTrabajadores: Trabajador[]
  canManageAccess: boolean
}

function fmtPct(n: number): string {
  if (!Number.isFinite(n) || n === 0) return "—"
  return `${Number(n).toFixed(2)}%`
}

export function WorkersTable({
  initialTrabajadores,
  canManageAccess,
}: WorkersTableProps) {
  const [query, setQuery] = useState("")
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Trabajador | undefined>(undefined)
  const [accessDialogOpen, setAccessDialogOpen] = useState(false)
  const [accessTrabajador, setAccessTrabajador] = useState<
    Trabajador | undefined
  >(undefined)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return initialTrabajadores
    return initialTrabajadores.filter((t) =>
      [t.nombre, t.email, t.telefono]
        .filter(Boolean)
        .some((field) => field!.toLowerCase().includes(q)),
    )
  }, [initialTrabajadores, query])

  const openCreate = () => {
    setEditing(undefined)
    setDialogOpen(true)
  }

  const openEdit = (t: Trabajador) => {
    setEditing(t)
    setDialogOpen(true)
  }
  const handleDialogOpenChange = (next: boolean) => {
    setDialogOpen(next)
    if (!next) setEditing(undefined)
  }

  const openAccess = (t: Trabajador) => {
    setAccessTrabajador(t)
    setAccessDialogOpen(true)
  }
  const handleAccessOpenChange = (next: boolean) => {
    setAccessDialogOpen(next)
    if (!next) setAccessTrabajador(undefined)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar colaboradores por nombre…"
            className="pl-9"
          />
        </div>
        <div className="flex items-center gap-3">
          <Button type="button" size="xl" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Nuevo colaborador
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead className="hidden sm:table-cell">Email</TableHead>
              <TableHead className="hidden lg:table-cell">Teléfono</TableHead>
              <TableHead className="hidden md:table-cell text-right">% Servicio</TableHead>
              <TableHead className="hidden md:table-cell text-right">% Producto</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableEmpty colSpan={7}>
                <div className="flex flex-col items-center gap-2 py-6 text-center">
                  <UserCog className="h-8 w-8 text-muted-foreground/60" />
                  <p className="text-sm font-medium text-foreground">
                    {initialTrabajadores.length === 0
                      ? "Aún no tienes colaboradores"
                      : "Ningún colaborador coincide con tu búsqueda"}
                  </p>
                  {initialTrabajadores.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Empieza creando tu primer colaborador.
                    </p>
                  ) : null}
                  {initialTrabajadores.length === 0 ? (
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
              filtered.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="font-medium text-foreground">
                    <div className="flex flex-col">
                      <span>{t.nombre}</span>
                      {canManageAccess ? (
                        <span className="text-xs text-muted-foreground">
                          {t.user_id ? "Con acceso" : "Sin acceso"}
                        </span>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell text-muted-foreground">
                    {t.email || "—"}
                  </TableCell>
                  <TableCell className="hidden lg:table-cell text-muted-foreground">
                    {t.telefono || "—"}
                  </TableCell>
                  <TableCell className="hidden md:table-cell text-right font-mono tabular-nums text-foreground">
                    {fmtPct(Number(t.comision_pct_servicio ?? 0))}
                  </TableCell>
                  <TableCell className="hidden md:table-cell text-right font-mono tabular-nums text-foreground">
                    {fmtPct(Number(t.comision_pct_producto ?? 0))}
                  </TableCell>
                  <TableCell>
                    <Badge variant={t.activo ? "default" : "secondary"}>
                      {t.activo ? "Activo" : "Inactivo"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1 opacity-0 transition-opacity group-hover/row:opacity-100">
                      {canManageAccess ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Administrar acceso de ${t.nombre}`}
                          onClick={() => openAccess(t)}
                        >
                          <Key
                            className={
                              t.user_id
                                ? "h-4 w-4 text-primary"
                                : "h-4 w-4 text-muted-foreground"
                            }
                          />
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Editar a ${t.nombre}`}
                        onClick={() => openEdit(t)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <DeleteWorkerDialog id={t.id} nombre={t.nombre} />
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
              Mostrando {filtered.length} de {initialTrabajadores.length} colaboradores
            </span>
          </div>
        ) : null}
      </div>

      <WorkerFormDialog
        key={editing?.id ?? "new"}
        open={dialogOpen}
        onOpenChange={handleDialogOpenChange}
        trabajador={editing}
      />

      {accessTrabajador ? (
        <WorkerAccessDialog
          key={accessTrabajador.id}
          open={accessDialogOpen}
          onOpenChange={handleAccessOpenChange}
          trabajador={accessTrabajador}
        />
      ) : null}
    </div>
  )
}
