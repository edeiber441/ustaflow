"use client"

import { useMemo, useState } from "react"
import { MessageCircle, Package, Trash2 } from "lucide-react"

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
import { Textarea } from "@/components/ui/textarea"
import { PhoneInput } from "@/components/ui/phone-input"
import {
  buildWhatsappLink,
  formatCatalogOrderMessage,
} from "@/lib/whatsapp"

interface Producto {
  id: string
  nombre: string
  descripcion: string | null
  precio: number
  stock: number
  sku: string | null
  imagen_url: string | null
  category_id: string | null
  categoria_nombre: string | null
  categoria_color: string | null
}

export interface CompraItem {
  producto: Producto
  cantidad: number
  precioUnitarioTexto: string
  subtotalTexto: string
}

interface CompraModalProps {
  items: CompraItem[]
  totalTexto: string
  businessName: string
  whatsappNumber: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

interface WhatsAppPopupState {
  link: string
  mensaje: string
}

/**
 * Modal unificado de pedido (migración 029).
 *
 * Acepta una lista de `items` (1+ productos) en vez de un único
 * producto. Pantalla 1 muestra un resumen compacto de cada item
 * (imagen, nombre, qty × unitario = subtotal) + el form de contacto.
 * Pantalla 2 muestra el preview del mensaje con el pedido completo
 * formateado por `formatCatalogOrderMessage` (que ya aceptaba arrays).
 *
 * El padre (`CatalogoGrid`) usa `key={ids.join("|")}` para remontar el
 * modal cuando la composición del pedido cambia, manteniendo el form
 * consistente con el estado actual.
 */
export function CompraModal({
  items,
  totalTexto,
  businessName,
  whatsappNumber,
  open,
  onOpenChange,
}: CompraModalProps) {
  const [nombre, setNombre] = useState("")
  const [telefono, setTelefono] = useState("")
  const [direccion, setDireccion] = useState("")
  const [notas, setNotas] = useState("")
  // Pantalla final con el link wa.me. Si es null, mostramos el form.
  // Cuando es no-null, mostramos la pantalla de confirmación con el
  // botón "Enviar por WhatsApp" (NO auto-open: el usuario decide
  // conscientemente).
  const [popup, setPopup] = useState<WhatsAppPopupState | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Validación mínima del form. El "+57" lo agrega PhoneInput; acá
  // validamos que `telefono` (canónico) tenga al menos 12 dígitos
  // (e.g. "+573001234567").
  const isFormValid = useMemo(
    () => nombre.trim().length >= 2 && /\+\d{10,15}$/.test(telefono.trim()),
    [nombre, telefono],
  )

  const hasItems = items.length > 0

  const handleContinuar = (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!hasItems) {
      setError("Tu pedido está vacío. Agrega al menos un producto.")
      return
    }
    if (!isFormValid) {
      setError("Completa tu nombre y un teléfono válido.")
      return
    }
    if (!whatsappNumber) {
      setError(
        "El negocio aún no configuró un WhatsApp. Contacta directamente al negocio.",
      )
      return
    }
    const mensaje = formatCatalogOrderMessage({
      clienteNombre: nombre.trim(),
      clienteTelefono: telefono.trim(),
      clienteDireccion: direccion.trim() || null,
      notas: notas.trim() || null,
      businessName,
      items: items.map((it) => ({
        nombre: it.producto.nombre,
        cantidad: it.cantidad,
        precioUnitarioTexto: it.precioUnitarioTexto,
        subtotalTexto: it.subtotalTexto,
      })),
      totalTexto,
    })
    const link = buildWhatsappLink(whatsappNumber, mensaje)
    if (!link) {
      setError("El número de WhatsApp del negocio no es válido.")
      return
    }
    setPopup({ link, mensaje })
  }

