import { z } from "zod"

/**
 * Esquema de movimiento financiero (post migración 008).
 * - Si `tipo = "gasto"` se puede enlazar a un `productoId` del inventario.
 *   En ese caso, al guardar se SUMARÁ `cantidad` al stock del producto
 *   (vía trigger `trg_finanzas_stock_add` en la DB).
 */
export const movimientoSchema = z
  .object({
    tipo: z.enum(["ingreso", "gasto"]),
    monto: z
      .string()
      .min(1, "El monto es obligatorio")
      .refine(
        (v) => /^\d+(\.\d{1,2})?$/.test(v.trim()),
        "Monto inválido (usa hasta 2 decimales, sin negativos)"
      )
      .refine(
        (v) => parseFloat(v) >= 0,
        "El monto no puede ser negativo"
      ),
    fecha: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida (YYYY-MM-DD)"),
    descripcion: z
      .string()
      .trim()
      .max(200, "Máximo 200 caracteres")
      .optional()
      .or(z.literal("")),
    productoId: z
      .string()
      .uuid()
      .optional()
      .or(z.literal("")),
    cantidad: z
      .string()
      .optional()
      .or(z.literal(""))
      .refine(
        (v) => !v || /^\d+(\.\d{1,2})?$/.test(v.trim()),
        "Cantidad inválida"
      )
      .refine(
        (v) => !v || parseFloat(v) >= 0,
        "La cantidad no puede ser negativa"
      ),
  })
  .superRefine((data, ctx) => {
    // Si es gasto y se eligió producto, exigir cantidad > 0
    if (data.tipo === "gasto" && data.productoId && data.productoId.length > 0) {
      const n = parseFloat(data.cantidad ?? "0")
      if (!Number.isFinite(n) || n <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["cantidad"],
          message: "Indica cuántas unidades entran al inventario",
        })
      }
    }
  })

export type MovimientoInput = z.infer<typeof movimientoSchema>

/** Normaliza el resultado del form a los tipos de la DB. */
export function normalizeMovimiento(data: MovimientoInput): {
  tipo: "ingreso" | "gasto"
  monto: number
  fecha: string
  descripcion: string | null
  producto_id: string | null
  cantidad: number
} {
  return {
    tipo: data.tipo,
    monto: parseFloat(data.monto),
    fecha: data.fecha,
    descripcion: data.descripcion && data.descripcion.length > 0 ? data.descripcion : null,
    producto_id:
      data.tipo === "gasto" && data.productoId && data.productoId.length > 0
        ? data.productoId
        : null,
    cantidad:
      data.tipo === "gasto" && data.productoId && data.cantidad
        ? parseFloat(data.cantidad)
        : 0,
  }
}

/**
 * Busca el nombre de un producto a partir de su id dentro de la lista
 * provista. Devuelve `null` si no se encuentra — el caller debe
 * distinguir entre "no había producto" (snapshot = null) y "producto
 * borrado del inventario" (snapshot = nombre anterior).
 */
export function resolveProductoNombre(
  productos: ReadonlyArray<{ id: string; nombre: string }>,
  productoId: string | null,
): string | null {
  if (!productoId) return null
  return productos.find((p) => p.id === productoId)?.nombre ?? null
}
