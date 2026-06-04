"use client"

import { useEffect, useState, useTransition } from "react"
import { Copy, Key, Loader2, ShieldOff } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { MODULES, MODULE_LABELS } from "@/lib/auth/permissions"
import {
  createWorkerLoginAction,
  getWorkerPermissionsAction,
  resetWorkerPasswordAction,
  revokeWorkerAccessAction,
  updateWorkerPermissionsAction,
  type AccessActionResult,
} from "@/app/(dashboard)/workers/access-actions"
import {
  DEFAULT_WORKER_PERMISSIONS,
  type WorkerPermissions,
} from "@/lib/validators/worker-access"
import type { Trabajador } from "@/types/database"

interface WorkerAccessDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  trabajador: Trabajador
}

type Mode = "menu" | "form" | "password"

export function WorkerAccessDialog({
  open,
  onOpenChange,
  trabajador,
}: WorkerAccessDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/*
        Forzamos remount cuando cambia el trabajador o se abre/cierra el dialog,
        así el estado interno se inicializa desde props (sin setState en effect).
      */}
      <AccessDialogBody
        key={`${trabajador.id}-${open ? "open" : "closed"}`}
        trabajador={trabajador}
        onClose={() => onOpenChange(false)}
      />
    </Dialog>
  )
}

interface AccessDialogBodyProps {
  trabajador: Trabajador
  onClose: () => void
}

