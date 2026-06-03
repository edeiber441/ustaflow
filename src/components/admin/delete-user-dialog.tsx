"use client"

import { useState, useTransition } from "react"
import { Loader2, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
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
  deleteClientUserAction,
  type AdminActionResult,
} from "@/app/(dashboard)/admin/actions"

interface DeleteUserDialogProps {
  id: string
  email: string
  /** Si es true, no se puede borrar (es el admin actual). */
  disabled?: boolean
  onDeleted?: () => void
}

export function DeleteUserDialog({
  id,
  email,
  disabled,
  onDeleted,
}: DeleteUserDialogProps) {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState("")
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) {
      setTyped("")
      setError(null)
    }
  }

  const handleDelete = () => {
    setError(null)
    startTransition(async () => {
      const result: AdminActionResult = await deleteClientUserAction(
        id,
        typed
      )
      if (result.ok) {
        toast.success(result.message || "Usuario eliminado")
        handleOpenChange(false)
        onDeleted?.()
      } else {
        setError(result.message || "Error al eliminar")
        toast.error(result.message || "Error al eliminar")
      }
    })
  }

  const canDelete = typed.trim().toLowerCase() === email.trim().toLowerCase()

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-muted-foreground hover:text-destructive"
          aria-label={`Eliminar a ${email}`}
          disabled={disabled}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Eliminar usuario</DialogTitle>
          <DialogDescription>
            Esta acción es <strong>permanente</strong> y borrará la cuenta, su
            perfil, clientes, citas y finanzas asociados.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <p className="text-sm">
            Para confirmar, escribe el email del usuario:
            <br />
            <code className="mt-1 inline-block rounded bg-muted px-1.5 py-0.5 text-xs font-mono">
              {email}
            </code>
          </p>
          <Input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder={email}
            autoComplete="off"
            disabled={isPending}
          />
          {error ? (
            <p className="rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
            disabled={isPending}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleDelete}
            disabled={isPending || !canDelete}
          >
            {isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Eliminando…
              </>
            ) : (
              "Eliminar definitivamente"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
