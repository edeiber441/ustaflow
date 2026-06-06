"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { requireOwner, requirePermission, requirePermissionForWrite } from "@/lib/auth/roles"
import { clienteSchema, normalizeCliente } from "@/lib/validators/client"
import type { Cliente } from "@/types/database"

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
    return (
      error as { flatten: () => { fieldErrors: Record<string, string[]> } }
    )
      .flatten()
      .fieldErrors
  }
  return {}
}

export type ListClientesOpts = {
  /**
   * Si true, devuelve TODOS los clientes (incluyendo archivados).
   * Si false/undefined, solo los activos (deleted_at IS NULL).
   */
  includeArchived?: boolean
}

export async function listClientes(opts?: ListClientesOpts): Promise<Cliente[]> {
  const session = await requirePermission("clientes")
  const tenantId = session.tenantId
  if (!tenantId) return []
  const supabase = await createClient()
  let q = supabase
    .from("clientes")
    .select("*")
    .eq("tenant_id", tenantId)
  if (!opts?.includeArchived) {
    q = q.is("deleted_at", null)
  }
  const { data, error } = await q.order("nombre", { ascending: true })
  if (error) {
    console.error("listClientes:", error)
    return []
  }
  return (data ?? []) as Cliente[]
}

export async function createClienteAction(
  formData: FormData
): Promise<ActionResult> {
  const session = await requirePermissionForWrite("clientes")
  const tenantId = session.tenantId
  if (!tenantId) return { ok: false, message: "No se pudo determinar el tenant." }

  const parsed = clienteSchema.safeParse(formDataToObject(formData))
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
  }

  const supabase = await createClient()
  const { error } = await supabase.from("clientes").insert({
    ...normalizeCliente(parsed.data),
    tenant_id: tenantId,
    user_id: session.userId,
  })

  if (error) {
    return { ok: false, message: error.message }
  }

  revalidatePath("/clients")
  return { ok: true, message: "Cliente creado." }
}

export async function updateClienteAction(
  id: string,
  formData: FormData
): Promise<ActionResult> {
  const session = await requirePermissionForWrite("clientes")
  const tenantId = session.tenantId
  if (!tenantId) return { ok: false, message: "No se pudo determinar el tenant." }

  const parsed = clienteSchema.safeParse(formDataToObject(formData))
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
  }

  const supabase = await createClient()
  const { error } = await supabase
    .from("clientes")
    .update(normalizeCliente(parsed.data))
    .eq("id", id)
    .eq("tenant_id", tenantId)

  if (error) {
    return { ok: false, message: error.message }
  }

  revalidatePath("/clients")
  return { ok: true, message: "Cliente actualizado." }
}

export async function deleteClienteAction(id: string): Promise<ActionResult> {
  // Redirigido a `archiveClienteAction` para mantener compat con consumidores
  // legacy. La UI nueva ya usa directamente `archiveClienteAction`.
  return archiveClienteAction(id)
}

// ============================================================================
// Soft delete (archivado) — migración 023
// ============================================================================

/**
 * Archiva un cliente. Sus facturas y citas se conservan intactas (las FK son
 * ON DELETE SET NULL pero no se ejecuta el DELETE). La fila sigue existiendo
 * con `deleted_at` set, así que:
 *   - El cliente desaparece de las listas por defecto.
 *   - Las facturas que lo referencian siguen mostrando su nombre normalmente.
 *   - Se puede restaurar desde "Mostrar archivados".
 */
export async function archiveClienteAction(
  id: string
): Promise<ActionResult> {
  const session = await requirePermissionForWrite("clientes")
  const tenantId = session.tenantId
  if (!tenantId) return { ok: false, message: "No se pudo determinar el tenant." }

  const supabase = await createClient()
  const { error } = await supabase
    .from("clientes")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null) // idempotente: no archivar dos veces

  if (error) return { ok: false, message: error.message }

  revalidatePath("/clients")
  revalidatePath("/invoices")
  return { ok: true, message: "Cliente archivado." }
}

