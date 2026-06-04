import "server-only"
import { cache } from "react"
import { createClient } from "@/lib/supabase/server"
import { getCurrentUser } from "@/lib/supabase/user"
import { assertCanWrite } from "@/lib/auth/membership-active"
import {
  ALL_PERMISSIONS_TRUE,
  NO_PERMISSIONS,
  type ModuleId,
  can,
  normalizePermissions,
} from "@/lib/auth/permissions"
import type {
  AppRole,
  ModulePermissions,
  SessionInfo,
} from "@/types/database"

/** Roles válidos (en string; el tipo fuerte es AppRole). */
export type Role = AppRole

/**
 * Devuelve la sesión completa del usuario actual.
 * - role se infiere de profiles.role si existe, fallback a "owner" para
 *   cuentas antiguas (pre-migración) o "worker" si fallase.
 * - isSuperAdmin se evalúa desde app_metadata.is_admin (no cambia).
 * - permissions: si es superadmin u owner => todos true. Si es worker =>
 *   desde profiles.module_permissions (normalizado).
 *
 * `tenantId` puede ser `null` si el usuario aún no tiene tenant (transición).
 *
 * Envuelto en `React.cache` para que múltiples llamadas dentro de un mismo
 * request (layout + page + actions) compartan el resultado y no repitan la
 * query a `profiles`.
 */
export const getSession = cache(
  async (): Promise<SessionInfo | null> => {
    const user = await getCurrentUser()
    if (!user) return null

    const supabase = await createClient()
    const { data } = await supabase
      .from("profiles")
      .select("tenant_id, role, module_permissions")
      .eq("user_id", user.id)
      .maybeSingle()

    const isSuperAdmin =
      (user.app_metadata as { is_admin?: boolean } | null)?.is_admin === true

    const role: AppRole = (() => {
      if (isSuperAdmin) return "superadmin"
      const r = (data?.role as AppRole | null | undefined) ?? null
      if (r === "owner" || r === "worker") return r
      // Fallback transitorio: si la migración 005 aún no corrió, el role
      // en profiles será null. Tratamos al usuario como owner (legacy).
      return "owner"
    })()

    let permissions: Required<ModulePermissions>
    if (role === "superadmin" || role === "owner") {
      permissions = ALL_PERMISSIONS_TRUE
    } else {
      permissions = normalizePermissions(
        (data?.module_permissions as ModulePermissions | null) ?? null
      )
    }

    return {
      userId: user.id,
      email: user.email ?? null,
      tenantId: (data?.tenant_id as string | null) ?? null,
      role,
      isSuperAdmin,
      permissions,
    }
  }
)

/** @deprecated preferir getSession().role === 'superadmin' */
export async function getRole(): Promise<Role> {
  const s = await getSession()
  return s?.role ?? "worker"
}

/** @deprecated preferir getSession().isSuperAdmin */
export async function isAdmin(): Promise<boolean> {
  const s = await getSession()
  return s?.isSuperAdmin ?? false
}

/** @deprecated preferir getSession().isSuperAdmin + redirect/redirect en server */
export async function requireAdmin(): Promise<void> {
  const s = await getSession()
  if (!s || !s.isSuperAdmin) {
    throw new Error("Acceso restringido a administradores.")
  }
}

/** Garantiza que el usuario actual sea Owner (o SuperAdmin). */
export async function requireOwner(): Promise<SessionInfo> {
  const s = await getSession()
  if (!s) throw new Error("No autenticado.")
  if (s.role !== "owner" && !s.isSuperAdmin) {
    throw new Error("Acceso restringido al propietario del negocio.")
  }
  return s
}

/** Variante no-lanzadora: útil para gates de UI. */
export async function isOwner(): Promise<boolean> {
  const s = await getSession()
  if (!s) return false
  return s.role === "owner" || s.isSuperAdmin
}

/**
 * Garantiza que el usuario tenga permiso sobre un módulo concreto.
 * SuperAdmin siempre pasa. Owner siempre pasa. Worker debe tener
 * permissions[module] === true.
 *
 * NO chequea membresía: las acciones de solo lectura (listar, ver detalle)
 * deben seguir funcionando aunque la membresía esté vencida.
 */
export async function requirePermission(module: ModuleId): Promise<SessionInfo> {
  const s = await getSession()
  if (!s) throw new Error("No autenticado.")
  if (s.isSuperAdmin) return s
  if (s.role === "owner") return s
  if (!can(s.permissions, module)) {
    throw new Error(`Sin permiso para acceder al módulo: ${module}`)
  }
  return s
}

/**
 * Variante para mutaciones: chequea el permiso del módulo Y que la
 * membresía permita escribir. Si el tenant está inactivo/vencido, lanza.
 */
export async function requirePermissionForWrite(
  module: ModuleId
): Promise<SessionInfo> {
  const s = await requirePermission(module)
  await assertCanWrite()
  return s
}

/** Variante no-lanzadora: útil para guards de UI. */
export async function hasPermission(module: ModuleId): Promise<boolean> {
  const s = await getSession()
  if (!s) return false
  if (s.isSuperAdmin) return true
  return can(s.permissions, module)
}

/** Re-export de constantes convenientes. */
export { ALL_PERMISSIONS_TRUE, NO_PERMISSIONS, can }
