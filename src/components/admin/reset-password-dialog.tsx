"use client"

import { useState, useTransition } from "react"
import {
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  RotateCw,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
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
  resetUserPasswordAction,
  sendPasswordResetEmailAction,
  type AdminActionResult,
  type AdminUser,
} from "@/app/(dashboard)/admin/actions"

interface ResetPasswordDialogProps {
  user: AdminUser
}

export function ResetPasswordDialog({ user }: ResetPasswordDialogProps) {
  const [open, setOpen] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [generated, setGenerated] = useState<{ password: string } | null>(null)
  const [emailSent, setEmailSent] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) {
      setError(null)
      setGenerated(null)
      setEmailSent(false)
      setShowPassword(false)
    }
  }

  const copyToClipboard = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value)
      toast.success(`${label} copiado al portapapeles`)
    } catch {
      toast.error("No se pudo copiar")
    }
  }

  const handleGenerate = () => {
    setError(null)
    startTransition(async () => {
      const result: AdminActionResult & { password?: string } =
        await resetUserPasswordAction(user.id)
      if (result.ok && result.password) {
        setGenerated({ password: result.password })
        toast.success("Contraseña temporal generada. Cópiala y compártela con el usuario.")
      } else {
        setError(result.message || "Error al generar contraseña")
        toast.error(result.message || "Error al generar contraseña")
      }
    })
  }

  const handleSendEmail = () => {
    setError(null)
    startTransition(async () => {
      const result: AdminActionResult = await sendPasswordResetEmailAction(
        user.id,
      )
      if (result.ok) {
        setEmailSent(true)
        toast.success(result.message || "Email enviado")
      } else {
        setError(result.message || "Error al enviar email")
        toast.error(result.message || "Error al enviar email")
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          aria-label={`Restablecer contraseña de ${user.email}`}
        >
          <KeyRound className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5" />
            Restablecer contraseña
          </DialogTitle>
          <DialogDescription>
            <span className="font-medium text-foreground">{user.email}</span>
            {user.businessName ? ` · ${user.businessName}` : ""}
          </DialogDescription>
        </DialogHeader>

        {generated ? (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Esta contraseña se mostrará <strong>una sola vez</strong>. Cópiala
              y compártela con el usuario por un canal seguro.
            </p>
            <div className="flex items-center gap-2 rounded-md border bg-muted/40 px-3 py-2">
              <code className="flex-1 truncate font-mono text-sm">
                {showPassword
                  ? generated.password
                  : "•".repeat(generated.password.length)}
              </code>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? "Ocultar" : "Mostrar"}
              >
                {showPassword ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={() =>
                  copyToClipboard(generated.password, "Contraseña")
                }
                aria-label="Copiar contraseña"
              >
                <Copy className="h-3.5 w-3.5" />
              </Button>
            </div>
            <Separator />
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={handleGenerate}
              disabled={isPending}
            >
              {isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <RotateCw className="mr-2 h-4 w-4" />
              )}
              Generar otra
            </Button>
          </div>
        ) : emailSent ? (
          <div className="space-y-3">
            <div className="rounded-md border bg-card p-3 text-sm">
              <p className="flex items-center gap-2 font-medium text-foreground">
                <Mail className="h-4 w-4 text-muted-foreground" />
                Email enviado
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Revisa la bandeja de {user.email}. Si no llega, comprueba la
                configuración SMTP en Supabase.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={handleSendEmail}
              disabled={isPending}
            >
              {isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Mail className="mr-2 h-4 w-4" />
              )}
              Reenviar
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Elige cómo quieres restablecer la contraseña. La contraseña
              actual no se puede ver (Supabase solo guarda hashes).
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Button
                type="button"
                variant="outline"
                className="h-auto flex-col items-start gap-1 whitespace-normal p-3 text-left"
                onClick={handleGenerate}
                disabled={isPending}
              >
                <span className="flex items-center gap-2 font-medium">
                  <KeyRound className="h-4 w-4" />
                  Generar temporal
                </span>
                <span className="text-xs font-normal text-muted-foreground">
                  Crea una nueva y te la muestra una vez para que la
                  compartas.
                </span>
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-auto flex-col items-start gap-1 whitespace-normal p-3 text-left"
                onClick={handleSendEmail}
                disabled={isPending}
              >
                <span className="flex items-center gap-2 font-medium">
                  <Mail className="h-4 w-4" />
                  Enviar email
                </span>
                <span className="text-xs font-normal text-muted-foreground">
                  El usuario recibe un link de Supabase para crear una
                  nueva.
                </span>
              </Button>
            </div>
            {error ? (
              <p
                role="alert"
                className="rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive"
              >
                {error}
              </p>
            ) : null}
          </div>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
          >
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
