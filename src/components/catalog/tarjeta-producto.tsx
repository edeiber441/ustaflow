"use client"

import { Minus, Package, Plus } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { formatCOP, truncarTexto } from "@/lib/format"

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

interface TarjetaProductoProps {
  producto: Producto
  /** Cantidad actualmente en el pedido (0 = no seleccionado). */
  cantidad: number
  onCantidadChange: (next: number) => void
}

const MAX_DESC = 90
const MIN_CANTIDAD = 1
const MAX_CANTIDAD = 99

/**
 * Tarjeta de producto en la grilla del catálogo público.
 *
 * Sigue el design system "Precision Minimalist" del Stitch "Mateo y
 * princesa" (migración 028) adaptado a mis convenciones:
 *   - rounded-xl (0.75rem) en vez de rounded-lg
 *   - imagen 4:3 con `group-hover:scale-105` y duración 500ms
 *   - stepper `−` / N / `+` con tokens de marca; reemplaza al botón
 *     "Comprar" unitario (migración 029: el catálogo ahora es un
 *     pedido multi-producto)
 *   - precio con `mt-auto` lo empuja al fondo de la card
 *   - badge categoría INLINE con el título (no superpuesto) — más limpio
 *   - sin stock: el stepper se reemplaza por la etiqueta "Agotado"
 *
 * Visual de "en el pedido": cuando `cantidad > 0`, el borde pasa a
 * `border-brand-primary` y la sombra es más marcada. Sutil, para no
 * robarle protagonismo a la grilla.
 */
export function TarjetaProducto({
  producto,
  cantidad,
  onCantidadChange,
}: TarjetaProductoProps) {
  const stockNum = Number(producto.stock)
  const agotado = stockNum <= 0
  const enPedido = cantidad > 0
  const descCorta = producto.descripcion
    ? truncarTexto(producto.descripcion, MAX_DESC)
    : null

  const stockMax = agotado
    ? 0
    : Math.max(MIN_CANTIDAD, Math.min(MAX_CANTIDAD, stockNum))

  const handleDecrement = () => {
    onCantidadChange(Math.max(0, cantidad - 1))
  }
  const handleIncrement = () => {
    onCantidadChange(Math.min(stockMax, cantidad + 1))
  }

  return (
    <article
      className={cn(
        "group flex h-full flex-col overflow-hidden rounded-xl border bg-card shadow-sm transition-all hover:shadow-md",
        enPedido
          ? "border-brand-primary shadow-md ring-1 ring-brand-primary/30"
          : "border-border/30",
      )}
    >
      {/* Imagen 4:3 con object-cover + zoom en hover */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
        {producto.imagen_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={producto.imagen_url}
            alt={producto.nombre}
            className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <Package className="h-12 w-12 text-muted-foreground/50" />
          </div>
        )}
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col gap-3 p-6">
        {/* Título + badge categoría (inline, derecha) */}
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-2 font-headline-md text-headline-md text-foreground">
            {producto.nombre}
          </h3>
          {producto.categoria_nombre ? (
            <span
              className="shrink-0 rounded-md px-2 py-0.5 font-label-md text-label-md"
              style={{
                backgroundColor: producto.categoria_color
                  ? `${producto.categoria_color}1a`
                  : undefined,
                color: producto.categoria_color ?? undefined,
              }}
            >
              {producto.categoria_nombre}
            </span>
          ) : null}
        </div>

        {descCorta ? (
          <p className="line-clamp-3 font-body-md text-body-md text-muted-foreground">
            {descCorta}
          </p>
        ) : null}

        <p className="mt-auto mb-3 font-mono text-[20px] font-semibold leading-none tracking-tight tabular-nums text-foreground">
          {formatCOP(Number(producto.precio))}
        </p>

        {agotado ? (
          <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-center font-label-md text-label-md text-muted-foreground">
            Agotado
          </div>
        ) : (
          <div
            className={cn(
              "flex items-center justify-between gap-2 rounded-md border px-2 py-1.5 transition-colors",
              enPedido
                ? "border-brand-primary bg-brand-primary-container"
                : "border-border bg-background",
            )}
            role="group"
            aria-label={`Cantidad de ${producto.nombre}`}
          >
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={handleDecrement}
              disabled={cantidad <= 0}
              aria-label="Disminuir cantidad"
              className="text-brand-primary hover:bg-brand-primary/10 disabled:text-muted-foreground"
            >
              <Minus className="h-4 w-4" />
            </Button>
            <span
              className="min-w-[2ch] text-center font-mono text-base font-semibold tabular-nums text-brand-primary"
              aria-live="polite"
            >
              {cantidad}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={handleIncrement}
              disabled={cantidad >= stockMax}
              aria-label="Aumentar cantidad"
              className="text-brand-primary hover:bg-brand-primary/10 disabled:text-muted-foreground"
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>
    </article>
  )
}
