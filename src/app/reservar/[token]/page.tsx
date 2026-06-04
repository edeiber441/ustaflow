import { notFound } from "next/navigation"
import { CalendarCheck, Clock, MapPin } from "lucide-react"

import { PublicBookingForm } from "@/components/booking/public-booking-form"
import { createAdminClient } from "@/lib/supabase/admin"
import {
  isValidBrandColor,
  resolvePalette,
  themeStyle,
} from "@/lib/branding/colors"

interface PageProps {
  params: Promise<{ token: string }>
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function PublicBookingPage({ params }: PageProps) {
  const { token } = await params

  if (!UUID_RE.test(token)) notFound()

  const admin = createAdminClient()

  // Tenant + estado del negocio
  const { data: business, error: bErr } = await admin.rpc(
    "get_business_by_booking_token",
    { p_token: token },
  )
  const row = Array.isArray(business) ? business[0] : business
  if (bErr || !row) notFound()

  const tenantId = row.tenant_id as string
  const businessName =
    (row.business_name as string | null)?.trim() || "el negocio"
  const isActive = row.is_active as boolean
  const membershipEndDate = row.membership_end_date as string | null
  const logoUrl = (row.logo_url as string | null) ?? null
  const brandColorRaw = (row.brand_color as string | null) ?? null
  const brandColor = isValidBrandColor(brandColorRaw) ? brandColorRaw : "default"
  const palette = resolvePalette(brandColor)
  const membershipExpired =
    !!membershipEndDate &&
    new Date(membershipEndDate) <
      new Date(new Date().toDateString())

  // Servicios y colaboradores activos (para los selects del form)
  const [{ data: servicios }, { data: trabajadores }] = await Promise.all([
    admin
      .from("servicios")
      .select("id, nombre, duracion_min, precio")
      .eq("tenant_id", tenantId)
      .eq("activo", true)
      .order("nombre", { ascending: true }),
    admin
      .from("trabajadores")
      .select("id, nombre")
      .eq("tenant_id", tenantId)
      .eq("activo", true)
      .order("nombre", { ascending: true }),
  ])

  // Aplica el branding del tenant al contenedor <main>: los tokens
  // `--brand-primary` etc. son consumidos por el form de reserva.

  return (
    <div className="min-h-screen bg-muted/30" style={themeStyle(palette)}>
      {/* Top bar con logo del negocio */}
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoUrl}
                alt={businessName}
                className="h-8 w-8 rounded-md border border-border object-contain"
              />
            ) : (
              <span
                className="flex h-8 w-8 items-center justify-center rounded-md bg-brand-primary text-brand-on-primary text-sm font-bold"
                aria-hidden
              >
                {businessName.charAt(0).toUpperCase()}
              </span>
            )}
            <span className="text-base font-bold tracking-tight text-foreground">
              {businessName}
            </span>
          </div>
          <span className="text-xs text-muted-foreground">Reserva pública</span>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-8 sm:py-12">
        {!isActive ? (
          <div className="rounded-lg border border-border bg-card p-6 text-center">
            <h1 className="text-xl font-semibold">
              {businessName} no está aceptando reservas
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Contacta directamente al negocio para agendar.
            </p>
          </div>
        ) : membershipExpired ? (
          <div className="rounded-lg border border-border bg-card p-6 text-center">
            <h1 className="text-xl font-semibold">
              Reservas temporalmente no disponibles
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {businessName} está actualizando su servicio. Vuelve pronto.
            </p>
          </div>
        ) : (servicios ?? []).length === 0 || (trabajadores ?? []).length === 0 ? (
          <div className="rounded-lg border border-border bg-card p-6 text-center">
            <h1 className="text-xl font-semibold">
              Aún no es posible reservar en línea
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {businessName} aún no ha configurado los servicios o
              colaboradores disponibles para reservar. Por favor contacta
              directamente al negocio para agendar tu cita.
            </p>
          </div>
        ) : (
          <>
            {/* Hero */}
            <div className="mb-6 text-center sm:mb-8">
              <h1 className="font-headline-lg text-3xl font-medium leading-tight tracking-tight text-foreground">
                Agenda tu cita
              </h1>
              <p className="mt-2 font-body-lg text-muted-foreground">
                con <strong className="text-foreground">{businessName}</strong>
              </p>
            </div>

            {/* Mini info */}
            <div className="mb-6 grid gap-2 sm:grid-cols-3 sm:gap-3">
              <div className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <span>Elige día y hora</span>
              </div>
              <div className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm">
                <CalendarCheck className="h-4 w-4 text-muted-foreground" />
                <span>Confirmación rápida</span>
              </div>
              <div className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm">
                <MapPin className="h-4 w-4 text-muted-foreground" />
                <span>Sin compromiso</span>
              </div>
            </div>

            {/* Form */}
            <div className="rounded-lg border border-border bg-card p-6">
              <PublicBookingForm
                token={token}
                businessName={businessName}
                servicios={(servicios ?? []).map((s) => ({
                  id: s.id,
                  nombre: s.nombre,
                  duracion_min: s.duracion_min,
                  precio: s.precio,
                }))}
                trabajadores={(trabajadores ?? []).map((t) => ({
                  id: t.id,
                  nombre: t.nombre,
                }))}
              />
            </div>

            <p className="mt-6 text-center text-xs text-muted-foreground">
              Tus datos solo se usan para gestionar esta cita.
            </p>
          </>
        )}
      </main>
    </div>
  )
}

export const metadata = {
  title: "Reservar cita · UstaFlow",
  robots: { index: false, follow: false },
}
