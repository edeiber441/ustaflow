import "server-only"
import { cache } from "react"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"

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
 *
 * Resolución en 3 niveles (de más rápida a más "resiliente"):
 *   1) `profiles.tenant_id` (camino rápido, RLS permite leer el propio
 *      profile).
 *   2) Si está null, fallback por `tenants.owner_id = user.id` USANDO
 *      EL ADMIN CLIENT (bypasea RLS). El cliente regular NO funciona aquí
 *      porque la policy `tenants_select` exige `id = auth_tenant_id()`,
 *      que es null en este caso. Sin admin, este fallback estaba muerto.
 *   3) Si encontramos el tenant por owner_id y el profile está roto
 *      (tenant_id null), lo backfilleamos in-place para que la próxima
 *      request vaya por el camino rápido. Es un UPDATE best-effort:
 *      si falla, la request actual sigue funcionando.
 *
 * Es la forma recomendada de obtener el tenant para usarlo en INSERTs de
 * tablas con RLS. Se centraliza aquí para no repetir el patrón en cada
 * server action.
 */
export const getCurrentTenantId = cache(async (): Promise<string | null> => {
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

  // Fallback: buscar el tenant por owner_id. Requiere service role porque
  // RLS de `tenants` no permite leer por owner_id sin un auth_tenant_id
  // previo.
  let admin: ReturnType<typeof createAdminClient> | null = null
  try {
    admin = createAdminClient()
  } catch {
    // Si el admin client no está configurado (e.g. build sin env),
    // caemos al null como antes.
    return null
  }

  const { data: tenant } = await admin
    .from("tenants")
    .select("id")
    .eq("owner_id", user.id)
    .maybeSingle()
  const tenantId = (tenant?.id as string | undefined) ?? null
  if (!tenantId) return null

  // Self-heal: persistir tenant_id en el profile para que las próximas
  // requests usen el camino rápido. NO esperamos a que termine: la
  // request actual ya tiene el tenantId en memoria.
  void admin
    .from("profiles")
    .update({ tenant_id: tenantId })
    .eq("user_id", user.id)
    .then(({ error }) => {
      if (error) {
        console.warn(
          "[getCurrentTenantId] no se pudo backfillear profile.tenant_id:",
          error.message,
        )
      }
    })

  return tenantId
})

