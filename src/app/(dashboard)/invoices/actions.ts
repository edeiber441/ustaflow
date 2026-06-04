"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { requirePermission, requirePermissionForWrite } from "@/lib/auth/roles"
import {
  facturaSchema,
  normalizeFactura,
} from "@/lib/validators/factura"
import type { Cliente, Factura, FacturaLinea } from "@/types/database"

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

/** Traduce los errores del trigger de stock (P0001 "STOCK:") a un mensaje legible. */
function stockErrorMessage(error: { code?: string; message?: string }): string | null {
  if (error.code === "P0001" && (error.message ?? "").startsWith("STOCK:")) {
    return "Stock insuficiente para alguno de los productos facturados. Revisa el inventario."
  }
  return null
}

export type FacturaConLineas = Factura & { lineas: FacturaLinea[] }

export async function listFacturasAction(): Promise<Factura[]> {
  const session = await requirePermission("invoices")
  const tenantId = session.tenantId
  if (!tenantId) return []
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("facturas")
    .select("*")
    .eq("tenant_id", tenantId)
    .order("fecha_emision", { ascending: false })
  if (error) {
    console.error("listFacturasAction:", error)
    return []
  }
  return (data ?? []) as Factura[]
}

export async function getFacturaConLineasAction(
  id: string
): Promise<FacturaConLineas | null> {
  const session = await requirePermission("invoices")
  const tenantId = session.tenantId
  if (!tenantId) return null
  const supabase = await createClient()
  const { data: factura, error: fErr } = await supabase
    .from("facturas")
    .select("*")
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .maybeSingle()
  if (fErr || !factura) return null

  const { data: lineas, error: lErr } = await supabase
    .from("factura_lineas")
    .select("*")
    .eq("factura_id", id)
    .order("orden", { ascending: true })
  if (lErr) {
    console.error("getFacturaConLineasAction lineas:", lErr)
    return null
  }
  return { ...(factura as Factura), lineas: (lineas ?? []) as FacturaLinea[] }
}

export async function listClientesForFacturaAction(): Promise<Cliente[]> {
  const session = await requirePermission("invoices")
  const tenantId = session.tenantId
  if (!tenantId) return []
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("clientes")
    .select("*")
    .eq("tenant_id", tenantId)
    .order("nombre", { ascending: true })
  if (error) return []
  return (data ?? []) as Cliente[]
}

/**
 * Genera el siguiente número de factura del tenant (FAC-00001, FAC-00002…).
 * Usa el RPC atómico `next_factura_numero` si existe (post-migración 006).
 * Si no, cae al método count+1 (legado), suficiente para single-user.
 */
async function nextInvoiceNumber(
  supabase: Awaited<ReturnType<typeof createClient>>,
  tenantId: string
): Promise<string> {
  const { data: rpcData, error: rpcErr } = await supabase.rpc(
    "next_factura_numero",
    { p_tenant: tenantId }
  )
  if (!rpcErr && typeof rpcData === "string" && rpcData.length > 0) {
    return rpcData
  }
  const { count, error } = await supabase
    .from("facturas")
    .select("*", { count: "exact", head: true })
    .eq("tenant_id", tenantId)
  if (error) {
    console.error("nextInvoiceNumber count:", error)
  }
  const n = (count ?? 0) + 1
  return `FAC-${String(n).padStart(5, "0")}`
}

/**
 * Si el usuario actual es Worker, fuerza el estado a 'emitida'.
 * Esto blindea el form incluso si alguien manipula el HTML.
 */
function estadoForSession(
  requested: "emitida" | "pagada" | "no_pagada",
  session: { role: string; isSuperAdmin: boolean }
): "emitida" | "pagada" | "no_pagada" {
  if (session.isSuperAdmin || session.role === "owner") return requested
  return "emitida"
}

export async function createFacturaAction(
  formData: FormData
): Promise<ActionResult & { id?: string }> {
  const session = await requirePermissionForWrite("invoices")
  const tenantId = session.tenantId
  if (!tenantId) return { ok: false, message: "No se pudo determinar el tenant." }

  const lineasJson = formData.get("lineas") as string | null
  let lineasParsed: unknown = []
  if (lineasJson) {
    try {
      lineasParsed = JSON.parse(lineasJson)
    } catch {
      return { ok: false, message: "Líneas inválidas." }
    }
  }

  const obj = { ...formDataToObject(formData), lineas: lineasParsed }
  const parsed = facturaSchema.safeParse(obj)
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
  }

  const data = normalizeFactura(parsed.data)
  const estado = estadoForSession(data.estado, session)
  const supabase = await createClient()
  const numero = await nextInvoiceNumber(supabase, tenantId)

  const { data: created, error } = await supabase
    .from("facturas")
    .insert({
      tenant_id: tenantId,
      user_id: session.userId,
      cliente_id: data.cliente_id,
      numero,
      fecha_emision: data.fecha_emision,
      estado,
      subtotal: data.subtotal,
      total: data.total,
      notas: data.notas,
    })
    .select("id")
    .single()

  if (error || !created) {
    if (error?.code === "23505") {
      return { ok: false, message: "Conflicto de numeración, intenta de nuevo." }
    }
    return { ok: false, message: error?.message ?? "No se pudo crear." }
  }

  if (data.lineas.length > 0) {
    const { error: lineasErr } = await supabase
      .from("factura_lineas")
      .insert(
        data.lineas.map((l) => ({
          ...(l.id ? { id: l.id } : {}),
          factura_id: created.id,
          tipo: l.tipo,
          producto_id: l.producto_id,
          servicio_id: l.servicio_id,
          trabajador_id: l.trabajador_id,
          descripcion: l.descripcion,
          cantidad: l.cantidad,
          precio_unitario: l.precio_unitario,
          subtotal: l.subtotal,
          orden: l.orden,
        }))
      )
    if (lineasErr) {
      const stockMsg = stockErrorMessage(lineasErr as { code?: string; message?: string })
      await supabase.from("facturas").delete().eq("id", created.id)
      return {
        ok: false,
        message:
          stockMsg ??
          `Cabecera creada pero fallaron las líneas: ${lineasErr.message}`,
      }
    }
  }

  revalidatePath("/invoices")
  return { ok: true, message: `Factura ${numero} creada.`, id: created.id }
}

