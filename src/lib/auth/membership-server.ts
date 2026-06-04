// Funciones server-only — usan next/headers y el cliente server de Supabase.
import "server-only"
import { cache } from "react"
import { createClient } from "@/lib/supabase/server"
import { getCurrentUser } from "@/lib/supabase/user"
import type { Profile, Tenant } from "@/types/database"

/**
 * Lee el profile del usuario actual (1-1 con auth.users).
 * Mantiene compatibilidad con código legacy (banner, etc.) que aún consume
 * los campos de membresía del profile.
 *
 * Envuelto en `React.cache`: layout + page + banners que pidan el profile
 * comparten una sola query.
 */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const user = await getCurrentUser()
  if (!user) return null
  const supabase = await createClient()
  const { data } = await supabase
    .from("profiles")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle()
  return (data ?? null) as Profile | null
})

/**
 * Lee el tenant activo del usuario actual.
 * - El tenant se localiza vía profiles.tenant_id (preferente post-migración).
 * - Fallback transitorio: si profiles.tenant_id es null pero existe
 *   tenants.owner_id = auth.uid() (caso de cuenta recién migrada), lo usa.
 * - Devuelve null si el usuario no tiene tenant (no debería pasar en
 *   operaciones normales, pero toleramos el caso durante la transición).
 */
export async function getCurrentTenant(): Promise<Tenant | null> {
  const user = await getCurrentUser()
  if (!user) return null

  const supabase = await createClient()
  const { data: profile } = await supabase
    .from("profiles")
    .select("tenant_id")
    .eq("user_id", user.id)
    .maybeSingle()

  const tenantId =
    (profile?.tenant_id as string | null | undefined) ?? null
  if (tenantId) {
    const { data } = await supabase
      .from("tenants")
      .select("*")
      .eq("id", tenantId)
      .maybeSingle()
    if (data) return data as Tenant
  }

  // Fallback legacy: localizar por owner_id
  const { data: legacy } = await supabase
    .from("tenants")
    .select("*")
    .eq("owner_id", user.id)
    .maybeSingle()
  return (legacy ?? null) as Tenant | null
}
