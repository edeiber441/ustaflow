import "server-only"
import { hasPermission, isAdmin, isOwner } from "@/lib/auth/roles"
import type { ModuleId } from "@/lib/auth/permissions"

export type NavItem = {
  href: string
  label: string
  iconName:
    | "layout-dashboard"
    | "users"
    | "user-cog"
    | "calendar"
    | "package"
    | "sparkles"
    | "file-text"
    | "wallet"
    | "badge-percent"
    | "settings"
    | "shield-check"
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

/**
 * Devuelve los items de navegación visibles para el usuario actual.
 * Aplica filtros de Owner (sólo owner ve "Finanzas" y "Admin") y de
 * permisos por módulo.
 *
 * Reutilizado por:
 *  - <Sidebar />        → render desktop (oculto en móvil)
 *  - <MobileSidebar />   → drawer lateral en móvil (<md)
 */
export async function getVisibleNavItems(): Promise<NavItem[]> {
  const [showAdmin, owner] = await Promise.all([isAdmin(), isOwner()])
  const candidates: NavItem[] = showAdmin
    ? [...baseNavItems, settingsNavItem, adminNavItem]
    : [...baseNavItems, settingsNavItem]

  const filtered = await Promise.all(
    candidates.map(async (item) => {
      if (item.ownerOnly && !owner) return null
      if (item.module === null) return item
      return (await hasPermission(item.module)) ? item : null
    })
  )

  return filtered.filter((i): i is NavItem => i !== null)
}
