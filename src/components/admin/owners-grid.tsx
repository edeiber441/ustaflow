"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { ArrowRight, Building2, Search, Users } from "lucide-react"

import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { isValidBrandColor, resolvePalette } from "@/lib/branding/colors"
import { membershipStatus } from "@/lib/auth/membership"
import type { AdminTenantSummary } from "@/app/(dashboard)/admin/actions"

interface OwnersGridProps {
  tenants: AdminTenantSummary[]
}

const statusVariant: Record<
  ReturnType<typeof membershipStatus>,
  "default" | "secondary" | "destructive" | "outline"
> = {
  active: "default",
  lifetime: "default",
  expired: "destructive",
  suspended: "destructive",
}

const statusLabel: Record<ReturnType<typeof membershipStatus>, string> = {
  active: "Activa",
  lifetime: "Vitalicia",
  expired: "Vencida",
  suspended: "Suspendida",
}

function formatDate(iso: string | null): string {
  if (!iso) return "—"
  return new Date(iso + (iso.length === 10 ? "T00:00:00" : "")).toLocaleDateString(
    "es-ES",
    { day: "2-digit", month: "short", year: "numeric" },
  )
}

export function OwnersGrid({ tenants }: OwnersGridProps) {
  const [query, setQuery] = useState("")

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return tenants
    return tenants.filter(
      (t) =>
        t.businessName?.toLowerCase().includes(q) ||
        t.ownerEmail.toLowerCase().includes(q) ||
        t.ownerFullName?.toLowerCase().includes(q),
    )
  }, [tenants, query])

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nombre, email del owner…"
            className="pl-9"
          />
        </div>
        <p className="text-xs text-muted-foreground">
          {tenants.length} negocio(s) en total
        </p>
      </div>

      {filtered.length === 0 ? (
        <Card className="border-dashed bg-muted/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Building2 className="h-4 w-4" />
              {tenants.length === 0
                ? "Aún no hay negocios"
                : "Ningún negocio coincide"}
            </CardTitle>
            <CardDescription>
              {tenants.length === 0
                ? "Crea un cliente desde la pestaña 'Usuarios' para empezar."
                : "Prueba otro término de búsqueda."}
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((t) => {
            const palette = resolvePalette(
              isValidBrandColor(t.brandColor) ? t.brandColor : null,
            )
            const status = membershipStatus({
              is_active: t.isActive,
              membership_end_date: t.membershipEndDate,
              membership_start_date: t.createdAt.slice(0, 10),
            })
            return (
              <Card
                key={t.id}
                className="group transition-colors hover:border-foreground/30"
              >
                <CardHeader>
                  <div className="flex items-start gap-3">
                    {t.logoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={t.logoUrl}
                        alt={`Logo ${t.businessName ?? "del negocio"}`}
                        className="h-12 w-12 rounded-md border object-cover"
                      />
                    ) : (
                      <div
                        className="flex h-12 w-12 items-center justify-center rounded-md text-sm font-bold text-white"
                        style={{ backgroundColor: palette.primary }}
                        aria-hidden
                      >
                        {(t.businessName ?? "NF")
                          .split(/\s+/)
                          .map((s) => s[0])
                          .slice(0, 2)
                          .join("")
                          .toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <CardTitle className="truncate text-base">
                        {t.businessName ?? "(sin nombre)"}
                      </CardTitle>
                      <CardDescription className="truncate text-xs">
                        {t.ownerFullName ?? t.ownerEmail}
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={statusVariant[status]}>{statusLabel[status]}</Badge>
                    {t.membershipPeriod ? (
                      <Badge variant="outline" className="text-xs">
                        {t.membershipPeriod}
                      </Badge>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      {t.memberCount} miembro(s)
                    </span>
                    {t.membershipEndDate ? (
                      <span>· vence {formatDate(t.membershipEndDate)}</span>
                    ) : t.membershipPeriod === "Vitalicio" ? (
                      <span>· sin vencimiento</span>
                    ) : null}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full justify-between"
                    asChild
                  >
                    <Link href={`/admin/owners/${t.id}`}>
                      Ver equipo
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
