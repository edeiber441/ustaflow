"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { getSession, requireOwner } from "@/lib/auth/roles"
import {
  brandingSchema,
  changePasswordSchema,
  displayNameSchema,
  LOGO_ALLOWED_TYPES,
  LOGO_MAX_BYTES,
} from "@/lib/validators/settings"

export type SettingsActionResult = {
  ok: boolean
  message?: string
  fieldErrors?: Record<string, string[]>
}

function fieldErrorsFromZod(error: unknown): Record<string, string[]> {
  if (error && typeof error === "object" && "flatten" in error) {
    return (
      error as { flatten: () => { fieldErrors: Record<string, string[]> } }
    ).flatten().fieldErrors
  }
  return {}
}

/**
 * Cambia la contraseña del usuario autenticado.
 * Pasos:
 *  1. Verificar identidad: re-login con la contraseña actual (Supabase
 *     signInWithPassword). Esto valida que sabe la contraseña actual sin
 *     necesitar service_role.
 *  2. updateUser({ password }) para aplicar la nueva.
 *
 * Si la cuenta fue creada con contraseña aleatoria por el admin, el Owner
 * puede usar esta acción tras iniciar sesión la primera vez.
 */
export async function changePasswordAction(
  formData: FormData
): Promise<SettingsActionResult> {
  const parsed = changePasswordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  })
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user || !user.email) {
    return { ok: false, message: "No autenticado." }
  }

  // 1) Re-verificar contraseña actual
  const { error: reauthErr } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: parsed.data.currentPassword,
  })
  if (reauthErr) {
    return {
      ok: false,
      fieldErrors: { currentPassword: ["La contraseña actual no es correcta"] },
    }
  }

  // 2) Actualizar a la nueva
  const { error: updErr } = await supabase.auth.updateUser({
    password: parsed.data.newPassword,
  })
  if (updErr) {
    return { ok: false, message: updErr.message }
  }

  revalidatePath("/settings")
  return { ok: true, message: "Contraseña actualizada correctamente." }
}

/**
 * Actualiza la preferencia `allow_double_booking` del tenant.
 * Solo Owners (o SuperAdmins) pueden modificarlo.
 *
 * `formData` esperado:
 *  - allowDoubleBooking: "true" | "false"
 */
export async function updateBookingSettingsAction(
  formData: FormData
): Promise<SettingsActionResult> {
  const session = await requireOwner()
  const tenantId = session.tenantId
  if (!tenantId) {
    return { ok: false, message: "No se pudo determinar el tenant." }
  }

  const raw = formData.get("allowDoubleBooking")
  const allow = raw === "true"

  const supabase = await createClient()
  const { error } = await supabase
    .from("tenants")
    .update({ allow_double_booking: allow })
    .eq("id", tenantId)

  if (error) {
    return { ok: false, message: error.message }
  }

  revalidatePath("/settings")
  revalidatePath("/calendar")
  return { ok: true, message: "Preferencias de reservas actualizadas." }
}

/**
 * Actualiza el branding del negocio. SOLO Owner (o SuperAdmin).
 *
 * `formData` esperado:
 *  - businessName: string (opcional)
 *  - ownerDisplayName: string (requerido)
 *  - brandColor: uno de los 7 valores válidos
 *
 * NO toca el logo. El logo se sube/elimina por separado con
 * `uploadLogoAction` / `removeLogoAction`.
 */
export async function updateBrandingAction(
  formData: FormData
): Promise<SettingsActionResult> {
  const session = await requireOwner()
  const tenantId = session.tenantId
  if (!tenantId) {
    return { ok: false, message: "No se pudo determinar el tenant." }
  }

  const parsed = brandingSchema.safeParse({
    businessName: formData.get("businessName"),
    ownerDisplayName: formData.get("ownerDisplayName"),
    brandColor: formData.get("brandColor"),
  })
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
  }

  const supabase = await createClient()
  const { error } = await supabase
    .from("tenants")
    .update({
      business_name: parsed.data.businessName?.trim() || null,
      owner_display_name: parsed.data.ownerDisplayName.trim(),
      brand_color: parsed.data.brandColor,
    })
    .eq("id", tenantId)

  if (error) {
    return { ok: false, message: error.message }
  }

  revalidatePath("/settings")
  revalidatePath("/", "layout")
  revalidatePath("/reservar", "layout")
  return { ok: true, message: "Branding actualizado." }
}

