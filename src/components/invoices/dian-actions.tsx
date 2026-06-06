"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import {
  CheckCircle2,
  ExternalLink,
  FileCheck,
  FileX,
  Loader2,
  Send,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { DIAN_STATUS_LABEL, type DianStatus } from "@/types/database"
import {
  emitFacturaToFactusAction,
  toggleInternalInvoiceAction,
} from "@/app/(dashboard)/invoices/actions"

interface DianActionsProps {
  /** Estado actual de envío a la DIAN. */
  dianStatus: DianStatus
  /** URL del PDF legal cuando ya está emitida. */
  dianPdfUrl: string | null
  /** CUFE devuelto por la DIAN (para mostrarlo al usuario). */
  dianCufe: string | null
  /** `true` si la factura está marcada como interna (no se envía a la DIAN). */
  dianExcluded: boolean
  /** Sólo el Owner (no Worker) puede emitir / cambiar marca interna. */
  canEmit: boolean
  /** ID de la factura (necesario para el toggle interno). */
  facturaId: string
}

/**
 * Bloque UI con el estado del envío a la DIAN y las acciones permitidas.
 *
 * Reglas:
 *  - `dian_excluded = true` ⇒ oculta Emitir y muestra badge "Interna — no DIAN".
 *  - `dian_excluded = false` + `pagada` + Owner + `no_enviada` ⇒ muestra
 *    "Emitir a la DIAN".
 *  - Cualquier estado + `dian_pdf_url` set ⇒ muestra "Ver Factura DIAN".
 *  - Owner + `no_enviada` + no excluida ⇒ botón "Marcar como interna".
 *  - Owner + `no_enviada` + excluida ⇒ botón "Quitar marca interna".
 */
export function DianActions({
  dianStatus,
  dianPdfUrl,
  dianCufe,
  dianExcluded,
  canEmit,
  facturaId,
}: DianActionsProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [isToggling, setIsToggling] = useState(false)
  const [showSentFeedback, setShowSentFeedback] = useState(false)

  function handleEmit() {
    startTransition(async () => {
      const result = await emitFacturaToFactusAction(facturaId)
      if (result.ok) {
        setShowSentFeedback(true)
        toast.success(result.message ?? "Factura emitida a la DIAN.")
        router.refresh()
      } else {
        toast.error(result.message ?? "No se pudo emitir la factura a la DIAN.")
        router.refresh()
      }
    })
  }

  function handleToggleInternal() {
    setIsToggling(true)
    startTransition(async () => {
      const result = await toggleInternalInvoiceAction(
        facturaId,
        !dianExcluded
      )
      setIsToggling(false)
      if (result.ok) {
        toast.success(result.message ?? "Actualizado.")
        router.refresh()
      } else {
        toast.error(result.message ?? "No se pudo cambiar.")
      }
    })
  }

  const statusClass: Record<DianStatus, string> = {
    no_enviada: "border-foreground/30 bg-foreground/10 text-foreground",
    enviada: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    rechazada: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  }

  const canToggleInternal = canEmit && dianStatus === "no_enviada"
  const canEmitNow = canEmit && dianStatus === "no_enviada" && !dianExcluded

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <p className="flex items-center gap-2 text-label-sm font-label-sm text-muted-foreground">
            <FileCheck className="h-3.5 w-3.5" />
            Factura electrónica (DIAN)
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className={cn("border", statusClass[dianStatus])}
            >
              {DIAN_STATUS_LABEL[dianStatus]}
            </Badge>
            {dianExcluded ? (
              <Badge
                variant="outline"
                className="border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                title="Esta factura no se enviará a la DIAN"
              >
                <FileX className="mr-1 h-3 w-3" />
                Interna — no DIAN
              </Badge>
            ) : null}
            {dianCufe ? (
              <span
                className="font-mono text-[11px] text-muted-foreground"
                title={dianCufe}
              >
                CUFE: {dianCufe.slice(0, 12)}…
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {dianPdfUrl ? (
            <Button asChild type="button" variant="outline" size="sm">
              <a
                href={dianPdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Ver factura DIAN en una nueva pestaña"
              >
                <ExternalLink className="mr-2 h-4 w-4" />
                Ver Factura DIAN
              </a>
            </Button>
          ) : null}

          {canToggleInternal ? (
            <Button
              type="button"
              variant={dianExcluded ? "outline" : "ghost"}
              size="sm"
              onClick={handleToggleInternal}
              disabled={isToggling || isPending}
              aria-label={
                dianExcluded
                  ? "Quitar marca de factura interna"
                  : "Marcar esta factura como interna"
              }
            >
              {isToggling ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Guardando…
                </>
              ) : dianExcluded ? (
                <>
                  <CheckCircle2 className="mr-2 h-4 w-4" />
                  Quitar marca interna
                </>
              ) : (
                <>
                  <FileX className="mr-2 h-4 w-4" />
                  Marcar como interna
                </>
              )}
            </Button>
          ) : null}

          {canEmitNow ? (
            <Button
              type="button"
              size="sm"
              onClick={handleEmit}
              disabled={isPending}
              aria-label="Emitir esta factura a la DIAN"
            >
              {isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Preparando…
                </>
              ) : showSentFeedback ? (
                <>
                  <CheckCircle2 className="mr-2 h-4 w-4" />
                  En cola
                </>
              ) : (
                <>
                  <Send className="mr-2 h-4 w-4" />
                  Emitir a la DIAN
                </>
              )}
            </Button>
          ) : null}
        </div>
      </div>

      {dianStatus === "no_enviada" && !canEmit ? (
        <p className="mt-3 text-xs text-muted-foreground">
          Solo el propietario del negocio puede emitir facturas electrónicas a
          la DIAN.
        </p>
      ) : null}
    </div>
  )
}
