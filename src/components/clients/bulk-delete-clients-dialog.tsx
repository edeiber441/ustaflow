"use client"

import { useTransition } from "react"
import { Loader2, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  bulkPermanentlyDeleteClientesAction,
  type ActionResult,
} from "@/app/(dashboard)/clients/actions"
import type { Cliente } from "@/types/database"

interface BulkDeleteClientsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Clientes YA pre-filtrados a archivados (el padre debe pasar
   *  sólo los que tienen `deleted_at !== null`). El componente
   *  confía en esta invariante y no la revalida. */
  clients: Cliente[]
  onDeleted?: () => void
}

const MAX_VISIBLE_NAMES = 6

/**
 * Confirmación de borrado definitivo en bloque. Muestra la lista de
 * nombres (hasta 6 visibles, el resto como "y N más…") y un botón
 * destructivo que invoca `bulkPermanentlyDeleteClientesAction`.
 *
 * El padre debe pre-filtrar `clients` a sólo archivados; el botón
 * se deshabilita si la lista queda vacía por seguridad.
 */
export function BulkDeleteClientsDialog({
  open,
  onOpenChange,
  clients,
  onDeleted,
}: BulkDeleteClientsDialogProps) {
  const [isPending, startTransition] = useTransition()
  const count = clients.length
  const visible = clients.slice(0, MAX_VISIBLE_NAMES)
  const overflow = count - visible.length

  const handleDelete = () => {
    if (count === 0) return
    startTransition(async () => {
      const result: ActionResult = await bulkPermanentlyDeleteClientesAction(
        clients.map((c) => c.id),
      )
      if (result.ok) {
        toast.success(result.message || "Clientes eliminados")
        onOpenChange(false)
        onDeleted?.()
      } else {
        toast.error(result.message || "Error al eliminar")
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            ¿Borrar {count} cliente{count === 1 ? "" : "s"} definitivamente?
          </DialogTitle>
          <DialogDescription>
            Vas a eliminar{" "}
            <strong>
              {count} cliente{count === 1 ? "" : "s"} archivado
              {count === 1 ? "" : "s"}
            </strong>{" "}
            de forma permanente. Esta acción{" "}
            <strong>no se puede deshacer</strong>.
          </DialogDescription>
        </DialogHeader>

        <div
          className="max-h-48 overflow-y-auto rounded-md border border-border bg-muted/30 p-3"
          aria-label={`Lista de ${count} cliente(s) a eliminar`}
        >
          <ul className="space-y-1 text-sm">
            {visible.map((c) => (
              <li
                key={c.id}
                className="flex items-center gap-2 text-foreground"
              >
                <Trash2 className="h-3 w-3 shrink-0 text-muted-foreground" />
                <span className="truncate">{c.nombre}</span>
              </li>
            ))}
            {overflow > 0 ? (
              <li className="pl-5 text-xs italic text-muted-foreground">
                y {overflow} más…
              </li>
            ) : null}
          </ul>
        </div>

        <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
          Las facturas y citas asociadas <strong>no se eliminan</strong>:
          conservan el nombre del cliente (guardado al crearlas), solo
          pierden el vínculo.
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleDelete}
            disabled={isPending || count === 0}
          >
            {isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Eliminando…
              </>
            ) : (
              <>
                <Trash2 className="mr-2 h-4 w-4" />
                Sí, borrar {count}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
