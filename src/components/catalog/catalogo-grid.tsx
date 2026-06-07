"use client"

import { useCallback, useMemo, useState } from "react"
import { ShoppingBag } from "lucide-react"

import { TarjetaProducto } from "@/components/catalog/tarjeta-producto"
import { CompraModal, type CompraItem } from "@/components/catalog/compra-modal"
import { Button } from "@/components/ui/button"
import { formatCOP } from "@/lib/format"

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

interface CatalogoGridProps {
  productos: Producto[]
  businessName: string
  /** WhatsApp del Owner en formato internacional SIN "+". Si es null, el
   *  botón "Hacer pedido" sigue abriendo el modal pero el paso final
   *  de WhatsApp muestra un mensaje "no configurado". */
  whatsappNumber: string | null
}

type Cantidades = Record<string, number>

/**
 * Grilla del catálogo público (migración 029 — pedido multi-producto).
 *
 * Maneja:
 *  - `cantidades`: map productoId → cantidad (0 = no seleccionado).
 *  - Items derivados: sólo los productos con cantidad > 0.
 *  - Total monetario derivado.
 *  - Bottom bar sticky con resumen + "Hacer pedido" (visible sólo
 *    cuando hay items).
 *  - Modal de pedido unificado con la lista completa.
 *
 * Es client component porque mantiene estado de UI; los productos
 * vienen del server component padre.
 *
 * Layout responsive:
 *   - mobile:  1 columna
 *   - tablet:  2 columnas (md)
 *   - desktop: 3 columnas (lg)
 */
export function CatalogoGrid({
  productos,
  businessName,
  whatsappNumber,
}: CatalogoGridProps) {
  const [cantidades, setCantidades] = useState<Cantidades>({})
  const [modalOpen, setModalOpen] = useState(false)

  const setCantidad = useCallback((id: string, next: number) => {
    setCantidades((prev) => {
      const sanitized = Math.max(0, Math.floor(next))
      if (sanitized === 0) {
        if (prev[id] === undefined) return prev
        const next: Cantidades = {}
        for (const [key, val] of Object.entries(prev)) {
          if (key !== id) next[key] = val
        }
        return next
      }
      if (prev[id] === sanitized) return prev
      return { ...prev, [id]: sanitized }
    })
  }, [])

  const items: CompraItem[] = useMemo(() => {
    const out: CompraItem[] = []
    for (const p of productos) {
      const cantidad = cantidades[p.id] ?? 0
      if (cantidad <= 0) continue
      const precioUnitario = Number(p.precio)
      out.push({
        producto: p,
        cantidad,
        precioUnitarioTexto: formatCOP(precioUnitario),
        subtotalTexto: formatCOP(precioUnitario * cantidad),
      })
    }
    return out
  }, [cantidades, productos])

  const total = useMemo(
    () => items.reduce((acc, it) => acc + Number(it.producto.precio) * it.cantidad, 0),
    [items],
  )
  const totalTexto = useMemo(() => formatCOP(total), [total])

  if (productos.length === 0) {
    return (
      <div className="rounded-xl border border-border/30 bg-card p-8 text-center">
        <h2 className="font-headline-md text-headline-md text-foreground">
          Aún no hay productos disponibles
        </h2>
        <p className="mt-2 font-body-md text-body-md text-muted-foreground">
          Vuelve pronto — {businessName} está actualizando su catálogo.
        </p>
      </div>
    )
  }

  return (
    <>
      <div className="grid gap-6 pb-28 sm:grid-cols-2 lg:grid-cols-3">
        {productos.map((p) => (
          <TarjetaProducto
            key={p.id}
            producto={p}
            cantidad={cantidades[p.id] ?? 0}
            onCantidadChange={(n) => setCantidad(p.id, n)}
          />
        ))}
      </div>

      {items.length > 0 ? (
        <div className="sticky bottom-4 z-40 mt-6 flex justify-center px-4">
          <div className="flex w-full max-w-2xl items-center justify-between gap-3 rounded-2xl border border-brand-primary bg-brand-primary px-4 py-3 text-brand-on-primary shadow-lg sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-on-primary/15"
                aria-hidden
              >
                <ShoppingBag className="h-5 w-5" />
              </span>
              <div className="min-w-0 leading-tight">
                <p className="font-label-md text-label-md">
                  {items.length}{" "}
                  {items.length === 1 ? "producto" : "productos"}
                </p>
                <p className="truncate font-mono text-base font-semibold tabular-nums sm:text-lg">
                  {totalTexto}
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="lg"
              onClick={() => setModalOpen(true)}
              className="shrink-0 bg-brand-on-primary text-brand-primary hover:bg-brand-on-primary/90"
            >
              Hacer pedido
            </Button>
          </div>
        </div>
      ) : null}

      <CompraModal
        key={items.map((it) => it.producto.id).join("|") || "empty"}
        items={items}
        totalTexto={totalTexto}
        businessName={businessName}
        whatsappNumber={whatsappNumber}
        open={modalOpen}
        onOpenChange={setModalOpen}
      />
    </>
  )
}
