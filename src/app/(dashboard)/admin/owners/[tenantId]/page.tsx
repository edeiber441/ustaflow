import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft, Building2, Crown, Mail, User as UserIcon, Users } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { AdminLayout } from "@/components/admin/admin-layout"
import { ResetPasswordDialog } from "@/components/admin/reset-password-dialog"
import { EditUserDialog } from "@/components/admin/edit-user-dialog"
import { getTenantDetailAction } from "@/app/(dashboard)/admin/actions"
import {
  isValidBrandColor,
  resolvePalette,
} from "@/lib/branding/colors"
import { membershipStatus } from "@/lib/auth/membership"

interface PageProps {
  params: Promise<{ tenantId: string }>
}

export default async function AdminOwnerDetailPage({ params }: PageProps) {
  const { tenantId } = await params
  const tenant = await getTenantDetailAction(tenantId)
  if (!tenant) notFound()

  const palette = resolvePalette(
    isValidBrandColor(tenant.brandColor) ? tenant.brandColor : null,
  )
  const status = membershipStatus({
    is_active: tenant.isActive,
    membership_end_date: tenant.membershipEndDate,
    membership_start_date: tenant.createdAt.slice(0, 10),
  })

  return (
    <AdminLayout
      title={tenant.businessName ?? "(sin nombre)"}
      description={`Owner: ${tenant.ownerFullName ?? tenant.ownerEmail}`}
      activeTab="owners"
    >
      <Button asChild variant="ghost" size="sm" className="-ml-2 w-fit">
        <Link href="/admin/owners">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Volver a negocios
        </Link>
      </Button>

      {/* Header del negocio */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4">
              {tenant.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={tenant.logoUrl}
                  alt={`Logo ${tenant.businessName ?? ""}`}
                  className="h-16 w-16 rounded-md border object-cover"
                />
              ) : (
                <div
                  className="flex h-16 w-16 items-center justify-center rounded-md text-base font-bold text-white"
                  style={{ backgroundColor: palette.primary }}
                  aria-hidden
                >
                  {(tenant.businessName ?? "NF")
                    .split(/\s+/)
                    .map((s) => s[0])
                    .slice(0, 2)
                    .join("")
                    .toUpperCase()}
                </div>
              )}
              <div>
                <CardTitle className="flex items-center gap-2 text-xl">
                  <Building2 className="h-5 w-5" />
                  {tenant.businessName ?? "(sin nombre)"}
                </CardTitle>
                <CardDescription className="mt-1 flex flex-wrap items-center gap-2">
                  <Badge variant={status === "active" || status === "lifetime" ? "default" : "destructive"}>
                    {status === "active" ? "Activa" : status === "lifetime" ? "Vitalicia" : status === "expired" ? "Vencida" : "Suspendida"}
                  </Badge>
                  {tenant.membershipPeriod ? (
                    <Badge variant="outline">{tenant.membershipPeriod}</Badge>
                  ) : null}
                  <span className="text-xs">
                    · creado {new Date(tenant.createdAt).toLocaleDateString("es-ES")}
                  </span>
                </CardDescription>
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <p className="text-xs text-muted-foreground">Email del owner</p>
              <p className="mt-1 flex items-center gap-1 text-sm font-medium">
                <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                {tenant.ownerEmail}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Miembros</p>
              <p className="mt-1 flex items-center gap-1 text-sm font-medium">
                <Users className="h-3.5 w-3.5 text-muted-foreground" />
                {tenant.members.length}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Color de marca</p>
              <p className="mt-1 flex items-center gap-2 text-sm font-medium">
                <span
                  className="h-4 w-4 rounded-md border"
                  style={{ backgroundColor: palette.primary }}
                  aria-hidden
                />
                {tenant.brandColor ?? "default"}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Equipo */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
            <Users className="h-4 w-4" />
            Equipo ({tenant.members.length})
          </h2>
        </div>
        <Card>
          <CardContent className="divide-y p-0">
            {tenant.members.map((m) => {
              const isOwner = m.userId === tenant.ownerUserId
              return (
                <div
                  key={m.id}
                  className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
                      style={{
                        backgroundColor: isOwner ? palette.primary : "var(--muted)",
                        color: isOwner ? "white" : "var(--muted-foreground)",
                      }}
                      aria-hidden
                    >
                      {m.fullName
                        .split(/\s+/)
                        .map((s) => s[0])
                        .slice(0, 2)
                        .join("")
                        .toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-medium text-foreground">
                          {m.fullName}
                        </p>
                        {isOwner ? (
                          <Badge variant="default" className="gap-1 text-[10px]">
                            <Crown className="h-3 w-3" />
                            Owner
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="gap-1 text-[10px]">
                            <UserIcon className="h-3 w-3" />
                            Worker
                          </Badge>
                        )}
                        {!m.isActive ? (
                          <Badge variant="destructive" className="text-[10px]">
                            Suspendido
                          </Badge>
                        ) : null}
                      </div>
                      {m.email ? (
                        <p className="truncate text-xs text-muted-foreground">
                          {m.email}
                        </p>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 sm:justify-end">
                    <EditUserDialog
                      user={{
                        id: m.id,
                        email: m.email ?? "(sin email)",
                        fullName: m.fullName,
                        role: m.role,
                        tenantId: tenant.id,
                        businessName: tenant.businessName,
                        isAdmin: false,
                        isActive: m.isActive,
                        membershipStartDate: null,
                        membershipEndDate: null,
                        membershipPeriod: null,
                        notes: null,
                        createdAt: tenant.createdAt,
                        lastSignInAt: m.lastSignInAt,
                      }}
                    />
                    {m.email ? (
                      <ResetPasswordDialog
                        user={{
                          id: m.id,
                          email: m.email,
                          fullName: m.fullName,
                          role: m.role,
                          tenantId: tenant.id,
                          businessName: tenant.businessName,
                          isAdmin: false,
                          isActive: m.isActive,
                          membershipStartDate: null,
                          membershipEndDate: null,
                          membershipPeriod: null,
                          notes: null,
                          createdAt: tenant.createdAt,
                          lastSignInAt: m.lastSignInAt,
                        }}
                      />
                    ) : null}
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  )
}
