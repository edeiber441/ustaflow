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
import {
  extensionForMime,
  validateProductImageFile,
} from "@/lib/validators/product-image"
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

// ----------------------------------------------------------------------------
// Imágenes de producto (Supabase Storage bucket `productos`, migración 028)
// ----------------------------------------------------------------------------
//
// Path: `productos/<tenantId>/<productId>.<ext>`.
//  - `<tenantId>` para que RLS del bucket (migración 028) sólo permita
//    que los miembros del propio tenant suban/lean archivos en su carpeta.
//  - `<productId>` para que cada imagen tenga un nombre estable. Si el
//    Owner sube una imagen nueva, SOBREESCRIBIMOS el mismo path (Supabase
//    Storage no es inmutable, es upsert por convención).
//
// La URL pública devuelta es la que se guarda en `productos.imagen_url`.

/**
 * Sube una imagen de producto al bucket `productos` y devuelve la URL
 * pública lista para guardar en `productos.imagen_url`.
 *
 * NO toca la fila del producto — el caller debe persistir la URL
 * después (típicamente concatenando con el `createProductoAction` /
 * `updateProductoAction` existente). Esto permite preview antes de
 * guardar y atomicidad: si la creación del producto falla, no quedan
 * archivos huérfanos en Storage (o sí, pero el Owner puede reintentar).
 */
export async function uploadProductImageAction(
  productId: string,
  formData: FormData,
): Promise<ActionResult & { url?: string }> {
  const session = await requirePermissionForWrite("inventory")
  const tenantId = session.tenantId
  if (!tenantId) {
    return { ok: false, message: "No se pudo determinar el tenant." }
  }

  const file = formData.get("file")
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, message: "No se recibió ningún archivo." }
  }

  // Validación cliente + server: tamaño y mime.
  const v = validateProductImageFile(file)
  if (!v.ok) return { ok: false, message: v.error }

  const ext = extensionForMime(file.type)
  if (!ext) {
    return { ok: false, message: "Tipo de archivo no soportado." }
  }

  // Validación defensiva del productId: el caller ya nos lo pasó, pero
  // nos aseguramos de que sea un UUID antes de componer el path (evita
  // path traversal si alguien manipula el form).
  const UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  if (!UUID_RE.test(productId)) {
    return { ok: false, message: "ID de producto inválido." }
  }

  const path = `${tenantId}/${productId}.${ext}`

  const supabase = await createClient()
  // Convertimos a ArrayBuffer + Uint8Array para que el cliente
  // Supabase JS lo suba como Blob (en algunos navegadores el `File`
  // directo se queja del tipo MIME).
  const bytes = new Uint8Array(await file.arrayBuffer())
  const { error: upErr } = await supabase.storage
    .from("productos")
    .upload(path, bytes, {
      contentType: file.type,
      upsert: true,
      cacheControl: "3600",
    })
  if (upErr) {
    console.error("uploadProductImageAction", upErr)
    return { ok: false, message: `Error al subir: ${upErr.message}` }
  }

  const { data: pub } = supabase.storage
    .from("productos")
    .getPublicUrl(path)
  // `getPublicUrl` SIEMPRE devuelve `publicUrl` (el bucket es público).
  // Aún así, si por alguna razón viene vacío, fallamos explícito.
  if (!pub?.publicUrl) {
    return { ok: false, message: "No se pudo obtener la URL pública." }
  }

  revalidatePath("/inventory")
  return { ok: true, message: "Imagen subida.", url: pub.publicUrl }
}

/**
 * Elimina la imagen de un producto del bucket `productos` y pone
 * `imagen_url = NULL` en la fila.
 *
 * Idempotente: si el producto no tiene imagen, no hace nada y devuelve
 * `{ ok: true }`. Si el archivo en Storage ya no existe, el delete
 * falla con "not found" pero seguimos adelante y limpiamos la columna
 * — el producto queda consistente.
 */
export async function removeProductImageAction(
  productId: string,
): Promise<ActionResult> {
  const session = await requirePermissionForWrite("inventory")
  const tenantId = session.tenantId
  if (!tenantId) {
    return { ok: false, message: "No se pudo determinar el tenant." }
  }

  const UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  if (!UUID_RE.test(productId)) {
    return { ok: false, message: "ID de producto inválido." }
  }

  const supabase = await createClient()

  // Traemos la imagen actual para saber qué path borrar en Storage.
  const { data: row } = await supabase
    .from("productos")
    .select("imagen_url")
    .eq("id", productId)
    .eq("tenant_id", tenantId)
    .maybeSingle()

  if (row?.imagen_url) {
    // Extraemos el path del storage de la URL pública. Estructura:
    //   https://<host>/storage/v1/object/public/productos/<tenantId>/<productId>.<ext>
    // Tomamos todo lo que viene después de `/productos/`.
    const marker = "/productos/"
    const idx = row.imagen_url.indexOf(marker)
    const path =
      idx >= 0
        ? row.imagen_url.slice(idx + marker.length)
        : `${tenantId}/${productId}.jpg`
    const { error: rmErr } = await supabase.storage
      .from("productos")
      .remove([path])
    if (rmErr && !/not found/i.test(rmErr.message)) {
      console.error("removeProductImageAction (storage)", rmErr)
      // No abortamos: igual limpiamos la columna para que el producto
      // quede sin imagen. El archivo huérfano en Storage no es crítico
      // (es un bucket público) y se puede limpiar manualmente.
    }
  }

  const { error: upErr } = await supabase
    .from("productos")
    .update({ imagen_url: null })
    .eq("id", productId)
    .eq("tenant_id", tenantId)
  if (upErr) {
    console.error("removeProductImageAction (db)", upErr)
    return { ok: false, message: upErr.message }
  }

  revalidatePath("/inventory")
  return { ok: true, message: "Imagen eliminada." }
}
