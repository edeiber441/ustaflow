import "server-only"
import { cache } from "react"
import { createClient } from "@/lib/supabase/server"

/**
 * Devuelve el usuario autenticado actual (`auth.users`).
 *
 * Envuelto en `React.cache`: dentro de un mismo request, layout + page +
 * actions que pidan el usuario **comparten una sola llamada** a
 * `auth.getUser()`. Sin esto, el layout (Sidebar, banners) y la page
 * hacían cada una su propio round-trip a Supabase Auth,multiplicando la
 * latencia de cada navegación.
 */
export const getCurrentUser = cache(async () => {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user
})

/**
 * Devuelve el tenant_id del usuario actual.
 * - Fuente primaria: profiles.tenant_id.
 * - Fallback transitorio: tenants.owner_id = auth.uid() (post-migración 005
 *   en cuentas existentes donde el backfill pudo no haber escrito
 *   profiles.tenant_id).
 *
 * Es la forma recomendada de obtener el tenant para usarlo en INSERTs de
 * tablas con RLS. Se centraliza aquí para no repetir el patrón en cada
 * server action.
 */
export async function getCurrentTenantId(): Promise<string | null> {
  const user = await getCurrentUser()
  if (!user) return null

  const supabase = await createClient()
  const { data: profile } = await supabase
    .from("profiles")
    .select("tenant_id")
    .eq("user_id", user.id)
    .maybeSingle()
  const fromProfile = (profile?.tenant_id as string | null | undefined) ?? null
  if (fromProfile) return fromProfile

  // Fallback legacy
  const { data: tenant } = await supabase
    .from("tenants")
    .select("id")
    .eq("owner_id", user.id)
    .maybeSingle()
  return (tenant?.id as string | undefined) ?? null
}
