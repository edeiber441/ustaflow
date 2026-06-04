"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import {
  getSession,
  hasPermission,
  requirePermissionForWrite,
} from "@/lib/auth/roles"
import {
  normalizeServicio,
  servicioSchema,
} from "@/lib/validators/servicio"
import type { Servicio } from "@/types/database"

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

export async function listServiciosAction(): Promise<Servicio[]> {
  const session = await getSession()
  const tenantId = session?.tenantId
  if (!tenantId) return []
  if (!(await hasPermission("services"))) return []
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("servicios")
    .select("*")
    .eq("tenant_id", tenantId)
    .order("nombre", { ascending: true })
  if (error) {
    console.error("listServiciosAction", error)
    return []
  }
  return (data ?? []) as Servicio[]
}

export async function createServicioAction(
  formData: FormData,
): Promise<ActionResult> {
  const session = await requirePermissionForWrite("services")
  const tenantId = session.tenantId
  if (!tenantId) {
    return { ok: false, message: "No se pudo determinar el tenant." }
  }
  const parsed = servicioSchema.safeParse(formDataToObject(formData))
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
  }
  const supabase = await createClient()
  const { error } = await supabase
    .from("servicios")
    .insert({ ...normalizeServicio(parsed.data), tenant_id: tenantId })
  if (error) {
    console.error("createServicioAction", error)
    return { ok: false, message: error.message }
  }
  revalidatePath("/services")
  return { ok: true, message: "Servicio creado." }
}

export async function updateServicioAction(
  id: string,
  formData: FormData,
): Promise<ActionResult> {
  const session = await requirePermissionForWrite("services")
  const tenantId = session.tenantId
  if (!tenantId) {
    return { ok: false, message: "No se pudo determinar el tenant." }
  }
  const parsed = servicioSchema.safeParse(formDataToObject(formData))
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
  }
  const supabase = await createClient()
  const { error } = await supabase
    .from("servicios")
    .update(normalizeServicio(parsed.data))
    .eq("id", id)
    .eq("tenant_id", tenantId)
  if (error) {
    console.error("updateServicioAction", error)
    return { ok: false, message: error.message }
  }
  revalidatePath("/services")
  return { ok: true, message: "Servicio actualizado." }
}

export async function deleteServicioAction(id: string): Promise<ActionResult> {
  const session = await requirePermissionForWrite("services")
  const tenantId = session.tenantId
  if (!tenantId) {
    return { ok: false, message: "No se pudo determinar el tenant." }
  }
  const supabase = await createClient()
  const { error } = await supabase
    .from("servicios")
    .delete()
    .eq("id", id)
    .eq("tenant_id", tenantId)
  if (error) {
    console.error("deleteServicioAction", error)
    return { ok: false, message: error.message }
  }
  revalidatePath("/services")
  return { ok: true, message: "Servicio eliminado." }
}
