import "server-only"
import { cache } from "react"
import { createClient } from "@/lib/supabase/server"
import { getCurrentUser } from "@/lib/supabase/user"
import type { Tenant } from "@/types/database"

export type TenantMembershipState =
  | { active: true; tenant: Tenant }
  | { active: false; tenant: Tenant; reason: "inactive" | "expired" }
  | { active: true; tenant: null } // superadmin u owner sin tenant cargado

/**
 * Lee el tenant del usuario y determina si la membresía está activa.
 * - superadmin: siempre activo (puede operar).
 * - membership_end_date < hoy → inactivo.
 * - is_active = false → inactivo.
 *
 * Envuelto en React.cache para que múltiples llamadas en el mismo request
 * compartan el resultado. Reusa `getCurrentUser` (también cacheado) para
 * que no se multiplique el `auth.getUser()`.
 */
export const getTenantMembershipState = cache(
  async (): Promise<TenantMembershipState> => {
    const user = await getCurrentUser()
    if (!user) return { active: true, tenant: null }

    const isSuperAdmin =
      (user.app_metadata as { is_admin?: boolean } | null)?.is_admin === true
    if (isSuperAdmin) return { active: true, tenant: null }

    const supabase = await createClient()
    const { data: profile } = await supabase
      .from("profiles")
      .select("tenant_id")
      .eq("user_id", user.id)
      .maybeSingle()
    const tenantId = (profile?.tenant_id as string | null) ?? null
    if (!tenantId) return { active: true, tenant: null }

    const { data: tenant } = await supabase
      .from("tenants")
      .select("*")
      .eq("id", tenantId)
      .maybeSingle()
    if (!tenant) return { active: true, tenant: null }

    if (tenant.is_active === false) {
      return { active: false, tenant: tenant as Tenant, reason: "inactive" }
    }
    if (
      tenant.membership_end_date &&
      new Date(tenant.membership_end_date) <
        new Date(new Date().toDateString())
    ) {
      return { active: false, tenant: tenant as Tenant, reason: "expired" }
    }
    return { active: true, tenant: tenant as Tenant }
  }
)

/** Lanza si la membresía no permite escribir. Pensado para envolver mutaciones. */
export async function assertCanWrite(): Promise<void> {
  const status = await getTenantMembershipState()
  if (status.active) return
  const msg =
    status.reason === "expired"
      ? "Tu membresía está vencida. El negocio está en modo solo-lectura hasta renovar."
      : "Tu membresía está inactiva. El negocio está en modo solo-lectura."
  throw new Error(msg)
}
