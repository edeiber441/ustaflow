"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import {
  getSession,
  hasPermission,
  requirePermission,
  requirePermissionForWrite,
} from "@/lib/auth/roles"
import {
  normalizeTrabajador,
  trabajadorSchema,
} from "@/lib/validators/trabajador"
import type { Trabajador } from "@/types/database"

export type ActionResult = {
  ok: boolean
  message?: string
  fieldErrors?: Record<string, string[]>
}

function formDataToObject(formData: FormData): Record<string, string> {
  const obj: Record<string, string> = {}
  for (const [key, value] of formData.entries()) {
    obj[key] = typeof value === "string" ? value : ""
  }
  return obj
}

function fieldErrorsFromZod(error: unknown): Record<string, string[]> {
  if (error && typeof error === "object" && "flatten" in error) {
    return (
      error as { flatten: () => { fieldErrors: Record<string, string[]> } }
    ).flatten().fieldErrors
  }
  return {}
}

export async function listTrabajadoresAction(): Promise<Trabajador[]> {
  const session = await getSession()
  const tenantId = session?.tenantId
  if (!tenantId) return []
  if (!(await hasPermission("workers"))) return []
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("trabajadores")
    .select("*")
    .eq("tenant_id", tenantId)
    .order("nombre", { ascending: true })
  if (error) {
    console.error("listTrabajadoresAction", error)
    return []
  }
  return (data ?? []) as Trabajador[]
}

/**
 * Devuelve el Trabajador del propio usuario (vinculado por user_id).
 * Útil para que un Worker consulte SU propio registro y comisiones
 * sin ver a los demás.
 */
export async function getMiTrabajadorAction(): Promise<Trabajador | null> {
  const session = await requirePermission("workers")
  if (!session.userId) return null
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("trabajadores")
    .select("*")
    .eq("user_id", session.userId)
    .maybeSingle()
  if (error) {
    console.error("getMiTrabajadorAction", error)
    return null
  }
  return (data ?? null) as Trabajador | null
}

export async function createTrabajadorAction(
  formData: FormData,
): Promise<ActionResult> {
  const session = await requirePermissionForWrite("workers")
  const tenantId = session.tenantId
  if (!tenantId) {
    return { ok: false, message: "No se pudo determinar el tenant." }
  }
  const parsed = trabajadorSchema.safeParse(formDataToObject(formData))
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
  }
  const supabase = await createClient()
  const { error } = await supabase
    .from("trabajadores")
    .insert({ ...normalizeTrabajador(parsed.data), tenant_id: tenantId })
  if (error) {
    console.error("createTrabajadorAction", error)
    return { ok: false, message: error.message }
  }
  revalidatePath("/workers")
  return { ok: true, message: "Colaborador creado." }
}

export async function updateTrabajadorAction(
  id: string,
  formData: FormData,
): Promise<ActionResult> {
  const session = await requirePermissionForWrite("workers")
  const tenantId = session.tenantId
  if (!tenantId) {
    return { ok: false, message: "No se pudo determinar el tenant." }
  }
  const parsed = trabajadorSchema.safeParse(formDataToObject(formData))
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
  }
  const supabase = await createClient()
  const { error } = await supabase
    .from("trabajadores")
    .update(normalizeTrabajador(parsed.data))
    .eq("id", id)
    .eq("tenant_id", tenantId)
  if (error) {
    console.error("updateTrabajadorAction", error)
    return { ok: false, message: error.message }
  }
  revalidatePath("/workers")
  return { ok: true, message: "Colaborador actualizado." }
}

export async function deleteTrabajadorAction(id: string): Promise<ActionResult> {
  const session = await requirePermissionForWrite("workers")
  const tenantId = session.tenantId
  if (!tenantId) {
    return { ok: false, message: "No se pudo determinar el tenant." }
  }
  const supabase = await createClient()
  const { error } = await supabase
    .from("trabajadores")
    .delete()
    .eq("id", id)
    .eq("tenant_id", tenantId)
  if (error) {
    console.error("deleteTrabajadorAction", error)
    if (error.code === "23503") {
      return {
        ok: false,
        message:
          "No se puede eliminar el colaborador porque tiene citas o líneas de factura asociadas. Marca al colaborador como 'Inactivo' en su lugar.",
      }
    }
    return { ok: false, message: error.message }
  }
  revalidatePath("/workers")
  return { ok: true, message: "Colaborador eliminado." }
}

/** Conteos de uso del colaborador (citas + líneas de factura) para el dialog de borrado. */
export async function getWorkerUsageAction(
  id: string
): Promise<{ citas: number; lineas: number }> {
  const session = await getSession()
  const tenantId = session?.tenantId
  if (!tenantId) return { citas: 0, lineas: 0 }
  if (!(await hasPermission("workers"))) return { citas: 0, lineas: 0 }

  const supabase = await createClient()
  const [citaRes, lineaRes] = await Promise.all([
    supabase
      .from("citas")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("trabajador_id", id),
    supabase
      .from("factura_lineas")
      .select("id", { count: "exact", head: true })
      .eq("trabajador_id", id),
  ])
  return {
    citas: citaRes.count ?? 0,
    lineas: lineaRes.count ?? 0,
  }
}
