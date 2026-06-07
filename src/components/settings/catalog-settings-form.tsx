"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Check, Copy, ExternalLink, Loader2, Store } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { updateCatalogPublicoAction } from "@/app/(dashboard)/settings/actions"

interface CatalogSettingsFormProps {
  /** Estado actual de `tenants.catalogo_publico`. */
  initialEnabled: boolean
  /** URL absoluta del catálogo: `${origin}/catalogo/${slug-or-id}`. */
  catalogoUrl: string
  /** Nombre del negocio (para mostrar como título de la tarjeta-link). */
  businessName: string | null
}

/**
 * Card de "Catálogo Virtual" en /settings.
 *
 * - Toggle para activar/desactivar `tenants.catalogo_publico`.
 * - Link-card con el nombre del negocio + URL debajo + Copy/Preview.
 *
 * El catálogo en sí es server-rendered y no requiere autenticación.
 * Por eso el toggle existe: el Owner decide si quiere exponerlo o no.
 */
export function CatalogSettingsForm({
  initialEnabled,
  catalogoUrl,
  businessName,
}: CatalogSettingsFormProps) {
  const router = useRouter()
  const [isEnabled, setIsEnabled] = useState(initialEnabled)
  const [isPending, startTransition] = useTransition()
  const [copied, setCopied] = useState(false)

  const handleToggle = () => {
    const next = !isEnabled
    // Optimista: actualizamos el switch visual antes del round-trip
    // para que la UI responda instantáneamente. Si el server falla,
    // revertimos.
    setIsEnabled(next)
    const fd = new FormData()
    fd.append("catalogo_publico", next ? "true" : "false")
    startTransition(async () => {
      const result = await updateCatalogPublicoAction(fd)
      if (result.ok) {
        toast.success(result.message ?? "Catálogo actualizado.")
        router.refresh()
      } else {
        setIsEnabled(!next)
        toast.error(result.message ?? "Error al actualizar el catálogo.")
      }
    })
  }

  const handleCopy = async () => {
    if (!catalogoUrl) return
    try {
      await navigator.clipboard.writeText(catalogoUrl)
      setCopied(true)
      toast.success("Enlace copiado.")
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error("No se pudo copiar. Copia manualmente.")
    }
  }

  return (
    <div className="space-y-6">
      {/* Toggle */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-brand-primary-container text-brand-on-primary-container"
            aria-hidden
          >
            <Store className="h-4 w-4" />
          </span>
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">
              Catálogo Virtual público
            </p>
            <p className="text-xs text-muted-foreground">
              Muestra tus productos activos en una página pública. Los
              clientes pueden pedirte por WhatsApp con un mensaje
              pre-armado. No se envía nada automáticamente — el cliente
              decide si lo manda.
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={isEnabled}
          aria-label="Activar catálogo público"
          onClick={handleToggle}
          disabled={isPending}
          className={
            "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-60 " +
            (isEnabled ? "bg-brand-primary" : "bg-muted")
          }
        >
          <span
            className={
              "pointer-events-none inline-block h-5 w-5 transform rounded-full bg-background shadow ring-0 transition-transform " +
              (isEnabled ? "translate-x-5" : "translate-x-0")
            }
          />
          {isPending ? (
            <span className="sr-only">Guardando…</span>
          ) : null}
        </button>
      </div>

      {/* URL pública — link card con el nombre del negocio */}
      <div className="space-y-2">
        <p className="text-xs font-medium text-foreground">
          Enlace del catálogo
        </p>
        <div className="flex items-stretch gap-2">
          <div
            className="flex flex-1 flex-col justify-center gap-1 rounded-md border border-border bg-brand-primary-container px-4 py-3"
          >
            <p className="font-label-md text-label-md font-semibold text-brand-on-primary-container">
              {businessName?.trim() || "Tu negocio"}
            </p>
            <p className="truncate font-mono text-xs text-brand-on-primary-container/80">
              {catalogoUrl || "(URL no disponible)"}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={handleCopy}
            disabled={!catalogoUrl}
            aria-label="Copiar enlace"
          >
            {copied ? (
              <Check className="h-4 w-4 text-brand-primary" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
          </Button>
          {catalogoUrl ? (
            <Button
              type="button"
              variant="outline"
              size="icon"
              asChild
              aria-label="Abrir catálogo en nueva pestaña"
            >
              <a href={catalogoUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-4 w-4" />
              </a>
            </Button>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">
          Comparte este enlace por redes sociales, WhatsApp o tu ficha de
          Google. Si desactivas el catálogo, el enlace mostrará
          «Catálogo no disponible».
        </p>
        {isPending ? (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" />
            Guardando…
          </p>
        ) : null}
      </div>
    </div>
  )
}
