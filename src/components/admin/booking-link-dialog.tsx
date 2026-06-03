"use client"

import { useState, useTransition } from "react"
import { Copy, ExternalLink, Link as LinkIcon, Loader2, RefreshCw } from "lucide-react"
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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  ensureBookingTokenAction,
  regenerateBookingTokenAction,
} from "@/app/(dashboard)/admin/actions"
import type { AdminUser } from "@/app/(dashboard)/admin/actions"

interface BookingLinkDialogProps {
  user: AdminUser
}

/**
 * Devuelve la base URL que debe usarse para construir el link público.
 * Prioridad:
 *   1. NEXT_PUBLIC_APP_URL (configurable en .env / Vercel)
 *   2. window.location.origin (auto-detecta en el cliente)
 *   3. "" mientras se hidrata el cliente
 */
function getAppBaseUrl(): string {
  const fromEnv = process.env.NEXT_PUBLIC_APP_URL?.trim()
  if (fromEnv && fromEnv.length > 0) {
    return fromEnv.replace(/\/+$/, "") // quitar slash final
  }
  if (typeof window !== "undefined") {
    return window.location.origin
  }
  return ""
}

export function BookingLinkDialog({ user }: BookingLinkDialogProps) {
  const [open, setOpen] = useState(false)
  const [token, setToken] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isRegenerating, startRegenerate] = useTransition()

  const loadToken = async () => {
    setIsLoading(true)
    setError(null)
    try {
      const res = await ensureBookingTokenAction(user.id)
      if (res.ok && res.token) {
        setToken(res.token)
      } else {
        const msg = res.message || "No se pudo obtener el link"
        setError(msg)
        toast.error(msg)
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Error desconocido al cargar el link"
      setError(msg)
      toast.error(msg)
    } finally {
      setIsLoading(false)
    }
  }

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (next && !token && !error) {
      // Carga inicial al abrir (solo si no hay token ni error previo)
      void loadToken()
    } else if (!next) {
      // Limpia al cerrar para que la próxima vez sea fresca
      setToken(null)
      setError(null)
    }
  }

  const baseUrl = getAppBaseUrl()
  const fullUrl = token ? `${baseUrl}/reservar/${token}` : ""

  const copy = async () => {
    if (!fullUrl) return
    try {
      await navigator.clipboard.writeText(fullUrl)
      toast.success("Link copiado al portapapeles")
    } catch {
      toast.error("No se pudo copiar")
    }
  }

  const handleRegenerate = () => {
    if (
      !confirm(
        "¿Regenerar el link? El link anterior dejará de funcionar inmediatamente."
      )
    ) {
      return
    }
    startRegenerate(async () => {
      const res = await regenerateBookingTokenAction(user.id)
      if (res.ok && res.token) {
        setToken(res.token)
        setError(null)
        toast.success("Link regenerado. Comparte el nuevo.")
      } else {
        const msg = res.message || "Error al regenerar"
        setError(msg)
        toast.error(msg)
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
          aria-label={`Link público de ${user.email}`}
        >
          <LinkIcon className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Link público de reservas</DialogTitle>
          <DialogDescription>
            <span className="font-medium text-foreground">{user.email}</span>
            {user.businessName ? ` · ${user.businessName}` : ""}
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Cargando link…
          </div>
        ) : error ? (
          <div className="space-y-3">
            <p
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
            >
              {error}
            </p>
            <p className="text-xs text-muted-foreground">
              Si la columna <code className="rounded bg-muted px-1">public_booking_token</code>{" "}
              no existe, ejecuta la migración{" "}
              <code className="rounded bg-muted px-1">004_booking_token.sql</code>{" "}
              en el SQL Editor de Supabase.
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => void loadToken()}
              className="w-full"
            >
              <RefreshCw className="mr-2 h-4 w-4" />
              Reintentar
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <Label htmlFor="booking-link">URL pública</Label>
            <div className="flex items-center gap-2">
              <Input
                id="booking-link"
                readOnly
                value={fullUrl}
                onClick={(e) => (e.target as HTMLInputElement).select()}
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={copy}
                aria-label="Copiar"
                disabled={!fullUrl}
              >
                <Copy className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                asChild={!!fullUrl}
                disabled={!fullUrl}
              >
                <a
                  href={fullUrl || "#"}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Abrir en nueva pestaña"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              </Button>
            </div>

            <div className="rounded-md border bg-muted/30 p-3 text-xs text-muted-foreground">
              <p>
                Cualquier persona con este link puede agendar una cita a nombre
                de{" "}
                <strong className="text-foreground">
                  {user.businessName || "este negocio"}
                </strong>
                . Compártelo por WhatsApp, Instagram o donde quieras.
              </p>
              {process.env.NEXT_PUBLIC_APP_URL ? (
                <p className="mt-1">
                  Usando <code className="rounded bg-background px-1">NEXT_PUBLIC_APP_URL</code>{" "}
                  como base.
                </p>
              ) : null}
            </div>
          </div>
        )}

        <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          <Button
            type="button"
            variant="outline"
            onClick={handleRegenerate}
            disabled={isLoading || isRegenerating || !token}
          >
            {isRegenerating ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Regenerando…
              </>
            ) : (
              <>
                <RefreshCw className="mr-2 h-4 w-4" />
                Regenerar link
              </>
            )}
          </Button>
          <Button type="button" onClick={copy} disabled={!fullUrl}>
            <Copy className="mr-2 h-4 w-4" />
            Copiar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
