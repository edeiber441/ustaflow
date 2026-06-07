"use server"

import { revalidatePath } from "next/cache"
import { randomUUID } from "node:crypto"
import { format } from "date-fns"
import { isAdmin } from "@/lib/auth/roles"
import { endDateForPeriod } from "@/lib/auth/membership"
import { generatePassword } from "@/lib/auth/password"
import { createAdminClient } from "@/lib/supabase/admin"
import {
  createUserSchema,
  editUserSchema,
  updateMembershipSchema,
} from "@/lib/validators/admin"
import type { Profile } from "@/types/database"

export type AdminActionResult = {
  ok: boolean
  message?: string
  fieldErrors?: Record<string, string[]>
}

export type AdminUser = {
  id: string
  email: string
  fullName: string | null
  role: "owner" | "worker" | "superadmin" | null
  tenantId: string | null
  businessName: string | null
  isAdmin: boolean
  isActive: boolean
  membershipStartDate: string | null
  membershipEndDate: string | null
  membershipPeriod: string | null
  notes: string | null
  createdAt: string
  lastSignInAt: string | null
}

export type AdminUserWithCredentials = AdminUser & {
  initialPassword?: string
}

async function assertAdmin() {
  if (!(await isAdmin())) {
    throw new Error("No autorizado. Se requiere rol de administrador.")
  }
}

function mapUser(u: {
  id: string
  email?: string
  user_metadata?: Record<string, unknown> | null
  app_metadata?: Record<string, unknown> | null
  created_at: string
  last_sign_in_at?: string | null
}, profile: Profile | null): AdminUser {
  return {
    id: u.id,
    email: u.email ?? "(sin email)",
    fullName: (profile?.full_name as string | null | undefined) ?? null,
    role: (profile?.role as AdminUser["role"]) ?? null,
    tenantId: (profile?.tenant_id as string | null | undefined) ?? null,
    businessName:
      (profile?.business_name as string | null | undefined) ??
      ((u.user_metadata?.business_name as string | undefined) ?? null),
    isAdmin: u.app_metadata?.is_admin === true,
    isActive: profile?.is_active ?? true,
    membershipStartDate: profile?.membership_start_date ?? null,
    membershipEndDate: profile?.membership_end_date ?? null,
    membershipPeriod: profile?.membership_period ?? null,
    notes: profile?.notes ?? null,
    createdAt: u.created_at,
    lastSignInAt: u.last_sign_in_at ?? null,
  }
}

/** Itera todas las páginas de listUsers (cada `perPage` usuarios).
 *  Antes se truncaba silenciosamente al llegar a 200. */
async function listAllAuthUsers(
  admin: ReturnType<typeof createAdminClient>
): Promise<
  Array<{
    id: string
    email?: string
    user_metadata?: Record<string, unknown> | null
    app_metadata?: Record<string, unknown> | null
    created_at: string
    last_sign_in_at?: string | null
  }>
> {
  const perPage = 200
  const maxPages = 50 // salvaguarda: 50 * 200 = 10k usuarios
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const collected: any[] = []
  for (let page = 1; page <= maxPages; page++) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const res: any = await admin.auth.admin.listUsers({ page, perPage })
    if (res.error) {
      console.error("listAllAuthUsers:", res.error)
      break
    }
    const users = res.data?.users ?? []
    if (users.length === 0) break
    collected.push(...users)
    if (users.length < perPage) break
  }
  return collected as never
}

export async function listUsersAction(): Promise<AdminUser[]> {
  await assertAdmin()
  const admin = createAdminClient()
  const users = await listAllAuthUsers(admin)
  if (users.length === 0) return []

  // Traer todos los perfiles de una sola query
  const userIds = users.map((u) => u.id)
  const { data: profiles } = await admin
    .from("profiles")
    .select("*")
    .in("user_id", userIds)
  const profileMap = new Map<string, Profile>()
  ;(profiles ?? []).forEach((p) => profileMap.set(p.user_id, p as Profile))

  return users.map((u) => mapUser(u, profileMap.get(u.id) ?? null))
}

export async function createClientUserAction(
  formData: FormData
): Promise<
  AdminActionResult & {
    credentials?: { email: string; password: string }
    user?: AdminUser
  }
