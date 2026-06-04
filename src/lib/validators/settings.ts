import { z } from "zod"

/**
 * Cambio de contraseña.
 * - minPasswordLength 8 (alineado con Supabase; configurable por proyecto)
 * - nuevaPassword != actual para forzar rotación real
 * - confirmacion debe coincidir
 */
export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, "Ingresa tu contraseña actual")
      .max(200, "Máximo 200 caracteres"),
    newPassword: z
      .string()
      .min(8, "La nueva contraseña debe tener al menos 8 caracteres")
      .max(200, "Máximo 200 caracteres"),
    confirmPassword: z
      .string()
      .min(1, "Confirma la nueva contraseña")
      .max(200, "Máximo 200 caracteres"),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "Las contraseñas no coinciden",
    path: ["confirmPassword"],
  })
  .refine((d) => d.newPassword !== d.currentPassword, {
    message: "La nueva contraseña debe ser distinta a la actual",
    path: ["newPassword"],
  })

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>

/**
 * Branding del negocio (sólo Owner).
 * - businessName: opcional, hasta 80 chars
 * - ownerDisplayName: nombre con el que se saluda al dueño en el panel
 *   (no es el nombre del usuario de Supabase, es el que TÚ quieres ver).
 *   Hasta 60 chars.
 * - brandColor: una de las 7 paletas válidas
 * - logoFile se valida por separado (tamaño y tipo mime).
 */
export const brandingSchema = z.object({
  businessName: z
    .string()
    .trim()
    .max(80, "Máximo 80 caracteres")
    .optional()
    .or(z.literal("")),
  ownerDisplayName: z
    .string()
    .trim()
    .min(1, "Ingresa el nombre a mostrar")
    .max(60, "Máximo 60 caracteres"),
  brandColor: z.enum(
    ["default", "azul", "rosa", "verde", "cyan", "morado", "rojo"],
    { message: "Color no válido" },
  ),
})

export type BrandingInput = z.infer<typeof brandingSchema>

/** Nombre a mostrar del propio usuario (cualquier rol). */
export const displayNameSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, "Ingresa tu nombre")
    .max(60, "Máximo 60 caracteres"),
})

export type DisplayNameInput = z.infer<typeof displayNameSchema>

/** Validación del archivo de logo en el cliente (tamaño + mime). */
export const LOGO_MAX_BYTES = 2 * 1024 * 1024
export const LOGO_ALLOWED_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml",
] as const
export type LogoMime = (typeof LOGO_ALLOWED_TYPES)[number]

export function validateLogoFile(file: File): { ok: true } | { ok: false; error: string } {
  if (!LOGO_ALLOWED_TYPES.includes(file.type as LogoMime)) {
    return { ok: false, error: "Formato no soportado. Usa PNG, JPG, WebP o SVG." }
  }
  if (file.size > LOGO_MAX_BYTES) {
    return { ok: false, error: "La imagen supera 2 MB." }
  }
  return { ok: true }
}
