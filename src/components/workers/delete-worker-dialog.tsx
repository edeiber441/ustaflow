"use client"

import { useRef, useState, useTransition } from "react"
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
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  deleteTrabajadorAction,
  getWorkerUsageAction,
  type ActionResult,
} from "@/app/(dashboard)/workers/actions"

interface DeleteWorkerDialogProps {
  id: string
  nombre: string
}

export function DeleteWorkerDialog({ id, nombre }: DeleteWorkerDialogProps) {
  const [open, setOpen] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [usage, setUsage] = useState<{ citas: number; lineas: number } | null>(
    null
  )
  const loadedFor = useRef<string | null>(null)
  const loadingUsage = open && usage === null

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (next && loadedFor.current !== id) {
      loadedFor.current = id
      void getWorkerUsageAction(id).then((u) => setUsage(u))
    } else if (!next) {
      setUsage(null)
      loadedFor.current = null
    }
  }

  const handleDelete = () => {
    startTransition(async () => {
      const result: ActionResult = await deleteTrabajadorAction(id)
      if (result.ok) {
        toast.success(result.message || "Colaborador eliminado")
        setOpen(false)
        setUsage(null)
        loadedFor.current = null
      } else {
        toast.error(result.message || "Error al eliminar")
      }
    })
  }

  const hasRelations = (usage?.citas ?? 0) > 0 || (usage?.lineas ?? 0) > 0

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-muted-foreground hover:text-destructive"
          aria-label={`Eliminar a ${nombre}`}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>¿Eliminar colaborador?</DialogTitle>
          <DialogDescription>
            Vas a eliminar a <strong>{nombre}</strong>. Esta acción no se puede
            deshacer.
          </DialogDescription>
        </DialogHeader>

        {loadingUsage ? (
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
                  Registros asociados encontrados
                </p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">
                  {usage.citas > 0 ? (
                    <li>
                      {usage.citas} cita{usage.citas === 1 ? "" : "s"}
                    </li>
                  ) : null}
                  {usage.lineas > 0 ? (
                    <li>
                      {usage.lineas} línea{usage.lineas === 1 ? "" : "s"} de
                      factura
                    </li>
                  ) : null}
                </ul>
                <p className="mt-2 text-muted-foreground">
                  Marca al colaborador como &quot;Inactivo&quot; en su lugar.
                </p>
              </>
            ) : (
              <p className="text-muted-foreground">
                No tiene citas ni líneas de factura asociadas.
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
            variant="destructive"
            onClick={handleDelete}
            disabled={isPending || loadingUsage || hasRelations}
          >
            {isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Eliminando…
              </>
            ) : (
              "Eliminar"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