> {
  await assertAdmin()

  const parsed = createUserSchema.safeParse({
    email: formData.get("email"),
    businessName: formData.get("businessName"),
    initialPeriod: formData.get("initialPeriod"),
    notes: formData.get("notes") || undefined,
  })
  if (!parsed.success) {
    return {
      ok: false,
      fieldErrors: parsed.error.flatten().fieldErrors,
    }
  }

  const password = generatePassword(14)
  const admin = createAdminClient()

  // 1) Crear el usuario en auth
  const { data: created, error: createError } =
    await admin.auth.admin.createUser({
      email: parsed.data.email,
      password,
      email_confirm: true,
      user_metadata: {
        business_name: parsed.data.businessName,
      },
    })
  if (createError || !created?.user) {
    return { ok: false, message: createError?.message ?? "No se pudo crear el usuario." }
  }

  // 2) Crear el perfil con la membresía inicial
  const today = format(new Date(), "yyyy-MM-dd")
  const membershipEndDate = endDateForPeriod(
    parsed.data.initialPeriod,
    today
  )

  const { error: profileError } = await admin.from("profiles").insert({
    user_id: created.user.id,
    business_name: parsed.data.businessName,
    membership_start_date: today,
    membership_end_date: membershipEndDate,
    membership_period: parsed.data.initialPeriod,
    is_active: true,
    notes: parsed.data.notes || null,
  })
  if (profileError) {
    // Si falla el perfil, intentar borrar el usuario creado para no dejar inconsistencia
    await admin.auth.admin.deleteUser(created.user.id)
    return { ok: false, message: `Usuario creado pero falló el perfil: ${profileError.message}` }
  }

  // 3) Crear el tenant (negocio) y linkearlo al profile.
  //    ANTES este paso no existía y dejaba a los usuarios recién creados
  //    sin tenant → `getCurrentTenantId()` devolvía null → "no se puede
  //    determinar el negocio" al intentar guardar la configuración.
  //    El service role bypasea RLS; lo necesitamos porque aún no hay
  //    auth_tenant_id para el usuario nuevo.
  const { data: newTenant, error: tenantError } = await admin
    .from("tenants")
    .insert({
      owner_id: created.user.id,
      business_name: parsed.data.businessName,
      membership_start_date: today,
      membership_end_date: membershipEndDate,
      membership_period: parsed.data.initialPeriod,
      is_active: true,
      notes: parsed.data.notes || null,
      public_booking_token: randomUUID(),
    })
    .select("id")
    .single()

  if (tenantError || !newTenant) {
    // Rollback: borrar profile + usuario para no dejar inconsistencia.
    await admin.from("profiles").delete().eq("user_id", created.user.id)
    await admin.auth.admin.deleteUser(created.user.id)
    return {
      ok: false,
      message: `No se pudo crear el negocio: ${tenantError?.message ?? "error desconocido"}`,
    }
  }

  // 4) Linkear el profile con el tenant y setear role='owner'.
  const { error: linkError } = await admin
    .from("profiles")
    .update({ tenant_id: newTenant.id, role: "owner" })
    .eq("user_id", created.user.id)

  if (linkError) {
    // No es fatal: el usuario existe, tiene tenant, y `getCurrentTenantId`
    // tiene un fallback por `tenants.owner_id`. Pero logueamos.
    console.error(
      "[createClientUserAction] falló al linkear profile.tenant_id:",
      linkError.message,
    )
  }

  revalidatePath("/admin/usuarios")
  return {
    ok: true,
    message: "Cliente creado.",
    credentials: {
      email: parsed.data.email,
      password,
    },
  }
}

export async function updateMembershipAction(
  userId: string,
  formData: FormData
): Promise<AdminActionResult> {
  await assertAdmin()

  const parsed = updateMembershipSchema.safeParse({
    period: formData.get("period"),
    customEndDate: formData.get("customEndDate") || undefined,
    isActive: formData.get("isActive") === "true",
    notes: formData.get("notes") || undefined,
    businessName: formData.get("businessName") || undefined,
  })
  if (!parsed.success) {
    return {
      ok: false,
      fieldErrors: parsed.error.flatten().fieldErrors,
    }
  }

  const admin = createAdminClient()

  // Calcular end_date en función del periodo
  let membershipEndDate: string | null
  if (parsed.data.period === "Vitalicio") {
    membershipEndDate = null
  } else if (parsed.data.period === "Personalizado") {
    membershipEndDate = parsed.data.customEndDate || null
  } else {
    const { data: existing } = await admin
      .from("profiles")
      .select("membership_start_date")
      .eq("user_id", userId)
      .maybeSingle()
    const start =
      (existing?.membership_start_date as string | undefined) ??
      format(new Date(), "yyyy-MM-dd")
    membershipEndDate = endDateForPeriod(parsed.data.period, start)
  }

  const { error } = await admin
    .from("profiles")
    .update({
      business_name: parsed.data.businessName || null,
      membership_period: parsed.data.period,
      membership_end_date: membershipEndDate,
      is_active: parsed.data.isActive,
      notes: parsed.data.notes || null,
    })
    .eq("user_id", userId)

  if (error) {
    return { ok: false, message: error.message }
  }

  revalidatePath("/admin/usuarios")
  return { ok: true, message: "Membresía actualizada." }
}

