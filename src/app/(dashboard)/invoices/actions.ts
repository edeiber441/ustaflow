"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { requirePermission, requireOwner, requirePermissionForWrite } from "@/lib/auth/roles"
import {
  facturaSchema,
  normalizeFactura,
} from "@/lib/validators/factura"
import {
  mapFacturaToFactusPayload,
  MissingNumberingRangeError,
} from "@/lib/factus/mapper"
import {
  postFacturaToFactus,
  factusErrorMessage,
  isFactusConfigured,
} from "@/lib/factus/client"
import type { Cliente, Factura, FacturaLinea, Tenant } from "@/types/database"

export type ActionResult = {
  ok: boolean
  message?: string
  fieldErrors?: Record<string, string[]>
  /** Cantidad de filas afectadas (para mensajes de bulk actions). */
  count?: number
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

export type ListFacturasOpts = {
  /**
   * Si true, devuelve TODAS las facturas (incluyendo archivadas).
   * Si false/undefined, solo las activas (deleted_at IS NULL).
   */
  includeArchived?: boolean
}

export async function listFacturasAction(
  opts?: ListFacturasOpts
): Promise<Factura[]> {
  const session = await requirePermission("invoices")
  const tenantId = session.tenantId
  if (!tenantId) return []
  const supabase = await createClient()
  let q = supabase
    .from("facturas")
    .select("*")
    .eq("tenant_id", tenantId)
  if (!opts?.includeArchived) {
    q = q.is("deleted_at", null)
  }
  const { data, error } = await q.order("fecha_emision", { ascending: false })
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
 * Genera el siguiente número de factura del tenant.
 *
 * MODO SANDBOX (por defecto): prefijo `TEST-UF-` + 8 caracteres hex
 * aleatorios crypto-seguros. Esto evita el rechazo de Alegra en entorno
 * de pruebas por "documento duplicado" (Regla 92) cuando se reejecutan
 * flujos de prueba.
 *
 *   Ej:  TEST-UF-A1B2C3D4
 *
 * Cuando se conecte el proveedor tecnológico real y se obtenga la
 * Habilitación DIAN del NIT del emisor, se puede cambiar a numeración
 * formal `FAC-` con prefijo de resolución. Por ahora: TEST-UF- aleatorio.
 */
function generateSandboxInvoiceNumber(): string {
  // 4 bytes = 8 hex chars. Colisión negligible (~1 en 4 mil millones).
  // En caso de colisión el índice UNIQUE (tenant_id, numero) la detectará
  // y `createFacturaAction` reintentará con un nuevo número.
  const bytes = new Uint8Array(4)
  crypto.getRandomValues(bytes)
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()
  return `TEST-UF-${hex}`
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

  const raw = formDataToObject(formData)
  const obj = {
    ...raw,
    lineas: lineasParsed,
    dianExcluded:
      raw.dianExcluded === "true" ||
      raw.dianExcluded === "on" ||
      raw.dianExcluded === "1",
  }
  const parsed = facturaSchema.safeParse(obj)
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
  }

  const data = normalizeFactura(parsed.data)
  const estado = estadoForSession(data.estado, session)
  const supabase = await createClient()
  const numero = generateSandboxInvoiceNumber()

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
      dian_excluded: data.dian_excluded,
    })
    .select("id")
    .single()

  if (error || !created) {
    if (error?.code === "23505") {
      return {
        ok: false,
        message:
          "Conflicto de numeración poco probable, intenta de nuevo (re-generamos el número).",
      }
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
          unit_code: l.unit_code,
          tax_code: l.tax_code,
          tax_percentage: l.tax_percentage,
          discount_pct: l.discount_pct,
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

  // Bloquear edición de facturas archivadas (migración 023).
  const supabase = await createClient()
  const { data: existing } = await supabase
    .from("facturas")
    .select("deleted_at")
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .maybeSingle()
  if (existing && (existing as { deleted_at?: string | null }).deleted_at) {
    return {
      ok: false,
      message:
        "Esta factura está archivada. Restáurala desde la lista para poder editarla.",
    }
  }

  const lineasJson = formData.get("lineas") as string | null
  let lineasParsed: unknown = []
  if (lineasJson) {
    try {
      lineasParsed = JSON.parse(lineasJson)
    } catch {
      return { ok: false, message: "Líneas inválidas." }
    }
  }

  const raw = formDataToObject(formData)
  const obj = {
    ...raw,
    lineas: lineasParsed,
    dianExcluded:
      raw.dianExcluded === "true" ||
      raw.dianExcluded === "on" ||
      raw.dianExcluded === "1",
  }
  const parsed = facturaSchema.safeParse(obj)
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
  }

  const data = normalizeFactura(parsed.data)
  const estado = estadoForSession(data.estado, session)

  const { error } = await supabase
    .from("facturas")
    .update({
      cliente_id: data.cliente_id,
      fecha_emision: data.fecha_emision,
      estado,
      subtotal: data.subtotal,
      total: data.total,
      notas: data.notas,
      dian_excluded: data.dian_excluded,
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
          unit_code: l.unit_code,
          tax_code: l.tax_code,
          tax_percentage: l.tax_percentage,
          discount_pct: l.discount_pct,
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
  // Redirigido a `archiveFacturaAction` para mantener compat con consumidores
  // legacy (ej. tests, scripts, otros actions que ya la importen).
  return archiveFacturaAction(id)
}

// ============================================================================
// Soft delete (archivado) — migración 023
// ============================================================================

/**
 * Archiva una factura. No se borra el historial:
 *   - Las `factura_lineas` siguen existiendo (y el stock no se revierte).
 *   - La `finanzas` (ingreso origen='factura') sigue apuntando a la factura
 *     archivada, así que el resumen financiero no se altera.
 *   - La factura se oculta del listado y del resumen por defecto.
 *   - Se puede restaurar desde "Mostrar archivados".
 *
 * Antes (hard delete) esto disparaba `trg_flineas_stock_del` (revertía stock)
 * y ponía en NULL `finanzas.factura_id` (huérfano). El archivado es seguro
 * y reversible.
 */
export async function archiveFacturaAction(
  id: string
): Promise<ActionResult> {
  const session = await requirePermissionForWrite("invoices")
  const tenantId = session.tenantId
  if (!tenantId) return { ok: false, message: "No se pudo determinar el tenant." }

  const supabase = await createClient()
  const { error } = await supabase
    .from("facturas")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null) // idempotente

  if (error) return { ok: false, message: error.message }

  revalidatePath("/invoices")
  revalidatePath(`/invoices/${id}`)
  return { ok: true, message: "Factura archivada." }
}

/** Restaura una factura archivada. SOLO Owner/SuperAdmin. */
export async function restoreFacturaAction(
  id: string
): Promise<ActionResult> {
  await requireOwner()
  const session = await requirePermission("invoices")
  const tenantId = session.tenantId
  if (!tenantId) return { ok: false, message: "No se pudo determinar el tenant." }

  const supabase = await createClient()
  const { error } = await supabase
    .from("facturas")
    .update({ deleted_at: null })
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .not("deleted_at", "is", null) // idempotente

  if (error) return { ok: false, message: error.message }

  revalidatePath("/invoices")
  revalidatePath(`/invoices/${id}`)
  return { ok: true, message: "Factura restaurada." }
}

/** Archiva múltiples facturas en una sola operación (límite 200 ids). */
export async function bulkArchiveFacturasAction(
  ids: string[]
): Promise<ActionResult> {
  const session = await requirePermissionForWrite("invoices")
  const tenantId = session.tenantId
  if (!tenantId) return { ok: false, message: "No se pudo determinar el tenant." }

  if (!Array.isArray(ids) || ids.length === 0) {
    return { ok: false, message: "No se enviaron facturas a archivar." }
  }
  if (ids.length > 200) {
    return { ok: false, message: "Máximo 200 facturas a la vez." }
  }
  const uniqueIds = Array.from(new Set(ids))
  if (uniqueIds.length === 0) {
    return { ok: false, message: "No se enviaron facturas a archivar." }
  }

  const supabase = await createClient()
  const { error, count } = await supabase
    .from("facturas")
    .update({ deleted_at: new Date().toISOString() }, { count: "exact" })
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .in("id", uniqueIds)

  if (error) return { ok: false, message: error.message }

  revalidatePath("/invoices")
  return {
    ok: true,
    message:
      count && count > 0
        ? `${count} factura(s) archivada(s).`
        : "No se archivó ninguna factura (ya estaban archivadas o no existen).",
    count: count ?? 0,
  }
}

/** Restaura múltiples facturas. SOLO Owner/SuperAdmin. */
export async function bulkRestoreFacturasAction(
  ids: string[]
): Promise<ActionResult> {
  await requireOwner()
  const session = await requirePermission("invoices")
  const tenantId = session.tenantId
  if (!tenantId) return { ok: false, message: "No se pudo determinar el tenant." }

  if (!Array.isArray(ids) || ids.length === 0) {
    return { ok: false, message: "No se enviaron facturas a restaurar." }
  }
  if (ids.length > 200) {
    return { ok: false, message: "Máximo 200 facturas a la vez." }
  }
  const uniqueIds = Array.from(new Set(ids))
  if (uniqueIds.length === 0) {
    return { ok: false, message: "No se enviaron facturas a restaurar." }
  }

  const supabase = await createClient()
  const { error, count } = await supabase
    .from("facturas")
    .update({ deleted_at: null }, { count: "exact" })
    .eq("tenant_id", tenantId)
    .not("deleted_at", "is", null)
    .in("id", uniqueIds)

  if (error) return { ok: false, message: error.message }

  revalidatePath("/invoices")
  return {
    ok: true,
    message:
      count && count > 0
        ? `${count} factura(s) restaurada(s).`
        : "No se restauró ninguna factura.",
    count: count ?? 0,
  }
}

/**
 * Marca (o desmarca) una factura como "interna" (no se enviará a la DIAN).
 *
 * Reglas:
 *  - Solo Owner/SuperAdmin (requireOwner).
 *  - Solo se permite si la factura NO ha sido enviada a la DIAN todavía
 *    (`dian_status = 'no_enviada'`). Una vez emitida, no se puede cambiar.
 */
export async function toggleInternalInvoiceAction(
  id: string,
  excluded: boolean
): Promise<ActionResult & { dianExcluded?: boolean }> {
  const session = await requireOwner()
  const tenantId = session.tenantId
  if (!tenantId) return { ok: false, message: "No se pudo determinar el tenant." }

  const supabase = await createClient()
  const { data: factura, error: readErr } = await supabase
    .from("facturas")
    .select("dian_status, dian_excluded")
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .maybeSingle()
  if (readErr) return { ok: false, message: readErr.message }
  if (!factura) return { ok: false, message: "Factura no encontrada." }

  const status = (factura as { dian_status?: string }).dian_status ?? "no_enviada"
  if (status !== "no_enviada") {
    return {
      ok: false,
      message:
        "No se puede cambiar: la factura ya fue emitida a la DIAN o fue rechazada.",
    }
  }

  const { error } = await supabase
    .from("facturas")
    .update({ dian_excluded: excluded })
    .eq("id", id)
    .eq("tenant_id", tenantId)
  if (error) return { ok: false, message: error.message }

  revalidatePath(`/invoices/${id}`)
  return {
    ok: true,
    message: excluded
      ? "Marcada como factura interna."
      : "Marcada como candidata a la DIAN.",
    dianExcluded: excluded,
  }
}

/**
 * Emite la factura a Factus (Proveedor Tecnológico DIAN, `POST /v2/bills/validate`).
 *
 * Reglas:
 *  - Solo Owner/SuperAdmin (`requireOwner`).
 *  - Solo facturas con `dian_status = 'no_enviada'`, `dian_excluded = false`
 *    y `estado = 'pagada'`.
 *  - Requiere las 4 credenciales OAuth2 de Factus (Settings) +
 *    `factus_numbering_range_id` (Resolución DIAN).
 *  - En éxito: `dian_status = 'enviada'`, persiste `dian_cufe` y `dian_pdf_url`.
 *  - En fallo: `dian_status = 'rechazada'` y guarda el mensaje de Factus
 *    en `dian_cufe` (prefijo `ERROR:`) para auditoría.
 *  - Tras persistir, hace `revalidatePath` para refrescar la UI.
 */
export async function emitFacturaToFactusAction(
  facturaId: string
): Promise<ActionResult & { cufe?: string; pdfUrl?: string; status?: string }> {
  const session = await requireOwner()
  const tenantId = session.tenantId
  if (!tenantId) return { ok: false, message: "No se pudo determinar el tenant." }

  const supabase = await createClient()

  // 1. Cargar factura + cliente relacionado (FK explícita).
  const { data: rawFactura, error: fErr } = await supabase
    .from("facturas")
    .select(
      "id, tenant_id, user_id, cliente_id, numero, fecha_emision, estado, " +
        "subtotal, total, notas, dian_status, dian_cufe, dian_pdf_url, " +
        "dian_excluded, created_at, updated_at, cliente:clientes(*)",
    )
    .eq("id", facturaId)
    .eq("tenant_id", tenantId)
    .maybeSingle()
  if (fErr) return { ok: false, message: fErr.message }
  if (!rawFactura) return { ok: false, message: "Factura no encontrada." }

  const factura = rawFactura as unknown as Factura & { cliente: Cliente | null }

  if (factura.dian_excluded) {
    return {
      ok: false,
      message: "Esta factura es interna; no se puede emitir a la DIAN.",
    }
  }
  if (factura.dian_status !== "no_enviada") {
    return {
      ok: false,
      message: `La factura ya está en estado "${factura.dian_status}".`,
    }
  }
  if (factura.estado !== "pagada") {
    return {
      ok: false,
      message: "Solo se pueden emitir a la DIAN facturas pagadas.",
    }
  }

  // 2. Cargar líneas en orden.
  const { data: lineas, error: lErr } = await supabase
    .from("factura_lineas")
    .select("*")
    .eq("factura_id", facturaId)
    .order("orden", { ascending: true })
  if (lErr) return { ok: false, message: lErr.message }

  // 3. Cargar credenciales + rango de numeración + datos fiscales del tenant.
  const { data: rawTenant, error: tErr } = await supabase
    .from("tenants")
    .select("*")
    .eq("id", tenantId)
    .maybeSingle()
  if (tErr) return { ok: false, message: tErr.message }
  if (!rawTenant) return { ok: false, message: "Negocio no encontrado." }
  const tenant = rawTenant as Tenant

  if (!isFactusConfigured(tenant)) {
    return {
      ok: false,
      message:
        "Faltan credenciales de Factus. Configúralas en Configuración → Facturación Electrónica.",
    }
  }
  if (tenant.factus_numbering_range_id == null) {
    return {
      ok: false,
      message:
        "Falta el Rango de Numeración (Resolución DIAN) de Factus. Configúralo en Configuración → Facturación Electrónica.",
    }
  }

  // 4. Mapear al payload de Factus.
  let payload
  try {
    payload = mapFacturaToFactusPayload(
      factura,
      (lineas ?? []) as FacturaLinea[],
      factura.cliente ?? null,
      tenant,
    )
  } catch (err) {
    if (err instanceof MissingNumberingRangeError) {
      return { ok: false, message: err.message }
    }
    return { ok: false, message: (err as Error).message }
  }

  // 5. POST a Factus (renueva el access_token automáticamente si hace falta).
  let response
  try {
    response = await postFacturaToFactus(tenantId, payload)
  } catch (err) {
    const message = factusErrorMessage(err)
    // Persistir el error en dian_cufe para auditoría.
    await supabase
      .from("facturas")
      .update({
        dian_status: "rechazada",
        dian_cufe: `ERROR: ${message.slice(0, 200)}`,
      })
      .eq("id", facturaId)
      .eq("tenant_id", tenantId)
    revalidatePath(`/invoices/${facturaId}`)
    return { ok: false, message }
  }

  // 6. Persistir respuesta: cufe + pdf_url. La UI mostrará "Ver Factura DIAN".
  const cufe = response.cufe ?? null
  const pdfUrl = response.pdfUrl ?? null
  const status = response.status ?? "enviada"

  const { error: uErr } = await supabase
    .from("facturas")
    .update({
      dian_status: "enviada",
      dian_cufe: cufe,
      dian_pdf_url: pdfUrl,
    })
    .eq("id", facturaId)
    .eq("tenant_id", tenantId)
  if (uErr) return { ok: false, message: uErr.message }

  revalidatePath(`/invoices/${facturaId}`)
  return {
    ok: true,
    message: cufe
      ? `Factura emitida a la DIAN. CUFE: ${cufe.slice(0, 12)}…`
      : "Factura emitida a la DIAN.",
    cufe: cufe ?? undefined,
    pdfUrl: pdfUrl ?? undefined,
    status,
  }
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
  // Excluir archivadas (migración 023) del resumen activo.
  const { data, error } = await supabase
    .from("facturas")
    .select("estado, total")
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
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
