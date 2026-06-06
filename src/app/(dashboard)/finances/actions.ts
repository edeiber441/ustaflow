"use server"

import { revalidatePath } from "next/cache"
import { addMonths, endOfMonth, format, startOfMonth, subMonths } from "date-fns"
import { es } from "date-fns/locale"
import { createClient } from "@/lib/supabase/server"
import { requireOwner, requirePermission, requirePermissionForWrite } from "@/lib/auth/roles"
import {
  movimientoSchema,
  normalizeMovimiento,
} from "@/lib/validators/finanza"
import type { Movimiento } from "@/types/database"

export type ActionResult = {
  ok: boolean
  message?: string
  fieldErrors?: Record<string, string[]>
}

function formDataToObject(fd: FormData): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of fd.entries()) {
    if (typeof value === "string") out[key] = value
  }
  return out
}

function fieldErrorsFromZod(error: unknown): Record<string, string[]> {
  if (error && typeof error === "object" && "flatten" in error) {
    return (error as { flatten: () => { fieldErrors: Record<string, string[]> } })
      .flatten()
      .fieldErrors
  }
  return {}
}

/** Trae todos los movimientos cuyo fecha esté dentro del rango [from, to). */
export async function listMovimientosAction(
  fromISO: string,
  toISO: string
): Promise<Movimiento[]> {
  const session = await requirePermission("finances")
  const tenantId = session.tenantId
  if (!tenantId) return []
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("finanzas")
    .select("*")
    .eq("tenant_id", tenantId)
    .gte("fecha", fromISO)
    .lt("fecha", toISO)
    .order("fecha", { ascending: false })
  if (error) {
    console.error("listMovimientosAction:", error)
    return []
  }
  return (data ?? []) as Movimiento[]
}

/** Resumen: ingresos, gastos, balance, GANANCIA NETA (solo ingresos AUTO de facturas pagadas) */
export async function getMonthSummaryAction(
  fromISO: string,
  toISO: string
): Promise<{
  ingresos: number
  gastos: number
  balance: number
  /** Ingresos generados automáticamente desde facturas pagadas (ganancia neta). */
  gananciaNeta: number
  count: number
}> {
  const session = await requirePermission("finances")
  const tenantId = session.tenantId
  if (!tenantId)
    return { ingresos: 0, gastos: 0, balance: 0, gananciaNeta: 0, count: 0 }
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("finanzas")
    .select("tipo, monto, descripcion, origen, factura_id")
    .eq("tenant_id", tenantId)
    .gte("fecha", fromISO)
    .lt("fecha", toISO)
  if (error) {
    console.error("getMonthSummaryAction:", error)
    return { ingresos: 0, gastos: 0, balance: 0, gananciaNeta: 0, count: 0 }
  }
  let ingresos = 0
  let gastos = 0
  let gananciaNeta = 0
  for (const r of data ?? []) {
    if (r.tipo === "ingreso") {
      ingresos += Number(r.monto)
      if (r.origen === "factura") {
        gananciaNeta += Number(r.monto)
      }
    } else if (r.tipo === "gasto") {
      gastos += Number(r.monto)
    }
  }
  return {
    ingresos,
    gastos,
    balance: ingresos - gastos,
    gananciaNeta,
    count: (data ?? []).length,
  }
}

export async function createMovimientoAction(
  formData: FormData
): Promise<ActionResult> {
  // Solo el Owner puede escribir en finanzas (los Workers NO).
  const session = await requireOwner()
  await requirePermissionForWrite("finances")
  const tenantId = session.tenantId
  if (!tenantId) return { ok: false, message: "No se pudo determinar el tenant." }

  const parsed = movimientoSchema.safeParse(formDataToObject(formData))
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
  }

  const data = normalizeMovimiento(parsed.data)
  const supabase = await createClient()

  // Snapshot del nombre del producto (migración 027). Lo capturamos
  // ANTES de insertar para que el campo quede persistido aunque el
  // producto sea borrado del inventario después.
  let productoNombre: string | null = null
  if (data.producto_id) {
    const { data: prod } = await supabase
      .from("productos")
      .select("nombre")
      .eq("id", data.producto_id)
      .maybeSingle()
    productoNombre = prod?.nombre ?? null
  }

  const { error } = await supabase.from("finanzas").insert({
    ...data,
    producto_nombre: productoNombre,
    tenant_id: tenantId,
    user_id: session.userId,
    origen: "manual",
  })

  if (error) {
    return { ok: false, message: error.message }
  }

  revalidatePath("/finances")
  return {
    ok: true,
    message:
      data.tipo === "gasto" && data.producto_id
        ? "Gasto registrado y stock actualizado."
        : "Movimiento creado.",
  }
}

