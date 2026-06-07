import Link from "next/link"
import {
  ArrowRight,
  BadgePercent,
  Calendar,
  FileText,
  Package,
  Settings as SettingsIcon,
  Sparkles,
  UserCog,
  Users,
  Wallet,
} from "lucide-react"
import { addDays, isSameDay, startOfWeek } from "date-fns"

import { getGreeting } from "@/lib/greeting"
import { getGreetingName } from "@/lib/branding/greeting"
import { getSession, can } from "@/lib/auth/roles"
import type { ModuleId } from "@/lib/auth/permissions"
import { createClient } from "@/lib/supabase/server"
import { Button } from "@/components/ui/button"
import { Download } from "lucide-react"
import type { LucideIcon } from "lucide-react"

type ModuleCard = {
  title: string
  description: string
  href: string
  icon: LucideIcon
  module: ModuleId | null
}

const moduleCards: ModuleCard[] = [
  {
    title: "Clientes",
    description: "Gestiona tu cartera de clientes y exporta datos.",
    href: "/clients",
    icon: Users,
    module: "clientes",
  },
  {
    title: "Calendario",
    description: "Visualiza tus citas en vistas de semana, mes o agenda.",
    href: "/calendar",
    icon: Calendar,
    module: "calendar",
  },
  {
    title: "Servicios",
    description: "Define los servicios que ofreces y sus duraciones.",
    href: "/services",
    icon: Sparkles,
    module: "services",
  },
  {
    title: "Inventario",
    description: "Controla tu stock de productos y SKU.",
    href: "/inventory",
    icon: Package,
    module: "inventory",
  },
  {
    title: "Colaboradores",
    description: "Gestiona tu equipo y sus comisiones.",
    href: "/workers",
    icon: UserCog,
    module: "workers",
  },
  {
    title: "Finanzas",
    description: "Registra ingresos y gastos de tu negocio.",
    href: "/finances",
    icon: Wallet,
    module: "finances",
  },
  {
    title: "Facturas",
    description: "Genera facturas básicas en segundos.",
    href: "/invoices",
    icon: FileText,
    module: "invoices",
  },
  {
    title: "Comisiones",
    description: "Comisiones generadas por colaborador y periodo.",
    href: "/commissions",
    icon: BadgePercent,
    module: "commissions",
  },
  {
    title: "Configuración",
    description: "Identidad del negocio, equipo, integraciones y membresía.",
    href: "/settings",
    icon: SettingsIcon,
    module: null,
  },
]

const LOW_STOCK_THRESHOLD = 5