  const handleEnviarWhatsApp = () => {
    if (!popup?.link) return
    // window.open directo: wa.me se abre en nueva pestaña. NO usamos
    // target="_blank" en un <a> porque queremos que el popup se
    // cierre automáticamente después.
    window.open(popup.link, "_blank", "noopener,noreferrer")
    // Cerramos el modal tras abrir WhatsApp — el cliente ya inició la
    // acción, mantener el popup abierto sería ruido.
    onOpenChange(false)
  }

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setPopup(null)
      setError(null)
    }
    onOpenChange(next)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {popup ? "Enviar pedido por WhatsApp" : "Tu pedido"}
          </DialogTitle>
          <DialogDescription>
            {popup
              ? "Revisa el mensaje y envíalo. El negocio te confirmará disponibilidad y total."
              : hasItems
                ? `${items.length} ${items.length === 1 ? "producto seleccionado" : "productos seleccionados"}. Completa tus datos para enviar el pedido.`
                : "Tu pedido está vacío."}
          </DialogDescription>
        </DialogHeader>

        {popup ? (
          <div className="space-y-6">
            <div className="rounded-xl border border-border bg-muted/40 p-4">
              <p className="mb-2 font-label-md text-label-md text-muted-foreground">
                Vista previa del mensaje
              </p>
              <pre className="max-h-60 overflow-auto whitespace-pre-wrap font-body-md text-body-md text-foreground">
                {popup.mensaje}
              </pre>
            </div>
            <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setPopup(null)}
                className="w-full sm:w-auto"
              >
                Editar pedido
              </Button>
              <Button
                type="button"
                onClick={handleEnviarWhatsApp}
                className="w-full bg-brand-primary font-label-md text-label-md text-brand-on-primary hover:bg-brand-primary-hover sm:w-auto"
              >
                <MessageCircle className="h-5 w-5" />
                Enviar por WhatsApp
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={handleContinuar} className="space-y-5">
            {/* Resumen de items */}
            <div
              className="max-h-64 space-y-2 overflow-y-auto rounded-xl border border-border bg-muted/40 p-3"
              aria-label="Resumen del pedido"
            >
              {hasItems ? (
                items.map((it) => (
                  <div
                    key={it.producto.id}
                    className="flex items-center gap-3 rounded-lg bg-background p-2"
                  >
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted">
                      {it.producto.imagen_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={it.producto.imagen_url}
                          alt={it.producto.nombre}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Package className="h-5 w-5 text-muted-foreground" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-1 font-label-md text-label-md text-foreground">
                        {it.producto.nombre}
                      </p>
                      <p className="font-mono text-xs tabular-nums text-muted-foreground">
                        {it.cantidad} × {it.precioUnitarioTexto}
                      </p>
                    </div>
                    <p className="shrink-0 font-mono text-sm font-semibold tabular-nums text-foreground">
                      {it.subtotalTexto}
                    </p>
                  </div>
                ))
              ) : (
                <p className="px-1 py-3 text-center font-body-md text-body-md text-muted-foreground">
                  Aún no agregaste productos.
                </p>
              )}
            </div>

            {/* Total */}
            {hasItems ? (
              <div className="flex items-baseline justify-between border-t border-border pt-3">
                <span className="font-label-md text-label-md text-muted-foreground">
                  Total
                </span>
                <span className="font-mono text-xl font-semibold tabular-nums text-brand-primary">
                  {totalTexto}
                </span>
              </div>
            ) : null}

            {/* Datos del cliente */}
            <div className="space-y-2">
              <label
                htmlFor="cliente-nombre"
                className="font-label-md text-label-md text-foreground"
              >
                Tu nombre
              </label>
              <Input
                id="cliente-nombre"
                autoComplete="name"
                placeholder="Ej. María"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                maxLength={60}
                required
              />
            </div>

            <div className="space-y-2">
              <label
                htmlFor="cliente-telefono"
                className="font-label-md text-label-md text-foreground"
              >
                Tu WhatsApp
              </label>
              <PhoneInput
                id="cliente-telefono"
                value={telefono}
                onValueChange={setTelefono}
                placeholder="300 123 4567"
                autoComplete="tel"
                required
              />
              <p className="font-body-md text-body-md text-muted-foreground">
                Lo usaremos para que el negocio te confirme la disponibilidad.
              </p>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="cliente-direccion"
                className="font-label-md text-label-md text-foreground"
              >
                Dirección de entrega{" "}
                <span className="font-normal text-muted-foreground">
                  (opcional)
                </span>
              </label>
              <Input
                id="cliente-direccion"
                autoComplete="street-address"
                placeholder="Calle 123 #45-67, Barrio, Ciudad"
                value={direccion}
                onChange={(e) => setDireccion(e.target.value)}
                maxLength={200}
              />
            </div>

            <div className="space-y-2">
              <label
                htmlFor="cliente-notas"
                className="font-label-md text-label-md text-foreground"
              >
                Notas{" "}
                <span className="font-normal text-muted-foreground">
                  (opcional)
                </span>
              </label>
              <Textarea
                id="cliente-notas"
                placeholder="Talla, color, horario preferido…"
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                rows={2}
                maxLength={300}
              />
            </div>

            {error ? (
              <p
                role="alert"
                className="rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 font-body-md text-body-md text-destructive"
              >
                {error}
              </p>
            ) : null}

            <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                className="w-full sm:w-auto"
              >
                <Trash2 className="h-4 w-4" />
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={!isFormValid || !hasItems}
                className="w-full bg-brand-primary font-label-md text-label-md text-brand-on-primary hover:bg-brand-primary-hover sm:w-auto"
              >
                <MessageCircle className="h-5 w-5" />
                Continuar
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