export async function resetUserPasswordAction(
  userId: string
): Promise<AdminActionResult & { password?: string }> {
  await assertAdmin()
  const password = generatePassword(14)
  const admin = createAdminClient()
  const { error } = await admin.auth.admin.updateUserById(userId, { password })
  if (error) {
    return { ok: false, message: error.message }
  }
  revalidatePath("/admin/usuarios")
  return { ok: true, message: "Contraseña restablecida.", password }
}

/**
 * Envía un email de recuperación de contraseña al usuario usando el sistema
 * de Supabase. El usuario recibe un link de Supabase que le permite definir
 * una nueva contraseña. Si no hay SMTP configurado en Supabase, este método
 * fallará con un mensaje descriptivo.
 */
export async function sendPasswordResetEmailAction(
  userId: string
): Promise<AdminActionResult> {
  await assertAdmin()
  const admin = createAdminClient()
  const { data: target, error: getErr } =
    await admin.auth.admin.getUserById(userId)
  if (getErr || !target?.user?.email) {
    return { ok: false, message: "Usuario sin email válido." }
  }
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "") ?? ""
  const { error } = await admin.auth.resetPasswordForEmail(
    target.user.email,
    appUrl ? { redirectTo: `${appUrl}/login` } : undefined
  )
  if (error) {
    return { ok: false, message: error.message }
  }
  revalidatePath("/admin/usuarios")
  return {
    ok: true,
    message: `Email de recuperación enviado a ${target.user.email}.`,
  }
}

/**
 * Edita los datos editables de un usuario: nombre, email, rol y estado activo.
 *  - `email` se actualiza tanto en auth.users (requerido para login) como en
 *    profiles (legacy) si existe.
 *  - `role` se persiste en profiles.role.
 *  - `isActive` controla profiles.is_active.
 *  - `fullName` se persiste en profiles.full_name.
 */
export async function editUserAction(
  userId: string,
  formData: FormData
): Promise<AdminActionResult> {
  await assertAdmin()
  const parsed = editUserSchema.safeParse({
    fullName: formData.get("fullName") || undefined,
    email: formData.get("email"),
    role: formData.get("role"),
    isActive: formData.get("isActive") === "true",
  })
  if (!parsed.success) {
    return {
      ok: false,
      fieldErrors: parsed.error.flatten().fieldErrors,
    }
  }
  const admin = createAdminClient()
  const { data: target, error: getErr } =
    await admin.auth.admin.getUserById(userId)
  if (getErr || !target?.user) {
    return { ok: false, message: "Usuario no encontrado." }
  }

  // 1) Actualizar auth (email)
  if (parsed.data.email !== target.user.email) {
    const { error: emailErr } = await admin.auth.admin.updateUserById(userId, {
      email: parsed.data.email,
    })
    if (emailErr) {
      return { ok: false, message: emailErr.message }
    }
  }

  // 2) Actualizar profiles (full_name, role, is_active)
  const { error: profileErr } = await admin
    .from("profiles")
    .update({
      full_name: parsed.data.fullName || null,
      role: parsed.data.role,
      is_active: parsed.data.isActive,
    })
    .eq("user_id", userId)
  if (profileErr) {
    return { ok: false, message: profileErr.message }
  }

  revalidatePath("/admin/usuarios")
  revalidatePath("/admin/owners")
  return { ok: true, message: "Usuario actualizado." }
}

