"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import {
  getSession,
  hasPermission,
  requirePermissionForWrite,
} from "@/lib/auth/roles"
import {
  normalizeProducto,
  productoSchema,
} from "@/lib/validators/producto"
import {
  categoriaSchema,
  normalizeCategoria,
} from "@/lib/validators/categoria"
import type { InventarioCategoria, Producto } from "@/types/database"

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

// ----------------------------------------------------------------------------
// Productos
// ----------------------------------------------------------------------------

export type ProductoConCategoria = Producto & {
  categoria: { id: string; nombre: string; color: string } | null
}

export async function listProductosAction(): Promise<ProductoConCategoria[]> {
  const session = await getSession()
  const tenantId = session?.tenantId
  if (!tenantId) return []
  if (!(await hasPermission("inventory"))) return []
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("productos")
    .select(
      "*, categoria:inventory_categories(id, nombre, color)",
    )
    .eq("tenant_id", tenantId)
    .order("nombre", { ascending: true })
  if (error) {
    console.error("listProductosAction", error)
    return []
  }
  return (data ?? []) as unknown as ProductoConCategoria[]
}

export async function createProductoAction(
  formData: FormData,
): Promise<ActionResult> {
  const session = await requirePermissionForWrite("inventory")
  const tenantId = session.tenantId
  if (!tenantId) {
    return { ok: false, message: "No se pudo determinar el tenant." }
  }
  const parsed = productoSchema.safeParse(formDataToObject(formData))
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
  }
  const supabase = await createClient()
  const { error } = await supabase
    .from("productos")
    .insert({ ...normalizeProducto(parsed.data), tenant_id: tenantId })
  if (error) {
    console.error("createProductoAction", error)
    return { ok: false, message: error.message }
  }
  revalidatePath("/inventory")
  return { ok: true, message: "Producto creado." }
}

export async function updateProductoAction(
  id: string,
  formData: FormData,
): Promise<ActionResult> {
  const session = await requirePermissionForWrite("inventory")
  const tenantId = session.tenantId
  if (!tenantId) {
    return { ok: false, message: "No se pudo determinar el tenant." }
  }
  const parsed = productoSchema.safeParse(formDataToObject(formData))
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
  }
  const supabase = await createClient()
  const { error } = await supabase
    .from("productos")
    .update(normalizeProducto(parsed.data))
    .eq("id", id)
    .eq("tenant_id", tenantId)
  if (error) {
    console.error("updateProductoAction", error)
    return { ok: false, message: error.message }
  }
  revalidatePath("/inventory")
  return { ok: true, message: "Producto actualizado." }
}

export async function deleteProductoAction(id: string): Promise<ActionResult> {
  const session = await requirePermissionForWrite("inventory")
  const tenantId = session.tenantId
  if (!tenantId) {
    return { ok: false, message: "No se pudo determinar el tenant." }
  }
  const supabase = await createClient()
  const { error } = await supabase
    .from("productos")
    .delete()
    .eq("id", id)
    .eq("tenant_id", tenantId)
  if (error) {
    console.error("deleteProductoAction", error)
    return { ok: false, message: error.message }
  }
  revalidatePath("/inventory")
  return { ok: true, message: "Producto eliminado." }
}

// ----------------------------------------------------------------------------
// Categorías de inventario
// ----------------------------------------------------------------------------

export async function listCategoriasAction(): Promise<InventarioCategoria[]> {
  const session = await getSession()
  const tenantId = session?.tenantId
  if (!tenantId) return []
  if (!(await hasPermission("inventory"))) return []
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("inventory_categories")
    .select("*")
    .eq("tenant_id", tenantId)
    .order("nombre", { ascending: true })
  if (error) {
    console.error("listCategoriasAction", error)
    return []
  }
  return (data ?? []) as InventarioCategoria[]
}

export async function createCategoriaAction(
  formData: FormData,
): Promise<ActionResult> {
  const session = await requirePermissionForWrite("inventory")
  const tenantId = session.tenantId
  if (!tenantId) {
    return { ok: false, message: "No se pudo determinar el tenant." }
  }
  const parsed = categoriaSchema.safeParse(formDataToObject(formData))
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
  }
  const supabase = await createClient()
  const { error } = await supabase
    .from("inventory_categories")
    .insert({ ...normalizeCategoria(parsed.data), tenant_id: tenantId })
  if (error) {
    console.error("createCategoriaAction", error)
    return { ok: false, message: error.message }
  }
  revalidatePath("/inventory")
  return { ok: true, message: "Categoría creada." }
}

export async function updateCategoriaAction(
  id: string,
  formData: FormData,
): Promise<ActionResult> {
  const session = await requirePermissionForWrite("inventory")
  const tenantId = session.tenantId
  if (!tenantId) {
    return { ok: false, message: "No se pudo determinar el tenant." }
  }
  const parsed = categoriaSchema.safeParse(formDataToObject(formData))
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
  }
  const supabase = await createClient()
  const { error } = await supabase
    .from("inventory_categories")
    .update(normalizeCategoria(parsed.data))
    .eq("id", id)
    .eq("tenant_id", tenantId)
  if (error) {
    console.error("updateCategoriaAction", error)
    return { ok: false, message: error.message }
  }
  revalidatePath("/inventory")
  return { ok: true, message: "Categoría actualizada." }
}

export async function deleteCategoriaAction(id: string): Promise<ActionResult> {
  const session = await requirePermissionForWrite("inventory")
  const tenantId = session.tenantId
  if (!tenantId) {
    return { ok: false, message: "No se pudo determinar el tenant." }
  }
  const supabase = await createClient()
  // Pre-chequeo: ¿hay productos que la usen?
  const { count } = await supabase
    .from("productos")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", tenantId)
    .eq("category_id", id)
  if (typeof count === "number" && count > 0) {
    return {
      ok: false,
      message: `No se puede eliminar: hay ${count} producto(s) en esta categoría. Reasígnalos primero.`,
    }
  }
  const { error } = await supabase
    .from("inventory_categories")
    .delete()
    .eq("id", id)
    .eq("tenant_id", tenantId)
  if (error) {
    console.error("deleteCategoriaAction", error)
    return { ok: false, message: error.message }
  }
  revalidatePath("/inventory")
  return { ok: true, message: "Categoría eliminada." }
}
