import { notFound } from "next/navigation"

import { createAdminClient } from "@/lib/supabase/admin"
import {
  isValidBrandColor,
  resolvePalette,
  themeStyle,
} from "@/lib/branding/colors"
import { CatalogoGrid } from "@/components/catalog/catalogo-grid"
import { CatalogoFooter } from "@/components/catalog/catalogo-footer"
import { normalizeWhatsappNumber } from "@/lib/whatsapp"

interface PageProps {
  params: Promise<{ tenantId: string }>
}

// FIX: el segmento se llama [tenantId] por compatibilidad con los links
// antiguos, pero su valor es un `id` UUID **o** un `catalogo_slug` (migración
// 028). La RPC `get_catalogo_public(p_lookup text)` resuelve ambos.
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,49}$/i

/**
 * Página pública del catálogo virtual.
 *
 * Ruta: `/catalogo/[tenantId]`. Acepta el `id` UUID (links antiguos) o
 * el `catalogo_slug` (links amigables derivados del nombre del negocio).
 * La RPC hace el lookup interno; si el tenant no existe o el catálogo
 * está deshabilitado, retorna `{ tenant: null, productos: [] }`.
 *
 * Carga:
 *  - Branding (logo, color, nombre) + lista de productos activos vía
 *    RPC `get_catalogo_public(p_lookup text)` (migración 028).
 *  - La RPC es `security definer` y se ejecuta con permisos elevados;
 *    INTERNO filtra: solo devuelve datos si catalogo_publico=true,
 *    is_active=true, membresía vigente. Si no, retorna
 *    `{ tenant: null, productos: [] }` y la página renderiza 404.
 */
export default async function CatalogoPage({ params }: PageProps) {
  const { tenantId } = await params
  // Validación laxa: cualquier string de 1-50 chars alfanumérico/guion.
  // La RPC es la que hace el match real (UUID O slug); acá filtramos
  // sólo inputs malformados para evitar round-trips inútiles.
  if (!SLUG_RE.test(tenantId)) notFound()

  const admin = createAdminClient()
  const { data, error } = await admin.rpc("get_catalogo_public", {
    p_lookup: tenantId,
  })
  if (error) {
    console.error("get_catalogo_public", error)
    notFound()
  }

  // La RPC retorna un solo jsonb. En cliente JS, Supabase lo entrega
  // como objeto (no array) — pero por defensa, manejamos ambos casos.
  const payload =
    (data && typeof data === "object" && !Array.isArray(data)
      ? data
      : null) as
      | {
          tenant: {
            id: string
            business_name: string | null
            logo_url: string | null
            brand_color: string | null
            whatsapp_number: string | null
            catalogo_slug: string | null
          } | null
          productos: Array<{
            id: string
            nombre: string
            descripcion: string | null
            precio: number
            stock: number
            sku: string | null
            imagen_url: string | null
            category_id: string | null
            categoria_nombre: string | null
            categoria_color: string | null
          }>
        }
      | null

  // Si la RPC no devolvió tenant, el catálogo está deshabilitado.
  // Devolvemos 404 para que la URL "muera" limpiamente.
  if (!payload?.tenant) notFound()

  const businessName =
    payload.tenant.business_name?.trim() || "el negocio"
  const logoUrl = payload.tenant.logo_url
  const brandColorRaw = payload.tenant.brand_color
  const brandColor = isValidBrandColor(brandColorRaw) ? brandColorRaw : "default"
  const palette = resolvePalette(brandColor)
  const whatsappNumber = payload.tenant.whatsapp_number
  // Para el link wa.me del footer necesitamos un string con código de país.
  // Como `tenants.whatsapp_number` ya viene en formato internacional (sin +)
  // desde la migración 024, sólo validamos que tenga dígitos suficientes.
  const whatsappDigits = normalizeWhatsappNumber(whatsappNumber)

  return (
    <div
      className="flex min-h-screen flex-col bg-background pt-16 font-sans antialiased"
      style={themeStyle(palette)}
    >
      {/* TopNavBar — fixed, con backdrop-blur (mismo patrón que el Stitch
          de "Mateo y princesa"). pt-16 en el contenedor compensa el fixed. */}
      <header className="fixed inset-x-0 top-0 z-50 flex h-16 items-center justify-between border-b border-border bg-background/90 px-4 backdrop-blur-md sm:px-6 md:px-12">
        <div className="flex items-center gap-3">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt={businessName}
              className="h-9 w-9 rounded-md border border-border object-contain"
            />
          ) : (
            <span
              className="flex h-9 w-9 items-center justify-center rounded-md bg-brand-primary text-brand-on-primary text-sm font-bold"
              aria-hidden
            >
              {businessName.charAt(0).toUpperCase()}
            </span>
          )}
          <span className="font-headline-md text-headline-md font-bold tracking-tight text-foreground">
            {businessName}
          </span>
        </div>
        <nav className="hidden md:flex">
          <span className="flex h-16 items-center border-b-2 border-brand-primary py-4 font-label-md text-label-md font-bold text-foreground">
            Catálogo
          </span>
        </nav>
      </header>

      <main className="flex-grow">
        {/* Hero */}
        <section className="mx-auto w-full max-w-[1280px] px-4 py-10 text-center sm:px-6 sm:py-12 md:px-12 md:py-14">
          <h1 className="mb-1 font-headline-lg text-headline-lg tracking-tight text-foreground">
            Catálogo
          </h1>
          <p className="font-body-lg text-body-lg text-muted-foreground">
            de <span className="font-semibold text-brand-primary">{businessName}</span>
          </p>
        </section>

        {/* Product Grid */}
        <section className="mx-auto w-full max-w-[1280px] px-4 pb-12 sm:px-6 md:px-12 md:pb-16">
          <CatalogoGrid
            productos={payload.productos}
            businessName={businessName}
            whatsappNumber={whatsappNumber}
          />
        </section>
      </main>

      <CatalogoFooter
        businessName={businessName}
        whatsappDigits={whatsappDigits}
      />
    </div>
  )
}

export const metadata = {
  title: "Catálogo · UstaFlow",
  robots: { index: true, follow: true },
}