/**
 * Restaura un cliente archivado. SOLO Owner/SuperAdmin.
 * Útil si el usuario se equivocó y quiere reactivar.
 */
export async function restoreClienteAction(
  id: string
): Promise<ActionResult> {
  await requireOwner()
  const session = await requirePermission("clientes")
  const tenantId = session.tenantId
  if (!tenantId) return { ok: false, message: "No se pudo determinar el tenant." }

  const supabase = await createClient()
  const { error } = await supabase
    .from("clientes")
    .update({ deleted_at: null })
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .not("deleted_at", "is", null) // idempotente: solo restaurar archivados

  if (error) return { ok: false, message: error.message }

  revalidatePath("/clients")
  return { ok: true, message: "Cliente restaurado." }
}

/**
 * Archiva múltiples clientes en una sola operación.
 * Límite defensivo de 200 ids por llamada para no sobrecargar la DB.
 */
export async function bulkArchiveClientesAction(
  ids: string[]
): Promise<ActionResult> {
  const session = await requirePermissionForWrite("clientes")
  const tenantId = session.tenantId
  if (!tenantId) return { ok: false, message: "No se pudo determinar el tenant." }

  if (!Array.isArray(ids) || ids.length === 0) {
    return { ok: false, message: "No se enviaron clientes a archivar." }
  }
  if (ids.length > 200) {
    return { ok: false, message: "Máximo 200 clientes a la vez." }
  }
  const uniqueIds = Array.from(new Set(ids))
  if (uniqueIds.length === 0) {
    return { ok: false, message: "No se enviaron clientes a archivar." }
  }

  const supabase = await createClient()
  const { error, count } = await supabase
    .from("clientes")
    .update({ deleted_at: new Date().toISOString() }, { count: "exact" })
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .in("id", uniqueIds)

  if (error) return { ok: false, message: error.message }

  revalidatePath("/clients")
  revalidatePath("/invoices")
  return {
    ok: true,
    message:
      count && count > 0
        ? `${count} cliente(s) archivado(s).`
        : "No se archivó ningún cliente (ya estaban archivados o no existen).",
    count: count ?? 0,
  }
}

/**
 * Restaura múltiples clientes. SOLO Owner/SuperAdmin.
 */
export async function bulkRestoreClientesAction(
  ids: string[]
): Promise<ActionResult> {
  await requireOwner()
  const session = await requirePermission("clientes")
  const tenantId = session.tenantId
  if (!tenantId) return { ok: false, message: "No se pudo determinar el tenant." }

  if (!Array.isArray(ids) || ids.length === 0) {
    return { ok: false, message: "No se enviaron clientes a restaurar." }
  }
  if (ids.length > 200) {
    return { ok: false, message: "Máximo 200 clientes a la vez." }
  }
  const uniqueIds = Array.from(new Set(ids))
  if (uniqueIds.length === 0) {
    return { ok: false, message: "No se enviaron clientes a restaurar." }
  }

  const supabase = await createClient()
  const { error, count } = await supabase
    .from("clientes")
    .update({ deleted_at: null }, { count: "exact" })
    .eq("tenant_id", tenantId)
    .not("deleted_at", "is", null)
    .in("id", uniqueIds)

  if (error) return { ok: false, message: error.message }

  revalidatePath("/clients")
  return {
    ok: true,
    message:
      count && count > 0
        ? `${count} cliente(s) restaurado(s).`
        : "No se restauró ningún cliente.",
    count: count ?? 0,
  }
}

/** Conteos de uso del cliente (facturas + citas) para el dialog de archivado. */
export async function getClientUsageAction(
  id: string
): Promise<{ facturas: number; citas: number }> {
  const session = await requirePermission("clientes")
  const tenantId = session.tenantId
  if (!tenantId) return { facturas: 0, citas: 0 }

  const supabase = await createClient()
  const [factRes, citaRes] = await Promise.all([
    supabase
      .from("facturas")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("cliente_id", id),
    supabase
      .from("citas")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("cliente_id", id),
  ])
  return {
    facturas: factRes.count ?? 0,
    citas: citaRes.count ?? 0,
  }
}