export async function deleteClientUserAction(
  userId: string,
  confirmEmail: string
): Promise<AdminActionResult> {
  await assertAdmin()

  const admin = createAdminClient()

  // Verificamos el email para evitar borrados accidentales
  const { data: target, error: getErr } =
    await admin.auth.admin.getUserById(userId)
  if (getErr || !target?.user) {
    return { ok: false, message: "Usuario no encontrado." }
  }
  if (
    (target.user.email ?? "").toLowerCase() !== confirmEmail.trim().toLowerCase()
  ) {
    return {
      ok: false,
      message: "El email escrito no coincide con el del usuario.",
    }
  }

  // Limpieza manual ANTES de `auth.admin.deleteUser`.
  //
  // El deleteUser dispara una cascada enorme: tenants → clientes/citas/
  // finanzas/facturas/factura_lineas/notificaciones, además de profiles
  // y auth.identities. En la práctica Supabase Auth aborta con
  // "Database error deleting user" si la cascada es muy grande, si
  // quedan storage objects del usuario (logos en `branding/`, imágenes
  // en `productos/`) o si un trigger de la cascada se queja.
  //
  // Hacemos la limpieza de forma explícita para que el `deleteUser`
  // final sea solo un borrado de la fila de `auth.users` sin cascadas
  // pesadas detrás.
  await cleanupUserOwnedData(admin, userId)

  const { error } = await admin.auth.admin.deleteUser(userId)
  if (error) {
    console.error("[deleteClientUserAction] deleteUser failed:", error)
    return { ok: false, message: error.message }
  }
  revalidatePath("/admin/usuarios")
  return { ok: true, message: "Usuario eliminado." }
}

/**
 * Limpia explícitamente los datos del usuario antes de `deleteUser`.
 * Ejecutado con el service_role (bypasea RLS).
 *
 * Pasos (orden importa: hijos antes que padres):
 *   1. Storage objects del tenant: `branding/tenants/<id>/...` y
 *      `productos/tenants/<id>/...`. Sin esta limpieza, los objetos
 *      quedan huérfanos y pueden bloquear el deleteUser en versiones
 *      nuevas de Supabase.
 *   2. Tenant (cascada a clientes, citas, finanzas, facturas,
 *      factura_lineas, servicios, productos, trabajadores,
 *      notificaciones, etc.).
 *   3. Profile (defensivo: el tenant delete ya cascada profiles por
 *      tenant_id, pero algunos profiles pueden no tener tenant).
 */
async function cleanupUserOwnedData(
  admin: ReturnType<typeof createAdminClient>,
  userId: string
): Promise<void> {
  // Resolver tenant_id desde el profile.
  const { data: profile } = await admin
    .from("profiles")
    .select("tenant_id")
    .eq("user_id", userId)
    .maybeSingle()
  const tenantId = profile?.tenant_id as string | null | undefined

  // 1) Storage: borrar objetos del tenant si existe.
  if (tenantId) {
    const prefix = `tenants/${tenantId}/`
    for (const bucket of ["branding", "productos"] as const) {
      try {
        const { data: objects } = await admin.storage
          .from(bucket)
          .list(prefix, { limit: 1000 })
        if (objects && objects.length > 0) {
          const paths = objects
            .map((o) => `${prefix}${o.name}`)
            .filter(Boolean)
          if (paths.length > 0) {
            const { error: rmErr } = await admin.storage
              .from(bucket)
              .remove(paths)
            if (rmErr) {
              console.warn(
                `[deleteClientUserAction] storage ${bucket} remove:`,
                rmErr.message,
              )
            }
          }
        }
      } catch (e) {
        // List puede fallar si el bucket no existe; lo ignoramos.
        console.warn(
          `[deleteClientUserAction] storage ${bucket} list:`,
          e instanceof Error ? e.message : e,
        )
      }
    }

    // 2) Tenant delete (cascada masiva a todo lo del tenant).
    const { error: tenantErr } = await admin
      .from("tenants")
      .delete()
      .eq("id", tenantId)
    if (tenantErr) {
      console.error(
        "[deleteClientUserAction] tenant delete failed:",
        tenantErr,
      )
      // Seguimos: el deleteUser puede todavía funcionar si la cascada
      // nativa de auth.users barre lo que quede.
    }
  }

  // 3) Profile delete (defensivo, por si quedó algo sin tenant).
  await admin.from("profiles").delete().eq("user_id", userId)
}

/**
 * Devuelve el token de booking del tenant asociado al usuario.
 * Si no existe, lo genera. Escribe en `tenants.public_booking_token`
 * (la columna que SÍ consulta el RPC `get_business_by_booking_token`).
 *
 * Bug histórico: la versión previa escribía en `profiles.public_booking_token`
 * (columna legacy de migración 004). El RPC lee de `tenants`, así que los
 * tokens generados por esta acción quedaban huérfanos — el link siempre
 * caía al fallback `gen_random_uuid()` de la migración 005.
 */
