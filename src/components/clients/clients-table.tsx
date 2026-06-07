"use client"

import { useMemo, useState } from "react"
import { useRouter, usePathname, useSearchParams } from "next/navigation"
import {
  Archive,
  ArchiveRestore,
  Download,
  Eye,
  EyeOff,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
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
import {
  ArchiveClientButton,
  DeleteClientButton,
} from "@/components/clients/delete-client-button"
import { BulkDeleteClientsDialog } from "@/components/clients/bulk-delete-clients-dialog"
import {
  bulkArchiveClientesAction,
  bulkRestoreClientesAction,
  type ActionResult,
} from "@/app/(dashboard)/clients/actions"
import { datedFilename, downloadCSV, toCSV, type CSVColumn } from "@/lib/csv"
import { cn } from "@/lib/utils"
import type { Cliente } from "@/types/database"

interface ClientsTableProps {
  initialClientes: Cliente[]
  showArchived: boolean
  /**
   * Si true, el usuario actual es Owner/SuperAdmin. Habilita el botón
   * "Borrar definitivamente" en filas archivadas. Gate de UI: la
   * validación real está en el server (`permanentlyDeleteClienteAction`).
   */
  canDelete?: boolean
}

const csvColumns: CSVColumn<Cliente>[] = [
  { key: "nombre", header: "Nombre" },
  { key: "email", header: "Email" },
  { key: "telefono", header: "Teléfono" },
  { key: "document_type", header: "Tipo doc." },
  { key: "document_number", header: "N° documento / NIT" },
  { key: "address", header: "Dirección" },
  { key: "city", header: "Ciudad" },
  { key: "notas", header: "Notas" },
  { key: "created_at", header: "Creado" },
]

// ============================================================================
// Filtro de ciudad (pills clickables)
// ============================================================================
//
// El usuario frecuentemente no recuerda el nombre del cliente pero sí
// la ciudad donde vive o trabaja. Mostramos todas las ciudades
// registradas como pills: un click y filtra. No typing, no dropdown.
// ============================================================================

const ALL_CITIES = "__all__"

export function ClientsTable({
  initialClientes,
  showArchived,
  canDelete = false,
}: ClientsTableProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const [query, setQuery] = useState("")
  const [cityFilter, setCityFilter] = useState<string>(ALL_CITIES)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Cliente | undefined>(undefined)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [bulkBusy, setBulkBusy] = useState(false)
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)

  // Ciudades distintas presentes en los datos. Solo aparecen las que
  // existen — evitamos listas de valores "vacíos".
  const availableCities = useMemo(() => {
    const set = new Set<string>()
    for (const c of initialClientes) {
      if (c.city && c.city.trim()) set.add(c.city.trim())
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "es"))
  }, [initialClientes])

  const hasActiveFilters = cityFilter !== ALL_CITIES

  // El padre pasa la lista filtrada por servidor. Aquí filtramos por
  // fuzzy search (query) Y por la ciudad seleccionada (pill). Ambos
  // son aditivos.
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const city = cityFilter.trim().toLowerCase()

    if (!q && !hasActiveFilters) return initialClientes

    return initialClientes.filter((c) => {
      // Query: fuzzy match en los campos textuales principales.
      if (q) {
        const haystack = [c.nombre, c.email, c.telefono, c.notas]
          .filter(Boolean)
          .map((s) => s!.toLowerCase())
        if (!haystack.some((s) => s.includes(q))) return false
      }
      // City pill: exact match case-insensitive.
      if (city) {
        if ((c.city ?? "").trim().toLowerCase() !== city) return false
      }
      return true
    })
  }, [initialClientes, query, cityFilter, hasActiveFilters])

  const clearFilters = () => setCityFilter(ALL_CITIES)

  const filteredActive = useMemo(
    () => filtered.filter((c) => c.deleted_at === null),
    [filtered]
  )

  const allFilteredIds = useMemo(
    () => filteredActive.map((c) => c.id),
    [filteredActive]
  )
  const allFilteredSelected =
    allFilteredIds.length > 0 &&
    allFilteredIds.every((id) => selected.has(id))
  const someFilteredSelected =
    !allFilteredSelected && allFilteredIds.some((id) => selected.has(id))

  const selectedActiveCount = useMemo(() => {
    let n = 0
    for (const id of selected) {
      if (initialClientes.find((c) => c.id === id && c.deleted_at === null))
        n++
    }
    return n
  }, [selected, initialClientes])
  const selectedArchivedCount = useMemo(() => {
    let n = 0
    for (const id of selected) {
      if (initialClientes.find((c) => c.id === id && c.deleted_at !== null))
        n++
    }
    return n
  }, [selected, initialClientes])

  // Clientes archivados seleccionados (objetos completos, no sólo ids).
  // Se pre-filtra acá para que el dialog reciba solo borrables; el server
  // igual re-valida con `.not("deleted_at", "is", null)`.
  const selectedArchivedClients = useMemo(
    () =>
      initialClientes.filter(
        (c) => c.deleted_at !== null && selected.has(c.id),
      ),
    [initialClientes, selected],
  )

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
  const handleDialogOpenChange = (next: boolean) => {
    setDialogOpen(next)
    if (!next) setEditing(undefined)
  }

  const toggleOne = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  const toggleAllFiltered = () => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (allFilteredSelected) {
        for (const id of allFilteredIds) next.delete(id)
      } else {
        for (const id of allFilteredIds) next.add(id)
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
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    clearSelection()
  }

  const runBulk = (action: "archive" | "restore", ids: string[]) => {
    if (ids.length === 0) return
    setBulkBusy(true)
    const promise: Promise<ActionResult> =
      action === "archive"
        ? bulkArchiveClientesAction(ids)
        : bulkRestoreClientesAction(ids)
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
  // En modo archivado, los activos no son visibles → la bulk action es restaurar.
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
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nombre, email, teléfono, notas…"
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="xl"
            onClick={toggleShowArchived}
            aria-pressed={showArchived}
            title={showArchived ? "Ocultar archivados" : "Mostrar archivados"}
          >
            {showArchived ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
            {showArchived ? "Ocultar archivados" : "Mostrar archivados"}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xl"
            onClick={handleExport}
            disabled={initialClientes.length === 0}
          >
            <Download className="h-4 w-4" />
            Exportar CSV
          </Button>
          <Button type="button" size="xl" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Nuevo cliente
          </Button>
        </div>
      </div>

      {/* Filtro de ciudad — pills clickables con todas las ciudades
          registradas. Un click filtra. Sin typing, sin dropdown. */}
      {availableCities.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <MapPin className="h-3.5 w-3.5" />
            <span className="font-medium">Ciudad</span>
          </span>
          <button
            type="button"
            onClick={() => setCityFilter(ALL_CITIES)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              !hasActiveFilters
                ? "border-brand-primary bg-brand-primary text-brand-on-primary"
                : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
            aria-pressed={!hasActiveFilters}
          >
            Todas
          </button>
          {availableCities.map((city) => {
            const active = cityFilter === city
            return (
              <button
                key={city}
                type="button"
                onClick={() => setCityFilter(city)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                  active
                    ? "border-brand-primary bg-brand-primary text-brand-on-primary"
                    : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
                aria-pressed={active}
              >
                {city}
              </button>
            )
          })}
          {hasActiveFilters ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={clearFilters}
              className="ml-1 h-7 px-2 text-xs"
            >
              <X className="h-3 w-3" />
              Limpiar
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox
                  checked={
                    allFilteredSelected
                      ? true
                      : someFilteredSelected
                        ? "indeterminate"
                        : false
                  }
                  onCheckedChange={toggleAllFiltered}
                  disabled={allFilteredIds.length === 0}
                  aria-label="Seleccionar todos los clientes visibles"
                />
              </TableHead>
              <TableHead>Nombre</TableHead>
              <TableHead className="hidden sm:table-cell">Email</TableHead>
              <TableHead className="hidden md:table-cell">Teléfono</TableHead>
              <TableHead className="hidden lg:table-cell">Notas</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableEmpty colSpan={6}>
                <div className="flex flex-col items-center gap-2 py-6 text-center">
                  <Users className="h-8 w-8 text-muted-foreground/60" />
                  {initialClientes.length === 0 ? (
                    showArchived ? (
                      <>
                        <p className="text-sm font-medium text-foreground">
                          No tienes clientes archivados
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Vuelve a la vista normal para ver tus clientes
                          activos.
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-sm font-medium text-foreground">
                          Aún no tienes clientes
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Empieza creando tu primer cliente.
                        </p>
                        <Button
                          type="button"
                          size="sm"
                          className="mt-2"
                          onClick={openCreate}
                        >
                          <Plus className="mr-2 h-4 w-4" />
                          Crear el primero
                        </Button>
                      </>
                    )
                  ) : hasActiveFilters ? (
                    <>
                      <p className="text-sm font-medium text-foreground">
                        Ningún cliente coincide con los filtros activos
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Prueba ajustar el teléfono, documento, ciudad o
                        selector de email.
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-2"
                        onClick={clearFilters}
                      >
                        <X className="mr-2 h-3.5 w-3.5" />
                        Limpiar filtros
                      </Button>
                    </>
                  ) : (
                    <p className="text-sm font-medium text-foreground">
                      Ningún cliente coincide con tu búsqueda
                    </p>
                  )}
                </div>
              </TableEmpty>
            ) : (
              filtered.map((c) => {
                const isArchived = c.deleted_at !== null
                const checked = selected.has(c.id)
                return (
                  <TableRow
                    key={c.id}
                    data-state={checked ? "selected" : undefined}
                    className={cn(isArchived && "opacity-60")}
                  >
                    <TableCell className="w-10">
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => toggleOne(c.id)}
                        aria-label={`Seleccionar a ${c.nombre}`}
                      />
                    </TableCell>
                    <TableCell className="font-medium text-foreground">
                      <div className="flex items-center gap-2">
                        <span>{c.nombre}</span>
                        {isArchived ? (
                          <span
                            className="inline-flex items-center gap-1 rounded-full border border-muted-foreground/30 bg-muted px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground"
                            title={`Archivado el ${new Date(c.deleted_at!).toLocaleDateString()}`}
                          >
                            <Archive className="h-3 w-3" />
                            Archivado
                          </span>
                        ) : null}
                      </div>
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
                        <ArchiveClientButton
                          id={c.id}
                          nombre={c.nombre}
                          isArchived={isArchived}
                        />
                        {isArchived && canDelete ? (
                          <DeleteClientButton id={c.id} nombre={c.nombre} />
                        ) : null}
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
              Mostrando {filtered.length} de {initialClientes.length} clientes
              {showArchived ? " (incluyendo archivados)" : ""}
            </span>
            {anySelection ? (
              <span className="text-foreground">
                {selectedActiveCount + selectedArchivedCount} seleccionado
                {selected.size === 1 ? "" : "s"}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Barra flotante de acciones en bloque (estilo Gmail) */}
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
              {selected.size === 1 ? "seleccionado" : "seleccionados"}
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
              <>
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
                {canDelete ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={() => setBulkDeleteOpen(true)}
                    disabled={bulkBusy || selectedArchivedCount === 0}
                    title="Borrar definitivamente los archivados seleccionados"
                  >
                    <Trash2 className="h-4 w-4" />
                    Borrar {selectedArchivedCount}
                  </Button>
                ) : null}
              </>
            )}
          </div>
        </div>
      ) : null}

      <ClientFormDialog
        key={editing?.id ?? "new"}
        open={dialogOpen}
        onOpenChange={handleDialogOpenChange}
        cliente={editing}
      />

      <BulkDeleteClientsDialog
        open={bulkDeleteOpen}
        onOpenChange={setBulkDeleteOpen}
        clients={selectedArchivedClients}
        onDeleted={() => {
          clearSelection()
          router.refresh()
        }}
      />
    </div>
  )
}
