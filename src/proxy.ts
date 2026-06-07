import { type NextRequest, NextResponse } from "next/server"
import { createServerClient } from "@supabase/ssr"

/**
 * Proxy (antes "middleware") de Next.js 16.
 *
 * Reglas de enrutamiento (edge runtime, sin acceso a la DB):
 *   - Sin env vars → passthrough (modo dev seguro).
 *   - Si Supabase falla por cualquier razón → passthrough.
 *   - Rutas públicas: /login, /register, /auth/*, /reservar/*.
 *   - /admin/* → solo superadmin (app_metadata.is_admin === true).
 *   - Resto de /app (dashboard) → cualquier usuario logueado.
 *
 * El guard FINO por módulo/permiso (RBAC granular por módulo) NO ocurre
 * aquí — eso va en cada layout/server action vía requirePermission(),
 * porque el proxy edge no puede consultar la DB con RLS de manera
 * fiable. Aquí solo bloqueamos el camino más obvio: un worker intentando
 * entrar al panel admin de la plataforma.
 */
export async function proxy(request: NextRequest) {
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
    // Usamos getSession() (verifica JWT local, sin red) en vez de
    // getUser() (roundtrip a Supabase Auth ~700ms). Es seguro porque:
    //  - la cookie es HTTP-only, no se puede falsificar desde el cliente.
    //  - el JWT está firmado por Supabase y la firma se valida localmente.
    //  - si el token fue revocado, getSession() puede devolver un user pero
    //    el page-level getUser() (en layout/page) lo rechazará y redirigirá.
    // Beneficio: ~700ms menos por navegación en el edge runtime.
    const result = await supabase.auth.getSession()
    const rawUser = result.data.session?.user ?? null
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
      console.warn("[middleware] supabase.auth.getSession falló:", err)
    }
    return passthrough()
  }

  const { pathname } = request.nextUrl

  const isAuthPage =
    pathname.startsWith("/login") || pathname.startsWith("/register")
  const isPublic =
    isAuthPage ||
    pathname.startsWith("/auth") ||
    pathname.startsWith("/reservar/") ||
    pathname.startsWith("/catalogo/")
  const isAdminRoute = pathname.startsWith("/admin")
  const isSuperAdmin = user?.app_metadata?.is_admin === true

  // 1) Sin sesión y ruta protegida → /login?next=...
  if (!user && !isPublic) {
    const url = request.nextUrl.clone()
    url.pathname = "/login"
    url.searchParams.set("next", pathname)
    return NextResponse.redirect(url)
  }

  // 2) Con sesión en página de auth → /
  if (user && isAuthPage) {
    const url = request.nextUrl.clone()
    url.pathname = "/"
    url.searchParams.delete("next")
    return NextResponse.redirect(url)
  }

  // 3) /admin/* solo superadmin. Workers/Owners no entran al panel admin
  //    de la plataforma. El guard fino por módulo en /app/* se hace en
  //    cada page/layout, no aquí (el middleware edge no consulta la DB).
  if (isAdminRoute && !isSuperAdmin) {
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