export async function ensureBookingTokenAction(
  userId: string
): Promise<{ ok: boolean; token?: string; message?: string }> {
  await assertAdmin()
  const admin = createAdminClient()

  // 1) Resolver tenant_id desde el profile del usuario.
  const { data: profile, error: pErr } = await admin
    .from("profiles")
    .select("tenant_id")
    .eq("user_id", userId)
    .maybeSingle()
  if (pErr) return { ok: false, message: pErr.message }
  if (!profile?.tenant_id) {
    return {
      ok: false,
      message:
        "Este usuario no tiene un tenant asociado. Reasígnale un negocio antes de pedirle un link.",
    }
  }

  // 2) Leer token del tenant
  const { data: tenant, error: readErr } = await admin
    .from("tenants")
    .select("public_booking_token")
    .eq("id", profile.tenant_id)
    .maybeSingle()
  if (readErr) return { ok: false, message: readErr.message }
  if (tenant?.public_booking_token) {
    return { ok: true, token: tenant.public_booking_token }
  }

  // 3) Si no hay token, generar uno
  const newToken = crypto.randomUUID()
  const { error: updErr } = await admin
    .from("tenants")
    .update({ public_booking_token: newToken })
    .eq("id", profile.tenant_id)
  if (updErr) return { ok: false, message: updErr.message }
  return { ok: true, token: newToken }
}

/** Regenera el token de booking del tenant asociado al usuario. */
export async function regenerateBookingTokenAction(
  userId: string
): Promise<{ ok: boolean; token?: string; message?: string }> {
  await assertAdmin()
  const admin = createAdminClient()

  const { data: profile, error: pErr } = await admin
    .from("profiles")
    .select("tenant_id")
    .eq("user_id", userId)
    .maybeSingle()
  if (pErr) return { ok: false, message: pErr.message }
  if (!profile?.tenant_id) {
    return {
      ok: false,
      message: "Este usuario no tiene un tenant asociado.",
    }
  }

  const newToken = crypto.randomUUID()
  const { error } = await admin
    .from("tenants")
    .update({ public_booking_token: newToken })
    .eq("id", profile.tenant_id)
  if (error) return { ok: false, message: error.message }
  revalidatePath("/admin/usuarios")
  return { ok: true, token: newToken }
}

// ----------------------------------------------------------------------------
// Sección "Negocios" (Owners): listar tenants con su equipo
// ----------------------------------------------------------------------------

export type AdminTenantSummary = {
  id: string
  ownerUserId: string
  ownerEmail: string
  ownerFullName: string | null
  businessName: string | null
  logoUrl: string | null
  brandColor: string | null
  membershipPeriod: string | null
  membershipEndDate: string | null
  isActive: boolean
  memberCount: number
  createdAt: string
}

export type AdminTenantMember = {
  id: string
  userId: string | null
  fullName: string
  email: string | null
  role: "owner" | "worker" | "superadmin" | null
  isActive: boolean
  lastSignInAt: string | null
}

export type AdminTenantDetail = AdminTenantSummary & {
  ownerJoinedAt: string | null
  members: AdminTenantMember[]
}