export async function updateMovimientoAction(
  id: string,
  formData: FormData
): Promise<ActionResult> {
  const session = await requireOwner()
  await requirePermissionForWrite("finances")
  const tenantId = session.tenantId
  if (!tenantId) return { ok: false, message: "No se pudo determinar el tenant." }

  const parsed = movimientoSchema.safeParse(formDataToObject(formData))
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
  }

  const data = normalizeMovimiento(parsed.data)
  const supabase = await createClient()

  // Re-capturar el snapshot si el form viene con un producto
  // (o si el producto cambió con respecto a lo que había). Si el form
  // no trae producto, respetamos el snapshot anterior (no lo
  // sobreescribimos a null) para que un cambio de "gasto con producto"
  // → "gasto manual" no borre el historial.
  let productoNombre: string | null | undefined = undefined
  if (data.producto_id) {
    const { data: prod } = await supabase
      .from("productos")
      .select("nombre")
      .eq("id", data.producto_id)
      .maybeSingle()
    productoNombre = prod?.nombre ?? null
  }

  const update: Partial<Movimiento> = { ...data }
  // Solo pisamos el snapshot si el form trae un producto explícito.
  if (productoNombre !== undefined) {
    update.producto_nombre = productoNombre
  }

  const { error } = await supabase
    .from("finanzas")
    .update(update)
    .eq("id", id)
    .eq("tenant_id", tenantId)

  if (error) {
    return { ok: false, message: error.message }
  }

  revalidatePath("/finances")
  return { ok: true, message: "Movimiento actualizado." }
}

export async function deleteMovimientoAction(id: string): Promise<ActionResult> {
  const session = await requireOwner()
  await requirePermissionForWrite("finances")
  const tenantId = session.tenantId
  if (!tenantId) return { ok: false, message: "No se pudo determinar el tenant." }

  const supabase = await createClient()
  const { error } = await supabase
    .from("finanzas")
    .delete()
    .eq("id", id)
    .eq("tenant_id", tenantId)

  if (error) {
    return { ok: false, message: error.message }
  }

  revalidatePath("/finances")
  return { ok: true, message: "Movimiento eliminado." }
}

export type MonthlyTrendPoint = {
  /** Primer día del mes en formato YYYY-MM-DD (usado como key estable) */
  key: string
  /** Etiqueta corta para el eje X: "Jun", "May", etc. */
  shortLabel: string
  /** Etiqueta completa: "Jun 2026" */
  longLabel: string
  ingresos: number
  gastos: number
  balance: number
}

/**
 * Devuelve la tendencia de los últimos N meses (incluyendo el actual),
 * ordenados de más antiguo a más reciente. Cada punto trae ingresos, gastos
 * y balance agregados.
 */
export async function getMonthlyTrendAction(
  months: number
): Promise<MonthlyTrendPoint[]> {
  const session = await requirePermission("finances")
  const tenantId = session.tenantId
  if (!tenantId) return []
  const safeMonths = Math.max(1, Math.min(months, 24))

  const now = new Date()
  const firstMonth = startOfMonth(subMonths(now, safeMonths - 1))
  const lastMonthEnd = endOfMonth(now)
  const fromISO = firstMonth.toISOString().slice(0, 10)
  const toISO = addMonths(lastMonthEnd, 1).toISOString().slice(0, 10)

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("finanzas")
    .select("tipo, monto, fecha")
    .eq("tenant_id", tenantId)
    .gte("fecha", fromISO)
    .lt("fecha", toISO)

  if (error) {
    console.error("getMonthlyTrendAction:", error)
    return []
  }

  // Inicializar todos los meses con 0
  const buckets = new Map<string, { ingresos: number; gastos: number }>()
  for (let i = 0; i < safeMonths; i++) {
    const m = addMonths(firstMonth, i)
    buckets.set(m.toISOString().slice(0, 10), { ingresos: 0, gastos: 0 })
  }

  for (const r of data ?? []) {
    const monthKey = r.fecha.slice(0, 7) + "-01" // YYYY-MM-01
    const bucket = buckets.get(monthKey)
    if (!bucket) continue
    if (r.tipo === "ingreso") bucket.ingresos += Number(r.monto)
    else if (r.tipo === "gasto") bucket.gastos += Number(r.monto)
  }

  const result: MonthlyTrendPoint[] = []
  for (let i = 0; i < safeMonths; i++) {
    const m = addMonths(firstMonth, i)
    const key = m.toISOString().slice(0, 10)
    const b = buckets.get(key) ?? { ingresos: 0, gastos: 0 }
    const short = format(m, "MMM", { locale: es })
    const long = format(m, "MMM yyyy", { locale: es })
    result.push({
      key,
      shortLabel: short.charAt(0).toUpperCase() + short.slice(1),
      longLabel: long.charAt(0).toUpperCase() + long.slice(1),
      ingresos: b.ingresos,
      gastos: b.gastos,
      balance: b.ingresos - b.gastos,
    })
  }

  return result
}
