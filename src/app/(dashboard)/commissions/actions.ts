"use server"

import { createClient } from "@/lib/supabase/server"
import { getSession, requirePermission } from "@/lib/auth/roles"
import type { ComisionRow } from "@/types/database"

export type ComisionByTrabajador = {
  trabajadorId: string
  trabajador: string
  comisionPctServicio: number
  comisionPctProducto: number
  servicios: number
  productos: number
  base: number
  comision: number
}

export type ComisionesSummary = {
  /** Modo de la vista: owner ve TODO, worker solo lo SUYO. */
  scope: "all" | "self"
  /** Nombre del colaborador cuando scope=self (para títulos). */
  selfTrabajadorNombre?: string
  totalBase: number
  totalComision: number
  totalServicios: number
  totalProductos: number
  rows: ComisionRow[]
  byTrabajador: ComisionByTrabajador[]
}

function emptySummary(scope: "all" | "self", selfNombre?: string): ComisionesSummary {
  return {
    scope,
    selfTrabajadorNombre: selfNombre,
    totalBase: 0,
    totalComision: 0,
    totalServicios: 0,
    totalProductos: 0,
    rows: [],
    byTrabajador: [],
  }
}

/**
 * Devuelve las líneas de comisión del tenant en un rango [from, to).
 * - Owner / SuperAdmin: ve las comisiones de todos los colaboradores.
 * - Worker: ve únicamente las líneas donde él es el `trabajador_id`.
 *   Si el Worker no está vinculado a un `trabajadores.user_id`, ve [].
 */
export async function listComisionesAction(
  fromISO: string,
  toISO: string
): Promise<ComisionesSummary> {
  const session = await requirePermission("commissions")
  const tenantId = session.tenantId
  if (!tenantId) return emptySummary("all")

  const supabase = await createClient()

  // Si es Worker, determinamos su `trabajador_id` y filtramos en server.
  let scope: "all" | "self" = "all"
  let selfTrabajadorId: string | null = null
  let selfNombre: string | undefined

  if (!session.isSuperAdmin && session.role === "worker") {
    scope = "self"
    const { data: yo } = await supabase
      .from("trabajadores")
      .select("id, nombre")
      .eq("user_id", session.userId)
      .maybeSingle()
    if (!yo) {
      // No está vinculado a ningún colaborador: no ve nada
      return emptySummary("self")
    }
    selfTrabajadorId = yo.id as string
    selfNombre = (yo.nombre as string | null) ?? undefined
  }

  let query = supabase
    .from("v_comisiones")
    .select("*")
    .eq("tenant_id", tenantId)
    .gte("fecha", fromISO)
    .lt("fecha", toISO)
    .order("fecha", { ascending: false })

  if (scope === "self" && selfTrabajadorId) {
    query = query.eq("trabajador_id", selfTrabajadorId)
  }

  const { data, error } = await query
  if (error) {
    console.error("listComisionesAction:", error)
    return emptySummary(scope, selfNombre)
  }

  const rows = (data ?? []) as ComisionRow[]

  // Agrupar por trabajador (para owner; en worker solo habrá uno)
  const byId = new Map<string, ComisionByTrabajador>()
  for (const r of rows) {
    const cur =
      byId.get(r.trabajador_id) ?? {
        trabajadorId: r.trabajador_id,
        trabajador: r.trabajador,
        comisionPctServicio: Number(r.comision_pct_servicio ?? 0),
        comisionPctProducto: Number(r.comision_pct_producto ?? 0),
        servicios: 0,
        productos: 0,
        base: 0,
        comision: 0,
      }
    if (r.linea_tipo === "servicio") cur.servicios += 1
    if (r.linea_tipo === "producto") cur.productos += 1
    cur.base += Number(r.monto_servicio ?? 0)
    cur.comision += Number(r.comision ?? 0)
    byId.set(r.trabajador_id, cur)
  }
  const byTrabajador = Array.from(byId.values()).sort(
    (a, b) => b.comision - a.comision
  )

  const totalBase = rows.reduce(
    (acc, r) => acc + Number(r.monto_servicio ?? 0),
    0
  )
  const totalComision = rows.reduce(
    (acc, r) => acc + Number(r.comision ?? 0),
    0
  )
  const totalServicios = rows.filter((r) => r.linea_tipo === "servicio").length
  const totalProductos = rows.filter((r) => r.linea_tipo === "producto").length

  return {
    scope,
    selfTrabajadorNombre: selfNombre,
    totalBase,
    totalComision,
    totalServicios,
    totalProductos,
    rows,
    byTrabajador,
  }
}

/**
 * Devuelve la sesión actual (utilizada por la vista cliente para saber
 * si el usuario es Owner o Worker y elegir el modo de la vista).
 */
export async function getCommissionsViewerAction(): Promise<{
  scope: "all" | "self"
  isOwner: boolean
  selfNombre?: string
}> {
  const s = await getSession()
  if (!s) return { scope: "self", isOwner: false }
  if (s.isSuperAdmin || s.role === "owner") {
    return { scope: "all", isOwner: true }
  }
  return { scope: "self", isOwner: false }
}
