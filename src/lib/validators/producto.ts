import { z } from "zod"

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres`)
    .optional()
    .or(z.literal(""))

const positiveDecimal = (label: string) =>
  z
    .string()
    .min(1, `${label} es obligatorio`)
    .refine(
      (v) => /^\d+(\.\d{1,2})?$/.test(v.trim()),
      `${label} inválido (usa hasta 2 decimales, sin negativos)`,
    )
    .refine((v) => parseFloat(v) >= 0, `${label} no puede ser negativo`)

export const productoSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, "El nombre es obligatorio")
    .max(120, "Máximo 120 caracteres"),
  sku: z
    .string()
    .trim()
    .max(60, "Máximo 60 caracteres")
    .optional()
    .or(z.literal("")),
  precio: positiveDecimal("El precio"),
  stock: positiveDecimal("El stock"),
  descripcion: optionalText(500),
  activo: z.enum(["true", "false"]),
  category_id: z
    .string()
    .trim()
    .optional()
    .or(z.literal("")),
  /**
   * URL pública de la imagen en Supabase Storage. La subida se hace
   * por separado (uploadProductImageAction) y este form sólo recibe
   * el string final. Permitimos vacío para "sin imagen" y un string
   * cualquiera para URL. Tope 600 chars (las signed URLs de Supabase
   * suelen medir ~250-400).
   */
  imagen_url: z
    .string()
    .trim()
    .max(600, "URL demasiado larga")
    .optional()
    .or(z.literal("")),
})
export type ProductoInput = z.infer<typeof productoSchema>

export function normalizeProducto(data: ProductoInput): {
  nombre: string
  sku: string | null
  precio: number
  stock: number
  descripcion: string | null
  activo: boolean
  category_id: string | null
  imagen_url: string | null
} {
  return {
    nombre: data.nombre,
    sku: data.sku && data.sku.length > 0 ? data.sku : null,
    precio: parseFloat(data.precio),
    stock: parseFloat(data.stock),
    descripcion:
      data.descripcion && data.descripcion.length > 0 ? data.descripcion : null,
    activo: data.activo === "true",
    category_id:
      data.category_id && data.category_id.length > 0
        ? data.category_id
        : null,
    imagen_url:
      data.imagen_url && data.imagen_url.length > 0 ? data.imagen_url : null,
  }
}
