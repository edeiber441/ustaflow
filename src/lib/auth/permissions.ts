import type { ModulePermissions } from "@/types/database"

/**
 * Lista canónica de módulos del sistema. Los string IDs deben coincidir con
 * los permisos almacenados en profiles.module_permissions y con los chequeos
 * de RLS de la DB (auth_can('<modulo>')).
 */
export const MODULES = [
  "clientes",
  "calendar",
  "finances",
  "invoices",
  "inventory",
  "services",
  "workers",
  "commissions",
] as const

export type ModuleId = (typeof MODULES)[number]

export const MODULE_LABELS: Record<ModuleId, string> = {
  clientes: "Clientes",
  calendar: "Calendario / Citas",
  finances: "Finanzas",
  invoices: "Facturación",
  inventory: "Inventario",
  services: "Servicios",
  workers: "Colaboradores",
  commissions: "Comisiones",
}

export const ALL_PERMISSIONS_TRUE: Required<ModulePermissions> = {
  clientes: true,
  calendar: true,
  finances: true,
  invoices: true,
  inventory: true,
  services: true,
  workers: true,
  commissions: true,
}

export const NO_PERMISSIONS: Required<ModulePermissions> = {
  clientes: false,
  calendar: false,
  finances: false,
  invoices: false,
  inventory: false,
  services: false,
  workers: false,
  commissions: false,
}

/**
 * Comprueba si un mapa de permisos autoriza un módulo.
 * Defiende contra `null`/`undefined`/parciales: si la key no está presente,
 * se considera `false` (fail-closed).
 */
export function can(
  permissions: ModulePermissions | null | undefined,
  module: ModuleId
): boolean {
  if (!permissions) return false
  return permissions[module] === true
}

/**
 * Normaliza un jsonb potencialmente parcial/null a un objeto completo.
 * Útil antes de persistir o para garantizar una forma estable.
 */
export function normalizePermissions(
  raw: ModulePermissions | null | undefined
): Required<ModulePermissions> {
  const merged = { ...NO_PERMISSIONS, ...(raw ?? {}) }
  for (const m of MODULES) {
    merged[m] = merged[m] === true
  }
  return merged
}