/**
 * Sube (o reemplaza) el logo del negocio. SOLO Owner.
 *
 * `formData` esperado:
 *  - logo: File (image/png | image/jpeg | image/webp | image/svg+xml, max 2 MB)
 *
 * El logo se guarda en `branding/tenants/<tenantId>/logo.<ext>`.
 * La URL pública resultante se persiste en `tenants.logo_url`.
 */
export async function uploadLogoAction(
  formData: FormData
): Promise<SettingsActionResult & { logoUrl?: string }> {
  const session = await requireOwner()
  const tenantId = session.tenantId
  if (!tenantId) {
    return { ok: false, message: "No se pudo determinar el tenant." }
  }

  const file = formData.get("logo")
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, message: "Selecciona una imagen primero." }
  }
  if (!LOGO_ALLOWED_TYPES.includes(file.type as (typeof LOGO_ALLOWED_TYPES)[number])) {
    return { ok: false, message: "Formato no soportado. Usa PNG, JPG, WebP o SVG." }
  }
  if (file.size > LOGO_MAX_BYTES) {
    return { ok: false, message: "La imagen supera 2 MB." }
  }

  const ext =
    file.type === "image/png" ? "png" :
    file.type === "image/jpeg" ? "jpg" :
    file.type === "image/webp" ? "webp" :
    file.type === "image/svg+xml" ? "svg" : "bin"

  const path = `tenants/${tenantId}/logo.${ext}`

  const supabase = await createClient()
  // 1) Subir al bucket `branding`. La RLS valida que seas owner del tenant.
  const { error: upErr } = await supabase.storage
    .from("branding")
    .upload(path, file, { upsert: true, contentType: file.type })
  if (upErr) {
    return { ok: false, message: upErr.message }
  }

  // 2) Obtener URL pública (el bucket es público)
  const { data: pub } = supabase.storage.from("branding").getPublicUrl(path)
  const logoUrl = pub.publicUrl

  // 3) Persistir en tenants
  const { error: dbErr } = await supabase
    .from("tenants")
    .update({ logo_url: logoUrl })
    .eq("id", tenantId)
  if (dbErr) {
    return { ok: false, message: dbErr.message }
  }

  revalidatePath("/settings")
  revalidatePath("/", "layout")
  revalidatePath("/reservar", "layout")
  return { ok: true, message: "Logo actualizado.", logoUrl }
}

/**
 * Elimina el logo del negocio. SOLO Owner.
 */
export async function removeLogoAction(): Promise<SettingsActionResult> {
  const session = await requireOwner()
  const tenantId = session.tenantId
  if (!tenantId) {
    return { ok: false, message: "No se pudo determinar el tenant." }
  }

  const supabase = await createClient()
  // Listar archivos del tenant en el bucket y borrarlos
  const { data: files } = await supabase.storage
    .from("branding")
    .list(`tenants/${tenantId}`, { limit: 100 })
  if (files && files.length > 0) {
    const paths = files.map((f) => `tenants/${tenantId}/${f.name}`)
    await supabase.storage.from("branding").remove(paths)
  }

  const { error: dbErr } = await supabase
    .from("tenants")
    .update({ logo_url: null })
    .eq("id", tenantId)
  if (dbErr) {
    return { ok: false, message: dbErr.message }
  }

  revalidatePath("/settings")
  revalidatePath("/", "layout")
  revalidatePath("/reservar", "layout")
  return { ok: true, message: "Logo eliminado." }
}

/**
 * Actualiza el nombre a mostrar del propio usuario autenticado.
 * Cualquier rol puede hacerlo (Owner o Worker).
 *
 * Persiste en `profiles.full_name`. Se usa para saludar al usuario en el
 * dashboard y en futuras menciones.
 */
export async function updateDisplayNameAction(
  formData: FormData
): Promise<SettingsActionResult> {
  const session = await getSession()
  if (!session?.userId) {
    return { ok: false, message: "No autenticado." }
  }

  const parsed = displayNameSchema.safeParse({
    displayName: formData.get("displayName"),
  })
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
  }

  const supabase = await createClient()
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.displayName.trim() })
    .eq("user_id", session.userId)
  if (error) {
    return { ok: false, message: error.message }
  }

  revalidatePath("/settings")
  revalidatePath("/")
  return { ok: true, message: "Tu nombre se actualizó." }
}
