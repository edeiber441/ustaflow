import "server-only"
import { cache } from "react"
import { cookies } from "next/headers"
import { createServerClient, type CookieOptions } from "@supabase/ssr"
import type { Database } from "@/types/database"

/**
 * Cliente de Supabase para Server Components / Server Actions.
 *
 * Envuelto en `React.cache`: dentro de un mismo request, todas las llamadas
 * a `createClient()` devuelven la misma instancia con la misma cookie
 * store. Esto evita recrear el cliente (cookies + setup) en cada query,
 * que es la principal fuente de latencia cuando una página hace N queries
 * en paralelo o varias páginas anidadas piden el cliente.
 */
export const createClient = cache(async () => {
  const cookieStore = await cookies()

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(
              ({ name, value, options }: { name: string; value: string; options?: CookieOptions }) =>
                cookieStore.set(name, value, options),
            )
          } catch {
            // The `setAll` method was called from a Server Component.
            // This can be ignored if you have middleware refreshing user sessions.
          }
        },
      },
    }
  )
})
