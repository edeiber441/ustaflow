import "server-only"
import { cache } from "react"
import { createClient } from "@/lib/supabase/server"
import {
  type BrandColor,
  DEFAULT_PALETTE,
  isValidBrandColor,
  resolvePalette,
  type ResolvedPalette,
} from "@/lib/branding/colors"

export type TenantBranding = {
  brandColor: BrandColor
  logoUrl: string | null
  businessName: string | null
  ownerDisplayName: string | null
}

/**
 * Lee el branding del tenant actual (suscripción del usuario autenticado).
 * Usa `cache` de React para deduplicar entre el layout y la página
 * renderizada en el mismo request.
 *
 * Si no hay tenant o no hay branding configurado, devuelve defaults
 * (paleta monocromática).
 */
export const getBranding = cache(async (): Promise<TenantBranding> => {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return {
      brandColor: "default",
      logoUrl: null,
      businessName: null,
      ownerDisplayName: null,
    }
  }

  // Leemos del profile del user → tenant
  const { data: profile, error: pErr } = await supabase
    .from("profiles")
    .select("tenant_id")
    .eq("user_id", user.id)
    .maybeSingle()

  if (pErr || !profile?.tenant_id) {
    return {
      brandColor: "default",
      logoUrl: null,
      businessName: null,
      ownerDisplayName: null,
    }
  }

  const { data: tenant, error: tErr } = await supabase
    .from("tenants")
    .select("business_name, logo_url, brand_color, owner_display_name")
    .eq("id", profile.tenant_id)
    .maybeSingle()

  if (tErr || !tenant) {
    return {
      brandColor: "default",
      logoUrl: null,
      businessName: null,
      ownerDisplayName: null,
    }
  }

  const rawColor = tenant.brand_color as string | null
  const brandColor: BrandColor = isValidBrandColor(rawColor) ? rawColor : "default"

  return {
    brandColor,
    logoUrl: tenant.logo_url ?? null,
    businessName: tenant.business_name ?? null,
    ownerDisplayName: tenant.owner_display_name ?? null,
  }
})

/** Resuelve el palette de CSS variables para el tenant actual. */
export async function getResolvedPalette(): Promise<ResolvedPalette> {
  const { brandColor } = await getBranding()
  return resolvePalette(brandColor)
}

/** Estilo React para inyectar en <html> o <body>. */
export async function getBrandStyle(): Promise<React.CSSProperties> {
  const palette = await getResolvedPalette()
  return {
    ["--brand-primary" as never]: palette.primary,
    ["--brand-primary-hover" as never]: palette.primaryHover,
    ["--brand-primary-container" as never]: palette.primaryContainer,
    ["--brand-on-primary" as never]: palette.onPrimary,
    ["--brand-on-primary-container" as never]: palette.onPrimaryContainer,
  }
}

export { DEFAULT_PALETTE, resolvePalette }
export type { ResolvedPalette, BrandColor }
