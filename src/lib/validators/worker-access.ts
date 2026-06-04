import { z } from "zod"
import { MODULES } from "@/lib/auth/permissions"

/**
 * Permisos por módulo para un Worker. El owner decide qué módulos puede
 * ver/editar cada trabajador. Los campos se envían como JSON en el FormData
 * (un solo campo oculto) para no inflar el form con 8 checkboxes en FormData.
 */
export const workerPermissionsSchema = z.object(
  Object.fromEntries(
    MODULES.map((m) => [m, z.boolean()]),
  ) as Record<(typeof MODULES)[number], z.ZodBoolean>,
)
export type WorkerPermissions = z.infer<typeof workerPermissionsSchema>

/** Defaults razonables: módulos operativos ON; workers/commissions/finances OFF. */
export const DEFAULT_WORKER_PERMISSIONS: WorkerPermissions = {
  clientes: true,
  calendar: true,
  finances: false,
  invoices: true,
  inventory: true,
  services: true,
  workers: false,
  commissions: false,
}

export const workerPermissionsJsonSchema = z.string().refine(
  (s) => {
    try {
      const obj = JSON.parse(s)
      const result = workerPermissionsSchema.safeParse(obj)
      return result.success
    } catch {
      return false
    }
  },
  { message: "Permisos inválidos" },
)
