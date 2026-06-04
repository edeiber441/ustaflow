import "server-only"
import { cache } from "react"
import { createClient } from "@/lib/supabase/server"
import { getSession } from "@/lib/auth/roles"
import { greetingNameFromEmail } from "@/lib/greeting"

/**
 * Devuelve el nombre a usar para saludar al usuario actual en el panel.
 *
 * Reglas:
 *  - Owner (o SuperAdmin):
 *      tenants.owner_display_name  (configurado en "Identidad del negocio")
 *      → profiles.full_name
 *      → email prefix
 *  - Collaborator:
 *      profiles.full_name (configurado en "Tu nombre" de Configuración)
 *      → email prefix
 *
 *  Usa `cache` de React para que el layout y la página lo compartan en el
 *  mismo request.
 */
export const getGreetingName = cache(async (): Promise<string> => {
  const session = await getSession()
  if (!session?.userId) return ""

  const supabase = await createClient()

  const [{ data: profile }, { data: tenant }] = await Promise.all([
    supabase
      .from("profiles")
      .select("full_name")
      .eq("user_id", session.userId)
      .maybeSingle(),
    session.tenantId
      ? supabase
          .from("tenants")
          .select("owner_display_name")
          .eq("id", session.tenantId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  const isOwner = session.role === "owner" || session.isSuperAdmin === true

  if (isOwner) {
    const ownerName = tenant?.owner_display_name?.trim()
    if (ownerName) return ownerName
  }
  const profileName = profile?.full_name?.trim()
  if (profileName) return profileName

  return greetingNameFromEmail(session.email)
})
