import { getCurrentUser } from "@/lib/supabase/user"
import { getSession } from "@/lib/auth/roles"
import { getCurrentTenant } from "@/lib/auth/membership-server"
import { getBranding } from "@/lib/branding/server"
import { ChangePasswordForm } from "@/components/settings/change-password-form"
import { BookingSettingsForm } from "@/components/settings/booking-settings-form"
import { BrandingForm } from "@/components/settings/branding-form"
import { DisplayNameForm } from "@/components/settings/display-name-form"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { createClient } from "@/lib/supabase/server"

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
  const { data: myProfile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("user_id", user?.id ?? "")
    .maybeSingle()

  const myDisplayName =
    myProfile?.full_name?.trim() ||
    (user?.email ? user.email.split("@")[0] : "")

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
          Si tu cuenta fue creada por un administrador con una contraseña
          aleatoria, te recomendamos cambiarla ahora.
        </CardContent>
      </Card>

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
            />
          </CardContent>
        </Card>
      ) : null}

      {/* Nombre del colaborador (cualquier rol) */}
      {!isOwner ? (
        <Card>
          <CardHeader>
            <CardTitle>Tu nombre</CardTitle>
            <CardDescription>
              Cómo quieres que te salude el panel. El nombre y la apariencia
              del negocio los configura el dueño.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DisplayNameForm defaultName={myDisplayName} />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Cambiar contraseña</CardTitle>
          <CardDescription>
            Ingresa tu contraseña actual y la nueva contraseña (mínimo 8
            caracteres).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChangePasswordForm />
        </CardContent>
      </Card>

      {canManageBooking ? (
        <Card>
          <CardHeader>
            <CardTitle>Reservas</CardTitle>
            <CardDescription>
              Define cómo se gestionan los conflictos de horario en tu
              agenda.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {tenant ? (
              <BookingSettingsForm
                allowDoubleBooking={tenant.allow_double_booking}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                No se pudo cargar la configuración del negocio.
              </p>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  )
}
