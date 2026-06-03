import { notFound } from "next/navigation"
import { CalendarCheck, Clock, MapPin } from "lucide-react"

import { Logo } from "@/components/shared/logo"
import { Card, CardContent } from "@/components/ui/card"
import { PublicBookingForm } from "@/components/booking/public-booking-form"
import { createAdminClient } from "@/lib/supabase/admin"

interface PageProps {
  params: Promise<{ token: string }>
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function PublicBookingPage({ params }: PageProps) {
  const { token } = await params

  if (!UUID_RE.test(token)) notFound()

  const admin = createAdminClient()
  const { data: profile, error } = await admin
    .from("profiles")
    .select("user_id, business_name, is_active, membership_end_date")
    .eq("public_booking_token", token)
    .maybeSingle()

  if (error || !profile) notFound()

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const membershipExpired =
    profile.membership_end_date &&
    new Date(profile.membership_end_date) < today

  const businessName = profile.business_name?.trim() || "el negocio"

  return (
    <div className="min-h-screen bg-muted/30">
      {/* Top bar minimalista con logo */}
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <Logo size="sm" />
          <span className="text-xs text-muted-foreground">
            Reserva pública
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-8 sm:py-12">
        {!profile.is_active ? (
          <Card>
            <CardContent className="py-10 text-center">
              <h1 className="text-xl font-semibold">
                {businessName} no está aceptando reservas
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Contacta directamente al negocio para agendar.
              </p>
            </CardContent>
          </Card>
        ) : membershipExpired ? (
          <Card>
            <CardContent className="py-10 text-center">
              <h1 className="text-xl font-semibold">
                Reservas temporalmente no disponibles
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                {businessName} está actualizando su servicio. Vuelve pronto.
              </p>
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Hero */}
            <div className="mb-6 text-center sm:mb-8">
              <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                Agenda tu cita
              </h1>
              <p className="mt-2 text-base text-muted-foreground">
                con <strong className="text-foreground">{businessName}</strong>
              </p>
            </div>

            {/* Mini info */}
            <div className="mb-6 grid gap-2 sm:grid-cols-3 sm:gap-3">
              <div className="flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <span>Elige día y hora</span>
              </div>
              <div className="flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm">
                <CalendarCheck className="h-4 w-4 text-muted-foreground" />
                <span>Confirmación rápida</span>
              </div>
              <div className="flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm">
                <MapPin className="h-4 w-4 text-muted-foreground" />
                <span>Sin compromiso</span>
              </div>
            </div>

            {/* Form */}
            <Card>
              <CardContent className="pt-6">
                <PublicBookingForm token={token} businessName={businessName} />
              </CardContent>
            </Card>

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
