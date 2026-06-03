// ⚠️ SERVER-ONLY — NUNCA importar desde un archivo "use client".
// Este cliente usa la SUPABASE_SERVICE_ROLE_KEY y bypasea RLS.
// Solo debe usarse en Server Actions o Route Handlers.
import { createClient as createSupabaseClient } from "@supabase/supabase-js"

export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url || !key) {
    throw new Error(
      "Faltan variables de entorno para el cliente admin (NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY)."
    )
  }

  return createSupabaseClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })
}
