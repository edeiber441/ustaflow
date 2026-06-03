import { type NextRequest, NextResponse } from "next/server"
import { createServerClient } from "@supabase/ssr"

/**
 * Middleware / Proxy de Next.js.
 *
 * - Si no hay env vars configuradas, deja pasar (modo dev seguro).
 * - Si Supabase falla por cualquier razón, deja pasar en lugar de 404.
 * - Solo redirige cuando está seguro del estado de auth.
 *
 * Usamos el nombre `middleware.ts` (convención clásica) en lugar de
 * `proxy.ts` (nueva en Next 16) porque Vercel lo soporta de forma
 * 100% estable. Next 16 sigue aceptando este nombre.
 */
export async function middleware(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  // Helper para pasar de largo sin auth
  const passthrough = () => NextResponse.next({ request })

  // Sin credenciales → modo dev, dejamos pasar
  if (!supabaseUrl || !supabaseAnonKey) {
    return passthrough()
  }

  // Intentar leer el usuario; si algo falla, dejamos pasar para no 404-ear
  let user: { app_metadata?: { is_admin?: boolean } | null } | null = null
  try {
    let response = NextResponse.next({ request })
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    })
    const result = await supabase.auth.getUser()
    const rawUser = result.data.user
    user = rawUser
      ? {
          app_metadata: (rawUser.app_metadata ?? null) as {
            is_admin?: boolean
          } | null,
        }
      : null
  } catch (err) {
    // Si Supabase está caído o el token está corrupto, no bloqueamos al usuario.
    // El server component que llama getCurrentUser verá `null` y redirigirá
    // a /login desde su layout si hace falta.
    if (process.env.NODE_ENV !== "production") {
      console.warn("[middleware] supabase.auth.getUser falló:", err)
    }
    return passthrough()
  }

  const { pathname } = request.nextUrl

  const isAuthPage =
    pathname.startsWith("/login") || pathname.startsWith("/register")
  const isPublic =
    isAuthPage ||
    pathname.startsWith("/auth") ||
    pathname.startsWith("/reservar/")
  const isAdminRoute = pathname.startsWith("/admin")
  const isAdmin = user?.app_metadata?.is_admin === true

  if (!user && !isPublic) {
    const url = request.nextUrl.clone()
    url.pathname = "/login"
    url.searchParams.set("next", pathname)
    return NextResponse.redirect(url)
  }

  if (user && isAuthPage) {
    const url = request.nextUrl.clone()
    url.pathname = "/"
    url.searchParams.delete("next")
    return NextResponse.redirect(url)
  }

  if (isAdminRoute && !isAdmin) {
    const url = request.nextUrl.clone()
    url.pathname = "/"
    return NextResponse.redirect(url)
  }

  return NextResponse.next({ request })
}

export const config = {
  matcher: [
    // Todo excepto assets estáticos y archivos públicos
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
}
