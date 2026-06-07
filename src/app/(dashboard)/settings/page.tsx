import { headers } from "next/headers"

import { getCurrentUser } from "@/lib/supabase/user"
import { getSession } from "@/lib/auth/roles"
import { getCurrentTenant } from "@/lib/auth/membership-server"
import { getBranding } from "@/lib/branding/server"
import { ChangePasswordForm } from "@/components/settings/change-password-form"
import { BookingSettingsForm } from "@/components/settings/booking-settings-form"
import { BrandingForm } from "@/components/settings/branding-form"
import { CatalogSettingsForm } from "@/components/settings/catalog-settings-form"
import { DisplayNameForm } from "@/components/settings/display-name-form"
import { FactusSettingsForm } from "@/components/settings/factus-settings-form"
import { MyBookingLinkCard } from "@/components/settings/my-booking-link-card"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"

export const metadata = {
  title: "Configuración",
}

export default async function SettingsPage() {
  const [user, session, tenant, branding] = await Promise.all([
    getCurrentUser(),
    getSession(),
    getCurrentTenant(),
    getBranding(),
  ])

  const isSuper = session?.isSuperAdmin === true
  const isOwner = session?.role === "owner" || isSuper
  const canManageBooking = isSuper || session?.role === "owner"

  // Para el greeting del colaborador
  const supabase = await createClient()
  const [myProfileResult, factusStateResult, bookingTokenResult, catalogStateResult] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("full_name")
        .eq("user_id", user?.id ?? "")
        .maybeSingle(),
      // Leemos sólo flags, no las credenciales mismas.
      isOwner && tenant
        ? supabase
            .from("tenants")
            .select(
              "factus_username, factus_password, factus_client_id, factus_client_secret, factus_numbering_range_id"
            )
            .eq("id", tenant.id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      // Booking token (el mismo que el action usa, leído server-side para
      // evitar un roundtrip cliente). Admin client bypasea RLS por si el
      // profile.tenant_id aún no está sincronizado (post-fix 025).
      isOwner && tenant
        ? createAdminClient()
            .from("tenants")
            .select("public_booking_token, allow_double_booking")
            .eq("id", tenant.id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      // Catálogo público (migración 028): sólo el flag, no secretos.
      isOwner && tenant
        ? supabase
            .from("tenants")
            .select("catalogo_publico")
            .eq("id", tenant.id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ])

  const myDisplayName =
    myProfileResult.data?.full_name?.trim() ||
    (user?.email ? user.email.split("@")[0] : "")

  const factusState = factusStateResult.data as
    | {
        factus_username?: string | null
        factus_password?: string | null
        factus_client_id?: string | null
        factus_client_secret?: string | null
        factus_numbering_range_id?: number | null
      }
    | null
  const hasFactusCreds = Boolean(
    factusState?.factus_username &&
      factusState?.factus_password &&
      factusState?.factus_client_id &&
      factusState?.factus_client_secret
  )

  const bookingToken = bookingTokenResult.data?.public_booking_token ?? null
  const allowDoubleBooking = bookingTokenResult.data?.allow_double_booking ?? false
  const catalogoPublico = catalogStateResult.data?.catalogo_publico ?? false

  // Construye la URL absoluta del booking link usando el host del request.
  const h = await headers()
  const host = h.get("x-forwarded-host") ?? h.get("host")
  const proto = h.get("x-forwarded-proto") ?? "http"
  const origin = host ? `${proto}://${host}` : ""
  const bookingUrl = bookingToken ? `${origin}/reservar/${bookingToken}` : ""
  // FIX: preferimos el slug legible (migración 028) y caemos al UUID si
  // la columna aún no fue poblada (caso pre-migración). El catálogo
  // público funciona con ambos.
  const catalogoSegment =
    tenant?.catalogo_slug?.trim() || tenant?.id || ""
  const catalogoUrl = catalogoSegment ? `${origin}/catalogo/${catalogoSegment}` : ""

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Configuración</h1>
        <p className="text-sm text-muted-foreground">
          Gestiona tu cuenta y preferencias.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Cuenta</CardTitle>
          <CardDescription>
            Sesión iniciada como{" "}
            <span className="font-medium text-foreground">
              {user?.email ?? "(sin email)"}
            </span>
            {session ? (
              <>
                {" · "}Rol:{" "}
                <span className="font-medium text-foreground">
                  {session.role}
                </span>
              </>
            ) : null}
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          {user?.email ? (
            <div className="space-y-4">
              <DisplayNameForm defaultName={myDisplayName} />
            </div>
          ) : null}
        </CardContent>
      </Card>

      {user?.email ? (
        <Card>
          <CardHeader>
            <CardTitle>Seguridad</CardTitle>
            <CardDescription>
              Cambia tu contraseña. Si tu cuenta fue creada con una contraseña
              aleatoria, te recomendamos cambiarla ahora.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ChangePasswordForm />
          </CardContent>
        </Card>
      ) : null}

      {/* Branding — sólo Owner / SuperAdmin */}
      {isOwner ? (
        <Card>
          <CardHeader>
            <CardTitle>Identidad del negocio</CardTitle>
            <CardDescription>
              Personaliza cómo se ve UstaFlow para ti, tus colaboradores y tus
              clientes. Estos cambios se aplican a todo tu equipo.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <BrandingForm
              businessName={branding.businessName}
              ownerDisplayName={branding.ownerDisplayName}
              brandColor={branding.brandColor}
              logoUrl={branding.logoUrl}
              ownerDocumentType={branding.ownerDocumentType}
              ownerDocumentNumber={branding.ownerDocumentNumber}
              whatsappNumber={branding.whatsappNumber}
            />
          </CardContent>
        </Card>
      ) : null}

      {/* Reservas — sólo Owner / SuperAdmin */}
      {canManageBooking ? (
        <Card>
          <CardHeader>
            <CardTitle>Reservas</CardTitle>
            <CardDescription>
              Comparte tu link público con tus clientes para que agenden citas
              sin necesidad de crear cuenta.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <MyBookingLinkCard
              initialToken={bookingToken}
              initialUrl={bookingUrl}
            />
            <div className="border-t border-border pt-6">
              <BookingSettingsForm
                allowDoubleBooking={allowDoubleBooking}
              />
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Catálogo Virtual — sólo Owner / SuperAdmin (migración 028) */}
      {isOwner && tenant ? (
        <Card>
          <CardHeader>
            <CardTitle>Catálogo Virtual</CardTitle>
            <CardDescription>
              Comparte tu catálogo de productos con un enlace público. Los
              clientes podrán pedirte por WhatsApp con un mensaje
              pre-armado. Tú controlas cuándo se muestra.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <CatalogSettingsForm
              initialEnabled={catalogoPublico}
              catalogoUrl={catalogoUrl}
              businessName={tenant.business_name ?? null}
            />
          </CardContent>
        </Card>
      ) : null}

      {/* Facturación Electrónica DIAN — sólo Owner / SuperAdmin */}
      {isOwner ? (
        <Card>
          <CardHeader>
            <CardTitle>Facturación Electrónica (Factus)</CardTitle>
            <CardDescription>
              Conecta tu cuenta de Factus (proveedor tecnológico) para emitir
              facturas electrónicas válidas ante la DIAN. Factus usa OAuth2, así
              que renovaremos el token automáticamente en cada emisión. Las
              credenciales se guardan cifradas y solo las puede ver el
              propietario del negocio.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FactusSettingsForm
              hasSavedCreds={hasFactusCreds}
              numberingRangeId={factusState?.factus_numbering_range_id ?? null}
            />
          </CardContent>
        </Card>
      ) : null}
    </div>
  )
}