/** Lista todos los tenants (negocios) con un resumen del equipo. */
export async function listTenantsAction(): Promise<AdminTenantSummary[]> {
  await assertAdmin()
  const admin = createAdminClient()
  const { data: tenants, error } = await admin
    .from("tenants")
    .select(
      "id, owner_id, business_name, logo_url, brand_color, membership_period, membership_end_date, is_active, created_at",
    )
    .order("created_at", { ascending: false })
  if (error) {
    console.error("listTenantsAction", error)
    return []
  }
  const tList = tenants ?? []
  if (tList.length === 0) return []

  // Traer todos los perfiles de los tenants en una sola query
  const tenantIds = tList.map((t) => t.id)
  const { data: profiles } = await admin
    .from("profiles")
    .select("user_id, tenant_id, full_name, role, is_active, created_at")
    .in("tenant_id", tenantIds)
  const allProfiles = (profiles ?? []) as Array<{
    user_id: string
    tenant_id: string | null
    full_name: string | null
    role: string | null
    is_active: boolean | null
    created_at: string
  }>

  // Auth metadata de los owners (para email)
  const ownerIds = tList.map((t) => t.owner_id)
  const allUsers = await listAllAuthUsers(admin)
  const userMap = new Map<string, { email: string | null; lastSignInAt: string | null }>()
  allUsers.forEach((u) => {
    if (ownerIds.includes(u.id)) {
      userMap.set(u.id, { email: u.email ?? null, lastSignInAt: u.last_sign_in_at ?? null })
    }
  })

  return tList.map((t) => {
    const members = allProfiles.filter((p) => p.tenant_id === t.id)
    const ownerProfile = allProfiles.find((p) => p.user_id === t.owner_id)
    const ownerInfo = userMap.get(t.owner_id)
    return {
      id: t.id,
      ownerUserId: t.owner_id,
      ownerEmail: ownerInfo?.email ?? "(sin email)",
      ownerFullName: ownerProfile?.full_name ?? null,
      businessName: t.business_name ?? null,
      logoUrl: (t.logo_url as string | null) ?? null,
      brandColor: (t.brand_color as string | null) ?? null,
      membershipPeriod: (t.membership_period as string | null) ?? null,
      membershipEndDate: (t.membership_end_date as string | null) ?? null,
      isActive: (t.is_active as boolean) ?? true,
      memberCount: members.length,
      createdAt: t.created_at,
    }
  })
}

/** Detalle de un tenant: info + miembros (owner + workers). */
export async function getTenantDetailAction(
  tenantId: string
): Promise<AdminTenantDetail | null> {
  await assertAdmin()
  const admin = createAdminClient()
  const { data: tenant, error } = await admin
    .from("tenants")
    .select(
      "id, owner_id, business_name, logo_url, brand_color, membership_period, membership_end_date, is_active, created_at",
    )
    .eq("id", tenantId)
    .maybeSingle()
  if (error || !tenant) {
    console.error("getTenantDetailAction", error)
    return null
  }

  // Profiles de este tenant
  const { data: profiles } = await admin
    .from("profiles")
    .select("user_id, full_name, role, is_active, created_at")
    .eq("tenant_id", tenantId)
  const profileList = (profiles ?? []) as Array<{
    user_id: string
    full_name: string | null
    role: string | null
    is_active: boolean | null
    created_at: string
  }>

  // Auth data de todos los user_ids
  const userIds = profileList.map((p) => p.user_id)
  const userMap = new Map<string, { email: string | null; lastSignInAt: string | null }>()
  await Promise.all(
    userIds.map(async (uid) => {
      const { data: u } = await admin.auth.admin.getUserById(uid)
      userMap.set(uid, {
        email: u?.user?.email ?? null,
        lastSignInAt: u?.user?.last_sign_in_at ?? null,
      })
    }),
  )

  const members: AdminTenantMember[] = profileList.map((p) => {
    const u = userMap.get(p.user_id)
    return {
      id: p.user_id,
      userId: p.user_id,
      fullName: p.full_name ?? u?.email?.split("@")[0] ?? "Sin nombre",
      email: u?.email ?? null,
      role: (p.role as AdminTenantMember["role"]) ?? null,
      isActive: p.is_active ?? true,
      lastSignInAt: u?.lastSignInAt ?? null,
    }
  })

  // Ordenar: owner primero, luego workers alfabético
  members.sort((a, b) => {
    if (a.userId === tenant.owner_id) return -1
    if (b.userId === tenant.owner_id) return 1
    return a.fullName.localeCompare(b.fullName)
  })

  const ownerProfile = profileList.find((p) => p.user_id === tenant.owner_id)
  const ownerInfo = userMap.get(tenant.owner_id)
  return {
    id: tenant.id,
    ownerUserId: tenant.owner_id,
    ownerEmail: ownerInfo?.email ?? "(sin email)",
    ownerFullName: ownerProfile?.full_name ?? null,
    businessName: tenant.business_name ?? null,
    logoUrl: (tenant.logo_url as string | null) ?? null,
    brandColor: (tenant.brand_color as string | null) ?? null,
    membershipPeriod: (tenant.membership_period as string | null) ?? null,
    membershipEndDate: (tenant.membership_end_date as string | null) ?? null,
    isActive: (tenant.is_active as boolean) ?? true,
    memberCount: members.length,
    createdAt: tenant.created_at,
    ownerJoinedAt: ownerProfile?.created_at ?? null,
    members,
  }
}
