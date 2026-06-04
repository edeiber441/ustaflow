"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { requirePermission, requirePermissionForWrite } from "@/lib/auth/roles"
import { clienteSchema, normalizeCliente } from "@/lib/validators/client"
import type { Cliente } from "@/types/database"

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

export async function listClientes(): Promise<Cliente[]> {
  const session = await requirePermission("clientes")
  const tenantId = session.tenantId
  if (!tenantId) return []
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("clientes")
    .select("*")
    .eq("tenant_id", tenantId)
    .order("nombre", { ascending: true })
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
  const session = await requirePermissionForWrite("clientes")
  const tenantId = session.tenantId
  if (!tenantId) return { ok: false, message: "No se pudo determinar el tenant." }

  const supabase = await createClient()
  const { error } = await supabase
    .from("clientes")
    .delete()
    .eq("id", id)
    .eq("tenant_id", tenantId)

  if (error) {
    return { ok: false, message: error.message }
  }

  revalidatePath("/clients")
  return { ok: true, message: "Cliente eliminado." }
}
