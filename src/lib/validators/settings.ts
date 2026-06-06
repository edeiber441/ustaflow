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
  // Documento del dueño — OPCIONAL. Solo se usa para mostrar en la factura
  // cuando el tenant no tiene NIT propio configurado. Se valida como par:
  // si el tipo está vacío, el número también debe estarlo, y viceversa.
  ownerDocumentType: z
    .enum(["CC", "NIT", "CE", "TI", "PP", "RC", "DE", ""])
    .optional()
    .or(z.literal("")),
  ownerDocumentNumber: z
    .string()
    .trim()
    .max(40, "Máximo 40 caracteres")
    .optional()
    .or(z.literal("")),
  // WhatsApp del Owner — OPCIONAL. Si está, se usa en la campanita para
  // abrir wa.me/{n}?text=... cuando un cliente agenda una cita.
  // Aceptamos el número con o sin "+", con espacios, guiones o paréntesis;
  // limpiamos todo en el server action. 7-20 dígitos en total.
  whatsappNumber: z
    .string()
    .trim()
    .max(25, "Máximo 25 caracteres")
    .optional()
    .or(z.literal(""))
    .refine(
      (v) => {
        if (!v) return true
        const digits = v.replace(/\D/g, "")
        return digits.length >= 7 && digits.length <= 20
      },
      { message: "Ingresa un número válido (7-20 dígitos)." },
    ),
}).refine(
  (d) =>
    Boolean(d.ownerDocumentType) === Boolean(d.ownerDocumentNumber?.trim()),
  {
    message:
      "Si indicas el documento del dueño, completa tanto el tipo como el número.",
    path: ["ownerDocumentNumber"],
  },
)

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
export const LOGO_MAX_BYTES = 5 * 1024 * 1024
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
    return { ok: false, error: "La imagen supera 5 MB." }
  }
  return { ok: true }
}

/**
 * Credenciales de Factus (modelo BYOK — "Trae tu propia llave").
 *
 * Factus usa OAuth2: requiere un username, password, client_id y client_secret.
 * - Permitimos string vacío en cualquiera de los 4 campos para poder
 *   **borrar** credenciales individualmente desde la UI (la action los
 *   convierte a NULL al persistir).
 * - No exigimos formato estricto: el username es típicamente el email de
 *   la cuenta Factus, pero permitimos cualquier string razonable.
 * - Tope 200 chars por campo para mitigar abuso.
 */
export const factusSettingsSchema = z.object({
  factusUsername: z
    .string()
    .trim()
    .max(200, "Máximo 200 caracteres")
    .optional()
    .or(z.literal("")),
  factusPassword: z
    .string()
    .max(200, "Máximo 200 caracteres")
    .optional()
    .or(z.literal("")),
  factusClientId: z
    .string()
    .trim()
    .max(200, "Máximo 200 caracteres")
    .optional()
    .or(z.literal("")),
  factusClientSecret: z
    .string()
    .max(200, "Máximo 200 caracteres")
    .optional()
    .or(z.literal("")),
  /**
   * Rango de numeración (Resolución DIAN) de Factus. Es un entero positivo.
   * Permitimos string vacío para "no configurado / borrar".
   */
  factusNumberingRangeId: z
    .string()
    .trim()
    .max(20, "Máximo 20 caracteres")
    .optional()
    .or(z.literal(""))
    .refine(
      (v) => v === undefined || v === "" || /^\d+$/.test(v),
      "Debe ser un número entero (el ID del rango de numeración).",
    ),
})

export type FactusSettingsInput = z.infer<typeof factusSettingsSchema>
