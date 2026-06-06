import "server-only"
import { cache } from "react"
import { createClient } from "@/lib/supabase/server"
import { getCurrentTenantId } from "@/lib/supabase/user"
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
  /** Tipo de documento del dueño/representante legal (migración 022). */
  ownerDocumentType: string | null
  /** Número del documento del dueño/representante legal (migración 022). */
  ownerDocumentNumber: string | null
  /** WhatsApp del Owner en formato internacional SIN "+" (migración 024).
   *  Lo usa la campanita para abrir wa.me/{n}?text=... cuando un cliente
   *  agenda una cita. Si es null, el botón "Enviar por WhatsApp" se oculta. */
  whatsappNumber: string | null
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
      ownerDocumentType: null,
      ownerDocumentNumber: null,
      whatsappNumber: null,
    }
  }

  // Resuelve el tenant con fallback a tenants.owner_id (ver getCurrentTenantId)
  const tenantId = await getCurrentTenantId()
  if (!tenantId) {
    return {
      brandColor: "default",
      logoUrl: null,
      businessName: null,
      ownerDisplayName: null,
      ownerDocumentType: null,
      ownerDocumentNumber: null,
      whatsappNumber: null,
    }
  }

  const { data: tenant, error: tErr } = await supabase
    .from("tenants")
    .select(
      "business_name, logo_url, brand_color, owner_display_name, owner_document_type, owner_document_number, whatsapp_number",
    )
    .eq("id", tenantId)
    .maybeSingle()

  if (tErr || !tenant) {
    return {
      brandColor: "default",
      logoUrl: null,
      businessName: null,
      ownerDisplayName: null,
      ownerDocumentType: null,
      ownerDocumentNumber: null,
      whatsappNumber: null,
    }
  }

  const rawColor = tenant.brand_color as string | null
  const brandColor: BrandColor = isValidBrandColor(rawColor) ? rawColor : "default"

  return {
    brandColor,
    logoUrl: tenant.logo_url ?? null,
    businessName: tenant.business_name ?? null,
    ownerDisplayName: tenant.owner_display_name ?? null,
    ownerDocumentType: tenant.owner_document_type ?? null,
    ownerDocumentNumber: tenant.owner_document_number ?? null,
    whatsappNumber: tenant.whatsapp_number ?? null,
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
