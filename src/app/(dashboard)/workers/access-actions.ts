"use server"

import { revalidatePath } from "next/cache"
import { createAdminClient } from "@/lib/supabase/admin"
import { requireOwner } from "@/lib/auth/roles"
import { generatePassword } from "@/lib/auth/password"
import {
  workerPermissionsJsonSchema,
  type WorkerPermissions,
} from "@/lib/validators/worker-access"

export type AccessActionResult = {
  ok: boolean
  message?: string
  password?: string
}

const PASSWORD_LENGTH = 14

/**
 * Crea un login de Supabase Auth para un trabajador existente (que tenga email).
 * - Crea el auth.users (email_confirm=true para no pedir verificación).
 * - Inserta un profiles con role='worker', tenant_id del owner y permisos.
 * - Enlaza trabajadores.user_id.
 * Devuelve la contraseña generada (mostrarla UNA sola vez al owner).
 */
export async function createWorkerLoginAction(
  trabajadorId: string,
  permissionsJson: string,
): Promise<AccessActionResult> {
  const session = await requireOwner()
  const tenantId = session.tenantId
  if (!tenantId) {
    return { ok: false, message: "No se pudo determinar el tenant." }
  }

  const parsedPerms = workerPermissionsJsonSchema.safeParse(permissionsJson)
  if (!parsedPerms.success) {
    return { ok: false, message: "Permisos inválidos." }
  }
  const permissions: WorkerPermissions = JSON.parse(parsedPerms.data)

  const admin = createAdminClient()

  const { data: t, error: tErr } = await admin
    .from("trabajadores")
    .select("id, nombre, email, user_id, tenant_id")
    .eq("id", trabajadorId)
    .single()
  if (tErr || !t) {
    return { ok: false, message: "Colaborador no encontrado." }
  }
  if (t.tenant_id !== tenantId) {
    return { ok: false, message: "No autorizado." }
  }
  if (t.user_id) {
    return { ok: false, message: "Este trabajador ya tiene acceso." }
  }
  if (!t.email || t.email.trim().length === 0) {
    return {
      ok: false,
      message: "El trabajador no tiene email. Añade uno en su ficha.",
    }
  }

  const password = generatePassword(PASSWORD_LENGTH)

  const { data: created, error: createErr } =
    await admin.auth.admin.createUser({
      email: t.email,
      password,
      email_confirm: true,
      user_metadata: { full_name: t.nombre },
    })
  if (createErr || !created?.user) {
    return {
      ok: false,
      message: createErr?.message ?? "No se pudo crear el usuario.",
    }
  }

  const { error: profErr } = await admin.from("profiles").insert({
    user_id: created.user.id,
    tenant_id: tenantId,
    role: "worker",
    full_name: t.nombre,
    module_permissions: permissions,
  })
  if (profErr) {
    await admin.auth.admin.deleteUser(created.user.id)
    return { ok: false, message: profErr.message }
  }

  const { error: linkErr } = await admin
    .from("trabajadores")
    .update({ user_id: created.user.id })
    .eq("id", trabajadorId)
  if (linkErr) {
    await admin.auth.admin.deleteUser(created.user.id)
    return { ok: false, message: linkErr.message }
  }

  revalidatePath("/workers")
  return {
    ok: true,
    message: "Acceso creado. Comparte la contraseña con el trabajador.",
    password,
  }
}

/**
 * Actualiza los permisos por módulo de un worker.
 */
export async function updateWorkerPermissionsAction(
  trabajadorId: string,
  permissionsJson: string,
): Promise<AccessActionResult> {
  const session = await requireOwner()
  const tenantId = session.tenantId
  if (!tenantId) {
    return { ok: false, message: "No se pudo determinar el tenant." }
  }

  const parsedPerms = workerPermissionsJsonSchema.safeParse(permissionsJson)
  if (!parsedPerms.success) {
    return { ok: false, message: "Permisos inválidos." }
  }
  const permissions: WorkerPermissions = JSON.parse(parsedPerms.data)

  const admin = createAdminClient()

  const { data: t, error: tErr } = await admin
    .from("trabajadores")
    .select("id, user_id, tenant_id")
    .eq("id", trabajadorId)
    .single()
  if (tErr || !t) {
    return { ok: false, message: "Colaborador no encontrado." }
  }
  if (t.tenant_id !== tenantId) {
    return { ok: false, message: "No autorizado." }
  }
  if (!t.user_id) {
    return {
      ok: false,
      message: "Este trabajador aún no tiene acceso. Crea uno primero.",
    }
  }

  const { error } = await admin
    .from("profiles")
    .update({ module_permissions: permissions })
    .eq("user_id", t.user_id)
  if (error) {
    return { ok: false, message: error.message }
  }

  revalidatePath("/workers")
  return { ok: true, message: "Permisos actualizados." }
}

