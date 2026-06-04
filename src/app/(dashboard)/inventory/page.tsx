import { requirePermission } from "@/lib/auth/roles"
import { PageHeader } from "@/components/shared/page-header"
import { ProductsTable } from "@/components/inventory/products-table"
import { CategoriesSection } from "@/components/inventory/categories-section"
import { listCategoriasAction, listProductosAction } from "./actions"

export const metadata = {
  title: "Inventario · UstaFlow",
}

export default async function InventoryPage() {
  await requirePermission("inventory")
  const [productos, categorias] = await Promise.all([
    listProductosAction(),
    listCategoriasAction(),
  ])
  return (
    <div className="space-y-8">
      <PageHeader
        title="Inventario"
        description="Gestiona los productos que vendes: SKU, precio, stock, categoría y descripción."
      />
      <ProductsTable
        initialProductos={productos}
        initialCategorias={categorias}
      />
      <CategoriesSection initialCategorias={categorias} />
    </div>
  )
}
