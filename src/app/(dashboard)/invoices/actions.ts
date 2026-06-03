"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { getCurrentUser } from "@/lib/supabase/user"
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

export type FacturaConLineas = Factura & { lineas: FacturaLinea[] }

export async function listFacturasAction(): Promise<Factura[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("facturas")
    .select("*")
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
  const supabase = await createClient()
  const { data: factura, error: fErr } = await supabase
    .from("facturas")
    .select("*")
    .eq("id", id)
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
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("clientes")
    .select("*")
    .order("nombre", { ascending: true })
  if (error) return []
  return (data ?? []) as Cliente[]
}

/** Genera el siguiente número de factura para el usuario actual: FAC-00001, FAC-00002… */
async function nextInvoiceNumber(
  supabase: ReturnType<typeof createClient> extends Promise<infer T> ? T : never
): Promise<string> {
  const { count, error } = await supabase
    .from("facturas")
    .select("*", { count: "exact", head: true })
  if (error) {
    console.error("nextInvoiceNumber count:", error)
  }
  const n = (count ?? 0) + 1
  return `FAC-${String(n).padStart(5, "0")}`
}

export async function createFacturaAction(
  formData: FormData
): Promise<ActionResult & { id?: string }> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, message: "No autenticado." }

  // Las líneas vienen como JSON string en formData bajo "lineas"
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
  const supabase = await createClient()
  const numero = await nextInvoiceNumber(supabase)

  const { data: created, error } = await supabase
    .from("facturas")
    .insert({
      user_id: user.id,
      cliente_id: data.cliente_id,
      numero,
      fecha_emision: data.fecha_emision,
      fecha_vencimiento: data.fecha_vencimiento,
      estado: data.estado,
      subtotal: data.subtotal,
      tasa_impuesto: data.tasa_impuesto,
      impuestos: data.impuestos,
      total: data.total,
      notas: data.notas,
    })
    .select("id")
    .single()

  if (error || !created) {
    // Si la unique constraint (user_id, numero) salta por carrera,
    // devolvemos un mensaje claro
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
          descripcion: l.descripcion,
          cantidad: l.cantidad,
          precio_unitario: l.precio_unitario,
          subtotal: l.subtotal,
          orden: l.orden,
        }))
      )
    if (lineasErr) {
      // rollback: borrar la factura creada
      await supabase.from("facturas").delete().eq("id", created.id)
      return { ok: false, message: `Cabecera creada pero fallaron las líneas: ${lineasErr.message}` }
    }
  }

  revalidatePath("/invoices")
  return { ok: true, message: `Factura ${numero} creada.`, id: created.id }
}

export async function updateFacturaAction(
  id: string,
  formData: FormData
): Promise<ActionResult> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, message: "No autenticado." }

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
  const supabase = await createClient()

  // Actualizar cabecera
  const { error } = await supabase
    .from("facturas")
    .update({
      cliente_id: data.cliente_id,
      fecha_emision: data.fecha_emision,
      fecha_vencimiento: data.fecha_vencimiento,
      estado: data.estado,
      subtotal: data.subtotal,
      tasa_impuesto: data.tasa_impuesto,
      impuestos: data.impuestos,
      total: data.total,
      notas: data.notas,
    })
    .eq("id", id)
    .eq("user_id", user.id)

  if (error) {
    return { ok: false, message: error.message }
  }

  // Estrategia simple: borrar todas las líneas y reinsertar (cascade por FK)
  // El número de líneas es pequeño así que es aceptable.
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
          descripcion: l.descripcion,
          cantidad: l.cantidad,
          precio_unitario: l.precio_unitario,
          subtotal: l.subtotal,
          orden: l.orden,
        }))
      )
    if (insErr) {
      return { ok: false, message: `Falló la reinserción de líneas: ${insErr.message}` }
    }
  }

  revalidatePath("/invoices")
  revalidatePath(`/invoices/${id}`)
  return { ok: true, message: "Factura actualizada." }
}

export async function deleteFacturaAction(id: string): Promise<ActionResult> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, message: "No autenticado." }

  const supabase = await createClient()
  const { error } = await supabase
    .from("facturas")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)
  if (error) {
    return { ok: false, message: error.message }
  }
  revalidatePath("/invoices")
  return { ok: true, message: "Factura eliminada." }
}

export type FacturasSummary = {
  totalEmitido: number
  totalPagado: number
  totalVencido: number
  count: number
}

export async function getFacturasSummaryAction(): Promise<FacturasSummary> {
  const supabase = await createClient()
  const { data, error } = await supabase.from("facturas").select("estado, total")
  if (error) {
    console.error("getFacturasSummaryAction:", error)
    return { totalEmitido: 0, totalPagado: 0, totalVencido: 0, count: 0 }
  }
  let totalEmitido = 0
  let totalPagado = 0
  let totalVencido = 0
  for (const f of data ?? []) {
    const t = Number(f.total)
    if (f.estado === "emitida" || f.estado === "vencida") totalEmitido += t
    if (f.estado === "pagada") totalPagado += t
    if (f.estado === "vencida") totalVencido += t
  }
  return {
    totalEmitido,
    totalPagado,
    totalVencido,
    count: (data ?? []).length,
  }
}