/**
 * Genera una nueva contraseña aleatoria y la asigna al auth user del worker.
 */
export async function resetWorkerPasswordAction(
  trabajadorId: string,
): Promise<AccessActionResult> {
  const session = await requireOwner()
  const tenantId = session.tenantId
  if (!tenantId) {
    return { ok: false, message: "No se pudo determinar el tenant." }
  }

  const admin = createAdminClient()

  const { data: t, error: tErr } = await admin
    .from("trabajadores")
    .select("id, user_id, tenant_id")
    .eq("id", trabajadorId)
    .single()
  if (tErr || !t) {
    return { ok: false, message: "Colaborador no encontrado." }
  }
  if (t.tenant_id !== tenantId) {
    return { ok: false, message: "No autorizado." }
  }
  if (!t.user_id) {
    return {
      ok: false,
      message: "Este trabajador aún no tiene acceso. Crea uno primero.",
    }
  }

  const password = generatePassword(PASSWORD_LENGTH)
  const { error } = await admin.auth.admin.updateUserById(t.user_id, {
    password,
  })
  if (error) {
    return { ok: false, message: error.message }
  }

  revalidatePath("/workers")
  return {
    ok: true,
    message: "Contraseña restablecida. Compártela con el trabajador.",
    password,
  }
}

/**
 * Elimina el auth user del worker (cascade borra el profile y desvincula
 * trabajadores.user_id por el FK on delete set null). El registro de
 * trabajador sigue existiendo.
 */
export async function revokeWorkerAccessAction(
  trabajadorId: string,
): Promise<AccessActionResult> {
  const session = await requireOwner()
  const tenantId = session.tenantId
  if (!tenantId) {
    return { ok: false, message: "No se pudo determinar el tenant." }
  }

  const admin = createAdminClient()

  const { data: t, error: tErr } = await admin
    .from("trabajadores")
    .select("id, user_id, tenant_id")
    .eq("id", trabajadorId)
    .single()
  if (tErr || !t) {
    return { ok: false, message: "Colaborador no encontrado." }
  }
  if (t.tenant_id !== tenantId) {
    return { ok: false, message: "No autorizado." }
  }
  if (!t.user_id) {
    return { ok: true, message: "Este trabajador no tenía acceso." }
  }

  const { error } = await admin.auth.admin.deleteUser(t.user_id)
  if (error) {
    return { ok: false, message: error.message }
  }

  // El FK on delete set null ya debió limpiar user_id, pero lo forzamos por
  // si el cascade quedó deshabilitado en alguna policy.
  await admin
    .from("trabajadores")
    .update({ user_id: null })
    .eq("id", trabajadorId)

  revalidatePath("/workers")
  return { ok: true, message: "Acceso revocado." }
}

/**
 * Helper que el dialog usa para precargar los permisos actuales del worker.
 * Devuelve null si no tiene acceso todavía.
 */
export async function getWorkerPermissionsAction(
  trabajadorId: string,
): Promise<WorkerPermissions | null> {
  const session = await requireOwner()
  const tenantId = session.tenantId
  if (!tenantId) return null

  const admin = createAdminClient()

  const { data: t, error: tErr } = await admin
    .from("trabajadores")
    .select("id, user_id, tenant_id")
    .eq("id", trabajadorId)
    .single()
  if (tErr || !t) return null
  if (t.tenant_id !== tenantId) return null
  if (!t.user_id) return null

  const { data: profile, error: pErr } = await admin
    .from("profiles")
    .select("module_permissions")
    .eq("user_id", t.user_id)
    .maybeSingle()
  if (pErr || !profile) return null

  return profile.module_permissions as WorkerPermissions
}