function AccessDialogBody({ trabajador, onClose }: AccessDialogBodyProps) {
  const hasAccess = Boolean(trabajador.user_id)
  const [mode, setMode] = useState<Mode>("menu")
  const [isEditing, setIsEditing] = useState(false)
  const [permissions, setPermissions] = useState<WorkerPermissions>(
    DEFAULT_WORKER_PERMISSIONS,
  )
  const [revealedPassword, setRevealedPassword] = useState<string | null>(null)
  const [confirmRevoke, setConfirmRevoke] = useState(false)
  const [loadingPerms, setLoadingPerms] = useState<boolean>(Boolean(trabajador.user_id))
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    if (!hasAccess) return
    let cancelled = false
    getWorkerPermissionsAction(trabajador.id)
      .then((p) => {
        if (cancelled) return
        if (p) setPermissions(p)
        setLoadingPerms(false)
      })
      .catch(() => {
        if (!cancelled) setLoadingPerms(false)
      })
    return () => {
      cancelled = true
    }
  }, [trabajador.id, hasAccess])

  const handleCreate = () => {
    if (!trabajador.email) {
        toast.error("El colaborador no tiene email. Añade uno en su ficha.")
      return
    }
    startTransition(async () => {
      const result: AccessActionResult = await createWorkerLoginAction(
        trabajador.id,
        JSON.stringify(permissions),
      )
      if (result.ok) {
        toast.success(result.message || "Acceso creado.")
        if (result.password) {
          setRevealedPassword(result.password)
          setMode("password")
        } else {
          onClose()
        }
      } else {
        toast.error(result.message || "Error al crear acceso.")
      }
    })
  }

  const handleSavePermissions = () => {
    startTransition(async () => {
      const result = await updateWorkerPermissionsAction(
        trabajador.id,
        JSON.stringify(permissions),
      )
      if (result.ok) {
        toast.success(result.message || "Permisos actualizados.")
        setMode("menu")
        setIsEditing(false)
      } else {
        toast.error(result.message || "Error al actualizar permisos.")
      }
    })
  }

  const handleResetPassword = () => {
    startTransition(async () => {
      const result = await resetWorkerPasswordAction(trabajador.id)
      if (result.ok) {
        toast.success(result.message || "Contraseña restablecida.")
        if (result.password) {
          setRevealedPassword(result.password)
          setMode("password")
        }
      } else {
        toast.error(result.message || "Error al restablecer contraseña.")
      }
    })
  }

  const handleRevoke = () => {
    startTransition(async () => {
      const result = await revokeWorkerAccessAction(trabajador.id)
      if (result.ok) {
        toast.success(result.message || "Acceso revocado.")
        onClose()
      } else {
        toast.error(result.message || "Error al revocar acceso.")
      }
    })
  }

  const handleCopyPassword = () => {
    if (!revealedPassword) return
    void navigator.clipboard.writeText(revealedPassword).then(() => {
      toast.success("Contraseña copiada al portapapeles.")
    })
  }

  return (
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Acceso de {trabajador.nombre}</DialogTitle>
        <DialogDescription>
          {hasAccess
            ? "Gestiona el login, contraseña y permisos de este colaborador."
            : "Crea un login para que este colaborador pueda entrar al panel."}
        </DialogDescription>
      </DialogHeader>

      {mode === "menu" && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Estado:</span>
            {hasAccess ? (
              <Badge>
                <Key className="mr-1 h-3 w-3" /> Con acceso
              </Badge>
            ) : (
              <Badge variant="secondary">Sin acceso</Badge>
            )}
          </div>

          {hasAccess ? (
            <>
              {loadingPerms ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Cargando permisos…
                </div>
              ) : (
                <div className="text-sm">
                  <p className="text-muted-foreground">Email de acceso:</p>
                  <p className="font-mono text-xs">{trabajador.email}</p>
                </div>
              )}

              {confirmRevoke ? (
                <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 space-y-2">
                  <p className="text-sm text-destructive">
                    ¿Seguro que quieres revocar el acceso de{" "}
                    <strong>{trabajador.nombre}</strong>? El usuario no podrá
                    iniciar sesión, pero sus datos (citas, facturas…) se
                    conservan.
                  </p>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={handleRevoke}
                      disabled={isPending}
                    >
                      {isPending ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <ShieldOff className="mr-2 h-4 w-4" />
                      )}
                      Sí, revocar
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setConfirmRevoke(false)}
                      disabled={isPending}
                    >
                      Cancelar
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setIsEditing(true)
                      setMode("form")
                    }}
                    disabled={isPending}
                  >
                    Editar permisos
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleResetPassword}
                    disabled={isPending}
                  >
                    {isPending ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : null}
                    Restablecer contraseña
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => setConfirmRevoke(true)}
                    disabled={isPending}
                  >
                    <ShieldOff className="mr-2 h-4 w-4" />
                    Revocar acceso
                  </Button>
                </div>
              )}
            </>
          ) : (
            <>
              {trabajador.email ? (
                <Button
                  type="button"
                  onClick={() => {
                    setIsEditing(false)
                    setMode("form")
                  }}
                  disabled={isPending}
                >
                  <Key className="mr-2 h-4 w-4" />
                  Crear acceso
                </Button>
              ) : (
                <p className="rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-amber-700 dark:text-amber-300">
                  Este colaborador no tiene email. Añade uno en su ficha para
                  poder crear su acceso.
                </p>
              )}
            </>
          )}
        </div>
      )}

      {mode === "form" && (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {isEditing
              ? "Marca los módulos a los que tendrá acceso este colaborador."
              : "Marca los módulos a los que tendrá acceso este colaborador al crear su login."}
          </p>
          <PermissionsGrid
            value={permissions}
            onChange={setPermissions}
            disabled={isPending}
          />
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setMode("menu")
                setIsEditing(false)
              }}
              disabled={isPending}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={isEditing ? handleSavePermissions : handleCreate}
              disabled={isPending}
            >
              {isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              {isEditing ? "Guardar permisos" : "Crear acceso"}
            </Button>
          </DialogFooter>
        </div>
      )}

      {mode === "password" && revealedPassword && (
        <div className="space-y-4">
          <p className="rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-amber-700 dark:text-amber-300">
            Esta contraseña se muestra <strong>una sola vez</strong>. Cópiala
            y compártela con {trabajador.nombre} por un canal seguro. Después
            no podrás volver a verla.
          </p>
          <div className="flex items-center gap-2">
            <Input
              readOnly
              value={revealedPassword}
              className="font-mono text-sm"
              onClick={(e) => e.currentTarget.select()}
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={handleCopyPassword}
              aria-label="Copiar contraseña"
            >
              <Copy className="h-4 w-4" />
            </Button>
          </div>
          <DialogFooter>
            <Button type="button" onClick={onClose}>
              Listo
            </Button>
          </DialogFooter>
        </div>
      )}
    </DialogContent>
  )
}

interface PermissionsGridProps {
  value: WorkerPermissions
  onChange: (next: WorkerPermissions) => void
  disabled?: boolean
}

function PermissionsGrid({
  value,
  onChange,
  disabled,
}: PermissionsGridProps) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {MODULES.map((m) => (
        <label
          key={m}
          className="flex items-center gap-2 rounded-md border border-input px-3 py-2 text-sm hover:bg-muted/50 cursor-pointer"
        >
          <input
            type="checkbox"
            checked={value[m]}
            disabled={disabled}
            onChange={(e) => onChange({ ...value, [m]: e.target.checked })}
            className="h-4 w-4 rounded border-input text-primary accent-primary focus:ring-2 focus:ring-ring"
          />
          <span>{MODULE_LABELS[m]}</span>
        </label>
      ))}
    </div>
  )
}