export default async function DashboardHomePage() {
  const session = await getSession()
  const name = await getGreetingName()

  const tenantId = session?.tenantId ?? null
  const isSuper = session?.isSuperAdmin === true
  const isOwner = session?.role === "owner"
  const perms = session?.permissions

  const canSee = (module: ModuleId): boolean =>
    isSuper || (perms ? can(perms, module) : false)

  const canSeeClientes = canSee("clientes")
  const canSeeCalendar = canSee("calendar")
  const canSeeInventory = canSee("inventory")
  const canSeeWorkers = canSee("workers")
  const canSeeServices = canSee("services")

  const supabase = tenantId ? await createClient() : null

  const now = new Date()
  const weekStart = startOfWeek(now, { weekStartsOn: 1 })
  const weekEnd = addDays(weekStart, 7)

  const citasResult =
    supabase && canSeeCalendar
      ? await supabase
          .from("citas")
          .select("fecha_hora_inicio", { count: "exact", head: false })
          .gte("fecha_hora_inicio", weekStart.toISOString())
          .lt("fecha_hora_inicio", weekEnd.toISOString())
      : Promise.resolve({ data: null, count: 0, error: null })

  const [
    clientesCount,
    productosResult,
    trabajadoresCount,
    serviciosCount,
    citas,
  ] = await Promise.all([
    canSeeClientes && supabase
      ? supabase
          .from("clientes")
          .select("*", { count: "exact", head: true })
      : Promise.resolve({ count: 0, error: null }),
    canSeeInventory && supabase
      ? supabase
          .from("productos")
          .select("stock, activo", { count: "exact", head: false })
          .eq("activo", true)
      : Promise.resolve({ data: null, count: 0, error: null }),
    canSeeWorkers && supabase
      ? supabase
          .from("trabajadores")
          .select("*", { count: "exact", head: true })
          .eq("activo", true)
      : Promise.resolve({ count: 0, error: null }),
    canSeeServices && supabase
      ? supabase
          .from("servicios")
          .select("*", { count: "exact", head: true })
          .eq("activo", true)
      : Promise.resolve({ count: 0, error: null }),
    citasResult,
  ])

  const totalClientes = clientesCount.count ?? 0
  const citasList = citas.data ?? []
  const citasHoy = citasList.filter((c) =>
    isSameDay(new Date(c.fecha_hora_inicio), now),
  ).length
  const citasSemana = citasList.length

  const productosList = productosResult.data ?? []
  const stockBajo = productosList.filter(
    (p) => p.stock <= LOW_STOCK_THRESHOLD,
  ).length

  const colaboradoresActivos = trabajadoresCount.count ?? 0
  const serviciosActivos = serviciosCount.count ?? 0

  const visibleModules = isSuper || isOwner
    ? moduleCards
    : perms
      ? moduleCards.filter((m) => m.module === null || can(perms, m.module))
      : []

  return (
    <div className="space-y-12">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="font-display-lg text-display-lg text-foreground tracking-tight">
          {getGreeting()}
          {name ? (
            <>
              {", "}
              <span className="text-brand-primary">{name}</span>
            </>
          ) : null}
        </h1>
        <Button asChild variant="outline" size="xl">
          <a href="/api/export/all" download>
            <Download className="h-4 w-4" />
            Exportar todo (XLSX)
          </a>
        </Button>
      </div>

      <section className="space-y-4">
        <h2 className="text-label-sm uppercase tracking-widest text-muted-foreground font-label-sm">
          Resumen
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Clientes"
            value={canSeeClientes ? totalClientes : null}
            href="/clients"
            visible={canSeeClientes}
          />
          <StatCard
            label="Citas hoy"
            value={canSeeCalendar ? citasHoy : null}
            sub={canSeeCalendar ? `${citasSemana} esta semana` : undefined}
            href="/calendar"
            visible={canSeeCalendar}
          />
          <StatCard
            label="Stock bajo"
            value={canSeeInventory ? stockBajo : null}
            sub={
              canSeeInventory
                ? stockBajo > 0
                  ? `≤ ${LOW_STOCK_THRESHOLD} unidades`
                  : "Todo en orden"
                : undefined
            }
            href="/inventory"
            visible={canSeeInventory}
            highlight={canSeeInventory && stockBajo > 0}
          />
          <StatCard
            label="Equipo"
            value={canSeeWorkers ? colaboradoresActivos : null}
            sub={
              canSeeWorkers
                ? `${serviciosActivos} servicio${serviciosActivos === 1 ? "" : "s"} activo${serviciosActivos === 1 ? "" : "s"}`
                : undefined
            }
            href="/workers"
            visible={canSeeWorkers}
          />
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-label-sm uppercase tracking-widest text-muted-foreground font-label-sm">
          Módulos
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {visibleModules.map((module) => {
            const Icon = module.icon
            return (
              <Link
                key={module.href}
                href={module.href}
                className="group flex items-start gap-4 rounded-lg border border-border bg-card p-6 transition-colors hover:border-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-brand-primary-container text-brand-on-primary-container">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="flex-1 space-y-1">
                  <p className="font-label-md text-foreground">{module.title}</p>
                  <p className="font-body-md text-muted-foreground">
                    {module.description}
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 text-muted-foreground transition-colors group-hover:text-brand-primary" />
              </Link>
            )
          })}
        </div>
      </section>
    </div>
  )
}

interface StatCardProps {
  label: string
  value: number | null
  sub?: string
  href: string
  visible: boolean
  highlight?: boolean
}

function StatCard({ label, value, sub, href, visible, highlight }: StatCardProps) {
  if (!visible) return null
  return (
    <Link
      href={href}
      className="group relative flex flex-col gap-2 overflow-hidden rounded-lg border border-border bg-card p-6 transition-colors hover:border-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
    >
      <span
        aria-hidden
        className="absolute inset-x-0 top-0 h-1 bg-brand-primary opacity-60 transition-opacity group-hover:opacity-100"
      />
      <p className="text-label-sm uppercase tracking-widest text-muted-foreground font-label-sm">
        {label}
      </p>
      <div className="flex items-end justify-between">
        <p
          className={
            "font-display-lg text-display-lg text-foreground leading-none " +
            (highlight ? "text-amber-600" : "")
          }
        >
          {value ?? 0}
        </p>
        {sub ? (
          <span className="text-label-sm text-muted-foreground font-label-sm pb-1.5">
            {sub}
          </span>
        ) : null}
      </div>
    </Link>
  )
}
