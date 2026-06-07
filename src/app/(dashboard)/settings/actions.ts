"use server"

import { revalidatePath } from "next/cache"
import { headers } from "next/headers"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { getCurrentTenantId } from "@/lib/supabase/user"
import { getSession, requireOwner } from "@/lib/auth/roles"
import {
  brandingSchema,
  changePasswordSchema,
  displayNameSchema,
  factusSettingsSchema,
  LOGO_ALLOWED_TYPES,
  LOGO_MAX_BYTES,
} from "@/lib/validators/settings"
import { catalogSettingsSchema } from "@/lib/validators/product-image"
import { factusErrorMessage, isFactusConfigured } from "@/lib/factus/client"
import type { Tenant } from "@/types/database"

export type SettingsActionResult = {
  ok: boolean
  message?: string
  fieldErrors?: Record<string, string[]>
}

export type MyBookingLinkResult = {
  ok: boolean
  token?: string
  url?: string
  message?: string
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
  await requireOwner()
  const tenantId = await getCurrentTenantId()
  if (!tenantId) {
    return {
      ok: false,
      message:
        "No se pudo determinar el negocio asociado a tu cuenta. Cierra sesión y vuelve a entrar; si el problema persiste contacta a soporte.",
    }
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
  await requireOwner()
  const tenantId = await getCurrentTenantId()
  if (!tenantId) {
    return {
      ok: false,
      message:
        "No se pudo determinar el negocio asociado a tu cuenta. Cierra sesión y vuelve a entrar; si el problema persiste contacta a soporte.",
    }
  }

  const parsed = brandingSchema.safeParse({
    businessName: formData.get("businessName"),
    ownerDisplayName: formData.get("ownerDisplayName"),
    brandColor: formData.get("brandColor"),
    ownerDocumentType: formData.get("ownerDocumentType") ?? "",
    ownerDocumentNumber: formData.get("ownerDocumentNumber") ?? "",
    whatsappNumber: formData.get("whatsappNumber") ?? "",
  })
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
  }

  // Normaliza el WhatsApp a SOLO dígitos (sin "+", sin espacios, sin
  // separadores). wa.me requiere este formato.
  const whatsappDigits = parsed.data.whatsappNumber
    ? parsed.data.whatsappNumber.replace(/\D/g, "")
    : ""

  const supabase = await createClient()
  const { error } = await supabase
    .from("tenants")
    .update({
      business_name: parsed.data.businessName?.trim() || null,
      owner_display_name: parsed.data.ownerDisplayName.trim(),
      brand_color: parsed.data.brandColor,
      owner_document_type: parsed.data.ownerDocumentType || null,
      owner_document_number: parsed.data.ownerDocumentNumber?.trim() || null,
      whatsapp_number: whatsappDigits || null,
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

// ============================================================================
// Link público de reservas (la URL `/reservar/<token>` que comparten con clientes)
// ============================================================================

/**
 * Lee el `public_booking_token` del tenant actual y construye la URL pública.
 *
 * Si el tenant aún no tiene token (caso raro de tenants antiguos que
 * quedaron sin token tras la migración 005), lo crea "on-the-fly" usando
 * `randomUUID()` para que la URL siempre esté disponible.
 *
 * El token correcto vive en `tenants.public_booking_token` (migración 005).
 * `profiles.public_booking_token` es una columna legacy de migración 004
 * que el RPC `get_business_by_booking_token` NO consulta. Por eso usamos
 * SIEMPRE la columna de `tenants`.
 */
export async function getMyBookingLinkAction(): Promise<MyBookingLinkResult> {
  await requireOwner()
  const tenantId = await getCurrentTenantId()
  if (!tenantId) {
    return {
      ok: false,
      message:
        "No se pudo determinar el negocio asociado a tu cuenta. Cierra sesión y vuelve a entrar.",
    }
  }

  // Usamos admin client: si el profile.tenant_id del usuario no se ha
  // sincronizado todavía (post-fix migración 025), el admin client
  // bypasea RLS y nos da el tenant que sí existe.
  const admin = createAdminClient()
  const { data, error } = await admin
    .from("tenants")
    .select("public_booking_token")
    .eq("id", tenantId)
    .maybeSingle()

  if (error) return { ok: false, message: error.message }
  if (!data) return { ok: false, message: "Negocio no encontrado." }

  // Si el token es null (tenant legacy sin token), lo generamos ahora.
  let token = data.public_booking_token
  if (!token) {
    const newToken = crypto.randomUUID()
    const { error: upErr } = await admin
      .from("tenants")
      .update({ public_booking_token: newToken })
      .eq("id", tenantId)
    if (upErr) return { ok: false, message: upErr.message }
    token = newToken
  }

  // Construye la URL absoluta usando el host del request (soporta
  // localhost, IP de LAN, dominio de prod, etc.) — `headers()` solo
  // está disponible en el servidor y este action es "use server".
  const h = await headers()
  const host = h.get("x-forwarded-host") ?? h.get("host")
  const proto = h.get("x-forwarded-proto") ?? "http"
  const origin = host ? `${proto}://${host}` : ""
  const url = `${origin}/reservar/${token}`

  return { ok: true, token, url }
}

/**
 * Regenera el `public_booking_token` del tenant actual. El link anterior
 * queda INVALIDO inmediatamente — cualquier persona que lo tenga guardado
 * verá 404. Útil si el link se filtró en WhatsApp/email y quieres cortar
 * el acceso.
 */
export async function regenerateMyBookingLinkAction(): Promise<MyBookingLinkResult> {
  await requireOwner()
  const tenantId = await getCurrentTenantId()
  if (!tenantId) {
    return {
      ok: false,
      message:
        "No se pudo determinar el negocio asociado a tu cuenta. Cierra sesión y vuelve a entrar.",
    }
  }

  const newToken = crypto.randomUUID()
  const admin = createAdminClient()
  const { error } = await admin
    .from("tenants")
    .update({ public_booking_token: newToken })
    .eq("id", tenantId)
  if (error) return { ok: false, message: error.message }

  revalidatePath("/settings")
  revalidatePath("/reservar", "layout")

  const h = await headers()
  const host = h.get("x-forwarded-host") ?? h.get("host")
  const proto = h.get("x-forwarded-proto") ?? "http"
  const origin = host ? `${proto}://${host}` : ""
  const url = `${origin}/reservar/${newToken}`

  return {
    ok: true,
    token: newToken,
    url,
    message: "Link regenerado. El anterior ya no funciona.",
  }
}

/**
 * Sube (o reemplaza) el logo del negocio. SOLO Owner.
 *
 * `formData` esperado:
 *  - logo: File (image/png | image/jpeg | image/webp | image/svg+xml, max 5 MB)
 *
 * El logo se guarda en `branding/tenants/<tenantId>/logo.<ext>`.
 * La URL pública resultante se persiste en `tenants.logo_url`.
 */
export async function uploadLogoAction(
  formData: FormData
): Promise<SettingsActionResult & { logoUrl?: string }> {
  await requireOwner()
  const tenantId = await getCurrentTenantId()
  if (!tenantId) {
    return {
      ok: false,
      message:
        "No se pudo determinar el negocio asociado a tu cuenta. Cierra sesión y vuelve a entrar.",
    }
  }

  const file = formData.get("logo")
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, message: "Selecciona una imagen primero." }
  }
  if (!LOGO_ALLOWED_TYPES.includes(file.type as (typeof LOGO_ALLOWED_TYPES)[number])) {
    return { ok: false, message: "Formato no soportado. Usa PNG, JPG, WebP o SVG." }
  }
  if (file.size > LOGO_MAX_BYTES) {
    return { ok: false, message: "La imagen supera 5 MB." }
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
  await requireOwner()
  const tenantId = await getCurrentTenantId()
  if (!tenantId) {
    return {
      ok: false,
      message:
        "No se pudo determinar el negocio asociado a tu cuenta. Cierra sesión y vuelve a entrar.",
    }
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

// ============================================================================
// Credenciales Factus (proveedor tecnológico DIAN)
// ============================================================================

/**
 * Actualiza las credenciales de Factus (OAuth2).
 *
 * Modelo BYOK: el Owner pega su propio `username`, `password`,
 * `client_id` y `client_secret`. La próxima emisión usará estas
 * credenciales para renovar el access_token (en caso de estar vencido
 * o no existir) y luego firmar la factura.
 *
 * Reglas:
 *  - SOLO Owner/SuperAdmin.
 *  - Cualquier campo VACÍO se interpreta como "borrar esa credencial"
 *    y se guarda como NULL. Para guardar credenciales, los 4 campos
 *    deben llegar NO vacíos (la validación de "todos o ninguno" se hace
 *    en este action, no en el Zod schema, para permitir guardado
 *    parcial en escenarios avanzados).
 *  - Al guardar, también se invalidan los tokens cacheados (access y
 *    refresh) para forzar re-autenticación con las nuevas credenciales.
 *
 * `formData` esperado:
 *  - factusUsername: string
 *  - factusPassword: string
 *  - factusClientId: string
 *  - factusClientSecret: string
 */
export async function updateFactusSettingsAction(
  formData: FormData
): Promise<SettingsActionResult> {
  await requireOwner()
  const tenantId = await getCurrentTenantId()
  if (!tenantId) {
    return {
      ok: false,
      message:
        "No se pudo determinar el negocio asociado a tu cuenta. Cierra sesión y vuelve a entrar.",
    }
  }

  const parsed = factusSettingsSchema.safeParse({
    factusUsername: formData.get("factusUsername"),
    factusPassword: formData.get("factusPassword"),
    factusClientId: formData.get("factusClientId"),
    factusClientSecret: formData.get("factusClientSecret"),
    factusNumberingRangeId: formData.get("factusNumberingRangeId"),
  })
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
  }

  const username = (parsed.data.factusUsername ?? "").trim()
  const password = parsed.data.factusPassword ?? ""
  const clientId = (parsed.data.factusClientId ?? "").trim()
  const clientSecret = parsed.data.factusClientSecret ?? ""
  const numberingRangeRaw = (parsed.data.factusNumberingRangeId ?? "").trim()

  // Regla: o se guardan los 4 juntos, o no se guarda nada.
  const provided = [username, password, clientId, clientSecret].filter(
    (v) => v.length > 0
  )
  if (provided.length !== 0 && provided.length !== 4) {
    return {
      ok: false,
      message:
        "Debes completar los 4 campos de Factus, o dejar todos vacíos para borrarlos.",
    }
  }

  // El rango de numeración se guarda de forma independiente: vacío = NULL.
  const numberingRangeId =
    numberingRangeRaw.length > 0 ? Number(numberingRangeRaw) : null

  const update: Partial<Tenant> = {
    factus_username: username.length > 0 ? username : null,
    factus_password: password.length > 0 ? password : null,
    factus_client_id: clientId.length > 0 ? clientId : null,
    factus_client_secret: clientSecret.length > 0 ? clientSecret : null,
    factus_numbering_range_id: numberingRangeId,
    // Invalidar cache de tokens para forzar re-auth en el próximo emit.
    factus_access_token: null,
    factus_refresh_token: null,
    factus_token_expires_at: null,
  }

  const supabase = await createClient()
  const { error } = await supabase
    .from("tenants")
    .update(update)
    .eq("id", tenantId)

  if (error) {
    return { ok: false, message: error.message }
  }

  revalidatePath("/settings")
  return {
    ok: true,
    message:
      provided.length === 4
        ? "Credenciales de Factus guardadas. Vuelve a probar la conexión."
        : "Configuración de Factus actualizada.",
  }
}

/**
 * Diagnóstico de conexión con Factus.
 *
 * - Lee las credenciales del tenant.
 * - Si faltan los 4 campos, devuelve error accionable.
 * - Si están completos, intenta renovar el access_token ahora (forzando
 *   un login nuevo). Si responde 200, confirmamos que las credenciales
 *   son válidas y dejamos el token cacheado.
 */
export async function testFactusConnectionAction(): Promise<SettingsActionResult> {
  await requireOwner()
  const tenantId = await getCurrentTenantId()
  if (!tenantId) return { ok: false, message: "No se pudo determinar el negocio." }

  const supabase = await createClient()
  const { data: tenant, error: tErr } = await supabase
    .from("tenants")
    .select(
      "factus_username, factus_password, factus_client_id, factus_client_secret"
    )
    .eq("id", tenantId)
    .maybeSingle()
  if (tErr) return { ok: false, message: tErr.message }
  if (!tenant) return { ok: false, message: "Negocio no encontrado." }

  if (!isFactusConfigured(tenant as Record<string, string | null>)) {
    return {
      ok: false,
      message:
        "Faltan credenciales de Factus. Completa los 4 campos (Email, Password, Client ID, Client Secret) y vuelve a probar.",
    }
  }

  try {
    // Forzamos una renovación del token (forceRefresh = true) para
    // validar de extremo a extremo que username/password/client funcionan.
    const { getFactusAccessToken } = await import("@/lib/factus/client")
    const token = await getFactusAccessToken(tenantId, { forceRefresh: true })
    revalidatePath("/settings")
    return {
      ok: true,
      message: `Conexión OK con Factus. Access token obtenido (${token.slice(0, 8)}…).`,
    }
  } catch (err) {
    return { ok: false, message: factusErrorMessage(err) }
  }
}

/**
 * Alterna `tenants.catalogo_publico` (migración 028). Sólo el Owner
 * del tenant puede modificarlo. Devuelve el estado final (true/false)
 * para que la UI pueda reflejarlo sin re-fetch.
 */
export async function updateCatalogPublicoAction(
  formData: FormData,
): Promise<SettingsActionResult & { catalogo_publico?: boolean }> {
  await requireOwner()
  const tenantId = await getCurrentTenantId()
  if (!tenantId) {
    return { ok: false, message: "No se pudo determinar el tenant." }
  }
  const parsed = catalogSettingsSchema.safeParse({
    catalogo_publico: formData.get("catalogo_publico"),
  })
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
  }
  const next = parsed.data.catalogo_publico === "true"
  const supabase = await createClient()
  const { error } = await supabase
    .from("tenants")
    .update({ catalogo_publico: next })
    .eq("id", tenantId)
  if (error) {
    console.error("updateCatalogPublicoAction", error)
    return { ok: false, message: error.message }
  }
  revalidatePath("/settings")
  return {
    ok: true,
    message: next
      ? "Catálogo público activado."
      : "Catálogo público desactivado.",
    catalogo_publico: next,
  }
}
