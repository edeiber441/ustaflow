"use client"

import { useRef, useState, useTransition } from "react"
import { Archive, ArchiveRestore, Loader2, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  archiveClienteAction,
  getClientUsageAction,
  permanentlyDeleteClienteAction,
  restoreClienteAction,
  type ActionResult,
} from "@/app/(dashboard)/clients/actions"

interface ArchiveClientButtonProps {
  id: string
  nombre: string
  /**
   * Si true, el cliente ya está archivado y el botón se transforma en
   * "Restaurar" (solo Owner puede restaurar). Por defecto es false.
   */
  isArchived?: boolean
}

export function ArchiveClientButton({
  id,
  nombre,
  isArchived = false,
}: ArchiveClientButtonProps) {
  const [open, setOpen] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [usage, setUsage] = useState<{ facturas: number; citas: number } | null>(
    null
  )
  const loadedFor = useRef<string | null>(null)
  const loadingUsage = open && !isArchived && usage === null

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (next && !isArchived && loadedFor.current !== id) {
      loadedFor.current = id
      void getClientUsageAction(id).then((u) => setUsage(u))
    } else if (!next) {
      setUsage(null)
      loadedFor.current = null
    }
  }

  const handleArchive = () => {
    startTransition(async () => {
      const result: ActionResult = await archiveClienteAction(id)
      if (result.ok) {
        toast.success(result.message || "Cliente archivado")
        setOpen(false)
        setUsage(null)
        loadedFor.current = null
      } else {
        toast.error(result.message || "Error al archivar")
      }
    })
  }

  const handleRestore = () => {
    startTransition(async () => {
      const result: ActionResult = await restoreClienteAction(id)
      if (result.ok) {
        toast.success(result.message || "Cliente restaurado")
        setOpen(false)
      } else {
        toast.error(result.message || "Error al restaurar")
      }
    })
  }

  const hasRelations = (usage?.facturas ?? 0) > 0 || (usage?.citas ?? 0) > 0

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-muted-foreground hover:text-foreground"
          aria-label={
            isArchived ? `Restaurar a ${nombre}` : `Archivar a ${nombre}`
          }
        >
          {isArchived ? (
            <ArchiveRestore className="h-4 w-4" />
          ) : (
            <Archive className="h-4 w-4" />
          )}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {isArchived ? "¿Restaurar cliente?" : "¿Archivar cliente?"}
          </DialogTitle>
          <DialogDescription>
            {isArchived ? (
              <>
                Vas a <strong>restaurar</strong> a <strong>{nombre}</strong>.
                Volverá a aparecer en las listas y se podrá seleccionar al
                crear nuevas facturas y citas.
              </>
            ) : (
              <>
                Vas a <strong>archivar</strong> a <strong>{nombre}</strong>.
                Dejará de aparecer en las listas, pero sus{" "}
                <strong>facturas y citas se conservan</strong> con su nombre
                intacto. Puedes restaurarlo después desde «Mostrar archivados».
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        {isArchived ? null : loadingUsage ? (
          <div
            className="flex items-center gap-2 text-xs text-muted-foreground"
            role="status"
          >
            <Loader2 className="h-3 w-3 animate-spin" />
            Comprobando registros relacionados…
          </div>
        ) : usage ? (
          <div
            className="rounded-md border border-border bg-muted/30 p-3 text-xs"
            role="status"
          >
            {hasRelations ? (
              <>
                <p className="font-medium text-foreground">
                  Este cliente tiene:
                </p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">
                  {usage.facturas > 0 ? (
                    <li>
                      {usage.facturas} factura
                      {usage.facturas === 1 ? "" : "s"}
                    </li>
                  ) : null}
                  {usage.citas > 0 ? (
                    <li>
                      {usage.citas} cita{usage.citas === 1 ? "" : "s"}
                    </li>
                  ) : null}
                </ul>
                <p className="mt-2 text-muted-foreground">
                  Todos estos registros se conservan sin cambios.
                </p>
              </>
            ) : (
              <p className="text-muted-foreground">
                No tiene facturas ni citas asociadas.
              </p>
            )}
          </div>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={isPending}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={isArchived ? handleRestore : handleArchive}
            disabled={isPending || loadingUsage}
          >
            {isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {isArchived ? "Restaurando…" : "Archivando…"}
              </>
            ) : isArchived ? (
              "Restaurar"
            ) : (
              "Archivar"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ============================================================================
// Hard delete (borrar definitivamente) — solo owner, solo archivados
// ============================================================================

interface DeleteClientButtonProps {
  id: string
  nombre: string
}

/**
 * Botón de borrado DEFINITIVO de un cliente archivado.
 *
 * Solo se debe renderizar cuando:
 *   1. El cliente está archivado (`deleted_at !== null`).
 *   2. El usuario actual es Owner/SuperAdmin (gate de UI).
 *
 * El gate de server (`requireOwner` en la action) es la fuente de verdad;
 * el gate de UI solo evita mostrar un botón inútil.
 *
 * Consecuencias (mostradas en el dialog antes de confirmar):
 *   - La fila del cliente desaparece para siempre.
 *   - Las facturas y citas asociadas NO se borran; solo pierden el
 *     vínculo FK (pasa a NULL). El nombre sigue visible porque está
 *     denormalizado en `facturas.cliente_nombre`.
 */
export function DeleteClientButton({ id, nombre }: DeleteClientButtonProps) {
  const [open, setOpen] = useState(false)
  const [isPending, startTransition] = useTransition()

  const handleOpenChange = (next: boolean) => {
    if (!isPending) setOpen(next)
  }

  const handleDelete = () => {
    startTransition(async () => {
      const result: ActionResult = await permanentlyDeleteClienteAction(id)
      if (result.ok) {
        toast.success(result.message || "Cliente eliminado")
        setOpen(false)
      } else {
        toast.error(result.message || "Error al eliminar")
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-muted-foreground hover:text-destructive"
          aria-label={`Borrar definitivamente a ${nombre}`}
          title="Borrar definitivamente"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>¿Borrar definitivamente?</DialogTitle>
          <DialogDescription>
            Vas a eliminar a <strong>{nombre}</strong> de forma permanente.
            Esta acción <strong>no se puede deshacer</strong>.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
          <p>
            Las facturas y citas asociadas <strong>no se eliminan</strong>:
            conservan el nombre del cliente (guardado al momento de crearlas),
            solo pierden el vínculo. Para volver a vincularlas, crea un nuevo
            cliente con el mismo nombre y reasígnalas manualmente.
          </p>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={isPending}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleDelete}
            disabled={isPending}
          >
            {isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Eliminando…
              </>
            ) : (
              <>
                <Trash2 className="mr-2 h-4 w-4" />
                Sí, borrar definitivamente
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
