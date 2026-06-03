"use server"

import { randomBytes } from "crypto"
import { revalidatePath } from "next/cache"
import { isAdmin } from "@/lib/auth/roles"
import { endDateForPeriod } from "@/lib/auth/membership"
import { createAdminClient } from "@/lib/supabase/admin"
import {
  createUserSchema,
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

function generatePassword(length = 14): string {
  // 14 chars alfanuméricos sin caracteres ambiguos (sin 0/O, 1/l/I)
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789"
  const bytes = randomBytes(length)
  let out = ""
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i] % alphabet.length]
  }
  return out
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

export async function listUsersAction(): Promise<AdminUser[]> {
  await assertAdmin()
  const admin = createAdminClient()
  const { data, error } = await admin.auth.admin.listUsers({ perPage: 200 })
  if (error) {
    console.error("listUsersAction:", error)
    return []
  }
  const users = data?.users ?? []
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
  const today = new Date().toISOString().slice(0, 10)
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
      new Date().toISOString().slice(0, 10)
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

  const { error } = await admin.auth.admin.deleteUser(userId)
  if (error) {
    return { ok: false, message: error.message }
  }
  revalidatePath("/admin/usuarios")
  return { ok: true, message: "Usuario eliminado." }
}

/** Devuelve el token de booking de un usuario. Si no existe, lo genera. */
export async function ensureBookingTokenAction(
  userId: string
): Promise<{ ok: boolean; token?: string; message?: string }> {
  await assertAdmin()
  const admin = createAdminClient()

  // 1) Intentar leer
  const { data: profile, error: readErr } = await admin
    .from("profiles")
    .select("public_booking_token")
    .eq("user_id", userId)
    .maybeSingle()
  if (readErr) {
    return { ok: false, message: readErr.message }
  }
  if (profile?.public_booking_token) {
    return { ok: true, token: profile.public_booking_token }
  }

  // 2) Si no existe (perfil sin token), generar uno
  const newToken = crypto.randomUUID()
  const { error: updErr } = await admin
    .from("profiles")
    .update({ public_booking_token: newToken })
    .eq("user_id", userId)
  if (updErr) {
    return { ok: false, message: updErr.message }
  }
  return { ok: true, token: newToken }
}

/** Regenera el token de booking de un usuario (invalida el link anterior). */
export async function regenerateBookingTokenAction(
  userId: string
): Promise<{ ok: boolean; token?: string; message?: string }> {
  await assertAdmin()
  const admin = createAdminClient()
  const newToken = crypto.randomUUID()
  const { error } = await admin
    .from("profiles")
    .update({ public_booking_token: newToken })
    .eq("user_id", userId)
  if (error) {
    return { ok: false, message: error.message }
  }
  revalidatePath("/admin/usuarios")
  return { ok: true, token: newToken }
}
