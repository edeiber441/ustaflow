"use client"

import { useEffect, useState, useTransition } from "react"
import { Copy, Link2, Loader2, RotateCw } from "lucide-react"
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
import { Input } from "@/components/ui/input"
import {
  getMyBookingLinkAction,
  regenerateMyBookingLinkAction,
  type MyBookingLinkResult,
} from "@/app/(dashboard)/settings/actions"

interface MyBookingLinkCardProps {
  /** Token inicial del tenant (leído server-side en /settings/page). */
  initialToken: string | null
  /** URL inicial absoluta (server-side, ya armada con el host del request). */
  initialUrl: string
}

export function MyBookingLinkCard({
  initialToken,
  initialUrl,
}: MyBookingLinkCardProps) {
  const [url, setUrl] = useState(initialUrl)
  const [token, setToken] = useState(initialToken)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [isPending, startTransition] = useTransition()

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      toast.success("Link copiado al portapapeles")
    } catch {
      // Fallback: select+copy via DOM
      const input = document.getElementById(
        "my-booking-link-input",
      ) as HTMLInputElement | null
      if (input) {
        input.select()
        document.execCommand("copy")
        toast.success("Link copiado al portapapeles")
      } else {
        toast.error("No se pudo copiar. Cópialo manualmente.")
      }
    }
  }

  const handleRegenerate = () => {
    startTransition(async () => {
      const result: MyBookingLinkResult = await regenerateMyBookingLinkAction()
      if (result.ok && result.url && result.token) {
        setUrl(result.url)
        setToken(result.token)
        toast.success(result.message ?? "Link regenerado.")
      } else {
        toast.error(result.message ?? "No se pudo regenerar el link.")
      }
      setConfirmOpen(false)
    })
  }

  // Refresh defensivo por si getMyBookingLinkAction crea el token on-the-fly
  // en un tenant legacy que no tenía. En el render normal, initialUrl ya
  // trae el token válido.
  const ensureFresh = () => {
    startTransition(async () => {
      const result: MyBookingLinkResult = await getMyBookingLinkAction()
      if (result.ok && result.url && result.token) {
        setUrl(result.url)
        setToken(result.token)
      }
    })
  }
  // Re-fetch en mount (no en SSR) por si initialToken era null.
  useEffect(() => {
    if (!initialToken) ensureFresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <label
          htmlFor="my-booking-link-input"
          className="text-sm font-medium leading-none"
        >
          Tu link público
        </label>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Input
            id="my-booking-link-input"
            value={url}
            readOnly
            className="font-mono text-xs"
            onFocus={(e) => e.currentTarget.select()}
          />
          <Button
            type="button"
            variant="outline"
            onClick={handleCopy}
            className="shrink-0"
            disabled={isPending}
          >
            <Copy className="mr-2 h-4 w-4" />
            Copiar
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Comparte esta URL por WhatsApp, Instagram o tu bio. Tus clientes
          podrán agendar una cita sin necesidad de crear cuenta.
        </p>
      </div>

      {token ? (
        <div className="flex items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <Link2 className="h-4 w-4 shrink-0" />
            <span>
              ¿Se filtró el link? Regenéralo para invalidar el anterior
              inmediatamente.
            </span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setConfirmOpen(true)}
            disabled={isPending}
            className="shrink-0 border-amber-300 hover:bg-amber-100 dark:border-amber-800 dark:hover:bg-amber-950/50"
          >
            <RotateCw className="mr-1.5 h-3.5 w-3.5" />
            Regenerar
          </Button>
        </div>
      ) : null}

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>¿Regenerar el link de reservas?</DialogTitle>
            <DialogDescription>
              El link anterior quedará inválido de inmediato. Cualquier persona
              que lo tenga guardado (en WhatsApp, Instagram, email, etc.) verá
              un error 404 al intentar reservar. Esta acción no se puede
              deshacer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setConfirmOpen(false)}
              disabled={isPending}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={handleRegenerate}
              disabled={isPending}
              variant="destructive"
            >
              {isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Regenerando…
                </>
              ) : (
                <>
                  <RotateCw className="mr-2 h-4 w-4" />
                  Sí, regenerar
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
