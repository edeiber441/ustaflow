import { headers } from "next/headers"

import { requirePermission } from "@/lib/auth/roles"
import { PageHeader } from "@/components/shared/page-header"
import { ProductsTable } from "@/components/inventory/products-table"
import { CategoriesSection } from "@/components/inventory/categories-section"
import { getCurrentTenant } from "@/lib/auth/membership-server"
import { listCategoriasAction, listProductosAction } from "./actions"

export const metadata = {
  title: "Inventario · UstaFlow",
}

export default async function InventoryPage() {
  await requirePermission("inventory")
  const tenant = await getCurrentTenant()
  const [productos, categorias] = await Promise.all([
    listProductosAction(),
    listCategoriasAction(),
  ])

  // URL absoluta del catálogo público: la construimos con headers() para
  // que el botón "Ver catálogo" apunte al host actual (localhost en dev,
  // Vercel en prod). FIX migración 028: preferimos el slug legible y
  // caemos al UUID si la columna aún no fue poblada.
  let catalogoUrl = ""
  if (tenant?.id) {
    const h = await headers()
    const host = h.get("x-forwarded-host") ?? h.get("host")
    const proto = h.get("x-forwarded-proto") ?? "http"
    const origin = host ? `${proto}://${host}` : ""
    const segment = tenant.catalogo_slug?.trim() || tenant.id
    catalogoUrl = origin ? `${origin}/catalogo/${segment}` : ""
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Inventario"
        description="Gestiona los productos que vendes: SKU, precio, stock, categoría y descripción."
      />
      <ProductsTable
        initialProductos={productos}
        initialCategorias={categorias}
        catalogoUrl={catalogoUrl}
      />
      <CategoriesSection initialCategorias={categorias} />
    </div>
  )
}