export async function updateFacturaAction(
  id: string,
  formData: FormData
): Promise<ActionResult> {
  const session = await requirePermissionForWrite("invoices")
  const tenantId = session.tenantId
  if (!tenantId) return { ok: false, message: "No se pudo determinar el tenant." }

  const lineasJson = formData.get("lineas") as string | null
  let lineasParsed: unknown = []
  if (lineasJson) {
    try {
      lineasParsed = JSON.parse(lineasJson)
    } catch {
      return { ok: false, message: "Líneas inválidas." }
    }
  }

  const obj = { ...formDataToObject(formData), lineas: lineasParsed }
  const parsed = facturaSchema.safeParse(obj)
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
  }

  const data = normalizeFactura(parsed.data)
  const estado = estadoForSession(data.estado, session)
  const supabase = await createClient()

  const { error } = await supabase
    .from("facturas")
    .update({
      cliente_id: data.cliente_id,
      fecha_emision: data.fecha_emision,
      estado,
      subtotal: data.subtotal,
      total: data.total,
      notas: data.notas,
    })
    .eq("id", id)
    .eq("tenant_id", tenantId)

  if (error) {
    return { ok: false, message: error.message }
  }

  const { error: delErr } = await supabase
    .from("factura_lineas")
    .delete()
    .eq("factura_id", id)
  if (delErr) {
    return { ok: false, message: `Cabecera actualizada pero falló el borrado de líneas: ${delErr.message}` }
  }

  if (data.lineas.length > 0) {
    const { error: insErr } = await supabase
      .from("factura_lineas")
      .insert(
        data.lineas.map((l) => ({
          factura_id: id,
          tipo: l.tipo,
          producto_id: l.producto_id,
          servicio_id: l.servicio_id,
          trabajador_id: l.trabajador_id,
          descripcion: l.descripcion,
          cantidad: l.cantidad,
          precio_unitario: l.precio_unitario,
          subtotal: l.subtotal,
          orden: l.orden,
        }))
      )
    if (insErr) {
      const stockMsg = stockErrorMessage(insErr as { code?: string; message?: string })
      return {
        ok: false,
        message: stockMsg ?? `Falló la reinserción de líneas: ${insErr.message}`,
      }
    }
  }

  revalidatePath("/invoices")
  revalidatePath(`/invoices/${id}`)
  return { ok: true, message: "Factura actualizada." }
}

export async function deleteFacturaAction(id: string): Promise<ActionResult> {
  const session = await requirePermissionForWrite("invoices")
  const tenantId = session.tenantId
  if (!tenantId) return { ok: false, message: "No se pudo determinar el tenant." }

  const supabase = await createClient()
  const { error } = await supabase
    .from("facturas")
    .delete()
    .eq("id", id)
    .eq("tenant_id", tenantId)
  if (error) {
    return { ok: false, message: error.message }
  }
  revalidatePath("/invoices")
  return { ok: true, message: "Factura eliminada." }
}

export type FacturasSummary = {
  totalEmitido: number
  totalPagado: number
  totalNoPagado: number
  count: number
}

export async function getFacturasSummaryAction(): Promise<FacturasSummary> {
  const session = await requirePermission("invoices")
  const tenantId = session.tenantId
  if (!tenantId) return { totalEmitido: 0, totalPagado: 0, totalNoPagado: 0, count: 0 }
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("facturas")
    .select("estado, total")
    .eq("tenant_id", tenantId)
  if (error) {
    console.error("getFacturasSummaryAction:", error)
    return { totalEmitido: 0, totalPagado: 0, totalNoPagado: 0, count: 0 }
  }
  let totalEmitido = 0
  let totalPagado = 0
  let totalNoPagado = 0
  for (const f of data ?? []) {
    const t = Number(f.total)
    if (f.estado === "emitida") totalEmitido += t
    else if (f.estado === "pagada") totalPagado += t
    else if (f.estado === "no_pagada") totalNoPagado += t
  }
  return {
    totalEmitido,
    totalPagado,
    totalNoPagado,
    count: (data ?? []).length,
  }
}
