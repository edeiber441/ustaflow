import { z } from "zod"

/**
 * Validación del archivo de imagen de producto en el cliente.
 * Mismas reglas que el bucket (migración 028):
 *   - png, jpeg, webp (NO svg: puede contener JS)
 *   - máx 5 MB
 * El chequeo duplicado cliente+server es defensa en profundidad:
 *   - El cliente lo chequea para dar feedback instantáneo.
 *   - El server lo chequea (en el server action) por si el cliente fue
 *     modificado a mano o el archivo viene de otro origen.
 */
export const PRODUCT_IMAGE_MAX_BYTES = 5 * 1024 * 1024
export const PRODUCT_IMAGE_ALLOWED_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
] as const
export type ProductImageMime = (typeof PRODUCT_IMAGE_ALLOWED_TYPES)[number]

export function validateProductImageFile(
  file: File,
): { ok: true } | { ok: false; error: string } {
  if (!PRODUCT_IMAGE_ALLOWED_TYPES.includes(file.type as ProductImageMime)) {
    return {
      ok: false,
      error: "Formato no soportado. Usa PNG, JPG o WebP.",
    }
  }
  if (file.size > PRODUCT_IMAGE_MAX_BYTES) {
    return { ok: false, error: "La imagen supera 5 MB." }
  }
  return { ok: true }
}

/**
 * Extensión segura a persistir en el path del Storage. Sólo
 * consumimos el mime type ya validado — no inspeccionamos el nombre
 * del archivo original (puede ser arbitrario y contener caracteres
 * raros).
 */
export function extensionForMime(mime: string): "png" | "jpg" | "webp" | null {
  if (mime === "image/png") return "png"
  if (mime === "image/jpeg") return "jpg"
  if (mime === "image/webp") return "webp"
  return null
}

/**
 * Schema del input del toggle "Catálogo público" en /settings.
 * Sólo un booleano: el resto (URL, productos) se lee/deriva aparte.
 */
export const catalogSettingsSchema = z.object({
  catalogo_publico: z.enum(["true", "false"], {
    message: "Valor inválido",
  }),
})
export type CatalogSettingsInput = z.infer<typeof catalogSettingsSchema>
