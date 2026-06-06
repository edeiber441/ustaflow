"use client"

import { useEffect, useState, useTransition } from "react"
import { Copy, Link2, Loader2, RotateCw, Share2 } from "lucide-react"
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

interface CalendarShareButtonProps {
  /** Token inicial del tenant (leído server-side en /calendar/page). */
  initialToken: string | null
  /** URL inicial absoluta (server-side, ya armada con el host del request). */
  initialUrl: string
}

/**
 * Botón compacto para la barra de herramientas del calendario: abre un
 * dialog con el link público de reservas para que el Owner lo comparta
 * con sus clientes por WhatsApp, Instagram, bio, etc.
 *
 * Misma fuente de verdad que el card de Settings: `tenants.public_booking_token`.
 * Si el tenant no tiene token (legacy post-005), el dialog lo genera
 * "on-the-fly" al primer click vía `getMyBookingLinkAction`.
 */
export function CalendarShareButton({
  initialToken,
  initialUrl,
}: CalendarShareButtonProps) {
  const [open, setOpen] = useState(false)
  const [url, setUrl] = useState(initialUrl)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [isPending, startTransition] = useTransition()

  // Si el tenant no tenía token (legacy), lo generamos al abrir el dialog.
  useEffect(() => {
    if (open && !initialToken) {
      startTransition(async () => {
        const result: MyBookingLinkResult = await getMyBookingLinkAction()
        if (result.ok && result.url) setUrl(result.url)
      })
    }
  }, [open, initialToken])

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      toast.success("Link copiado al portapapeles")
    } catch {
      const input = document.getElementById(
        "calendar-share-link-input",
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
      if (result.ok && result.url) {
        setUrl(result.url)
        toast.success(
          result.message ?? "Link regenerado. El anterior ya no funciona.",
        )
      } else {
        toast.error(result.message ?? "No se pudo regenerar el link.")
      }
      setConfirmOpen(false)
    })
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
      >
        <Share2 className="mr-2 h-4 w-4" />
        Compartir link
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Link público para tus clientes</DialogTitle>
            <DialogDescription>
              Comparte esta URL por WhatsApp, Instagram o tu bio. Tus clientes
              podrán agendar una cita sin crear cuenta.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Input
                id="calendar-share-link-input"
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
            <div className="flex items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
              <div className="flex items-center gap-2">
                <Link2 className="h-4 w-4 shrink-0" />
                <span>¿Se filtró? Regenéralo para invalidar el anterior.</span>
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
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>¿Regenerar el link de reservas?</DialogTitle>
            <DialogDescription>
              El link anterior quedará inválido de inmediato. Cualquier
              persona que lo tenga guardado verá un error 404 al intentar
              reservar. Esta acción no se puede deshacer.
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
    </>
  )
}
