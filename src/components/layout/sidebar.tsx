import Link from "next/link"
import { hasPermission, isAdmin, isOwner } from "@/lib/auth/roles"
import type { ModuleId } from "@/lib/auth/permissions"
import { SidebarNav, type SidebarNavItem } from "@/components/layout/sidebar-nav"

type NavItem = {
  href: string
  label: string
  iconName: SidebarNavItem["iconName"]
  module: ModuleId | null
  /** Si se especifica, solo se muestra cuando el usuario es Owner (o superadmin). */
  ownerOnly?: boolean
}

const baseNavItems: NavItem[] = [
  { href: "/", label: "Inicio", iconName: "layout-dashboard", module: null },
  { href: "/clients", label: "Clientes", iconName: "users", module: "clientes" },
  { href: "/workers", label: "Colaboradores", iconName: "user-cog", module: "workers" },
  { href: "/calendar", label: "Calendario", iconName: "calendar", module: "calendar" },
  { href: "/inventory", label: "Inventario", iconName: "package", module: "inventory" },
  { href: "/services", label: "Servicios", iconName: "sparkles", module: "services" },
  { href: "/invoices", label: "Facturas", iconName: "file-text", module: "invoices" },
  { href: "/finances", label: "Finanzas", iconName: "wallet", module: "finances", ownerOnly: true },
  { href: "/commissions", label: "Comisiones", iconName: "badge-percent", module: "commissions" },
]

const settingsNavItem: NavItem = {
  href: "/settings",
  label: "Configuración",
  iconName: "settings",
  module: null,
}
const adminNavItem: NavItem = {
  href: "/admin/usuarios",
  label: "Admin",
  iconName: "shield-check",
  module: null,
}

export async function Sidebar() {
  const [showAdmin, owner] = await Promise.all([isAdmin(), isOwner()])
  const candidates: NavItem[] = showAdmin
    ? [...baseNavItems, settingsNavItem, adminNavItem]
    : [...baseNavItems, settingsNavItem]

  const visible = await Promise.all(
    candidates.map(async (item) => {
      if (item.ownerOnly && !owner) return null
      if (item.module === null) return item
      return (await hasPermission(item.module)) ? item : null
    }),
  ).then((arr) => arr.filter((i): i is NavItem => i !== null))

  return (
    <aside className="hidden w-64 shrink-0 flex-col border-r border-border bg-sidebar md:flex">
      <div className="flex h-20 flex-col justify-center px-6">
        <Link href="/" aria-label="UstaFlow — Inicio" className="flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-brand-primary text-brand-on-primary text-sm font-bold">
            UF
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-base font-bold tracking-tight text-foreground">UstaFlow</span>
            <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Centro de mando
            </span>
          </span>
        </Link>
      </div>
      <SidebarNav items={visible} />
    </aside>
  )
}
