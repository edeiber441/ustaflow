"use client"

import { useRef, useState, useTransition } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { ImageIcon, Loader2, Trash2, Upload } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  createProductoAction,
  removeProductImageAction,
  updateProductoAction,
  uploadProductImageAction,
  type ActionResult,
} from "@/app/(dashboard)/inventory/actions"
import {
  normalizeProducto,
  productoSchema,
  type ProductoInput,
} from "@/lib/validators/producto"
import { validateProductImageFile } from "@/lib/validators/product-image"
import type { InventarioCategoria, Producto } from "@/types/database"

interface ProductFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  producto?: Producto
  categorias: InventarioCategoria[]
  onSuccess?: () => void
}

const NO_CATEGORY = "__none__"

export function ProductFormDialog({
  open,
  onOpenChange,
  producto,
  categorias,
  onSuccess,
}: ProductFormDialogProps) {
  const isEdit = Boolean(producto)
  const [isPending, startTransition] = useTransition()
  const [serverError, setServerError] = useState<string | null>(null)
  // Imagen: estado local separado del form (la URL cambia asíncronamente
  // cuando el Owner sube/quita la imagen, sin re-renderizar todo el form).
  // En modo "nuevo" todavía no hay productId, así que `localImageUrl` se
  // sincroniza con el form `imagen_url` después de crear.
  const [localImageUrl, setLocalImageUrl] = useState<string | null>(
    producto?.imagen_url ?? null,
  )
  const [isUploadingImage, setIsUploadingImage] = useState(false)
  const [isRemovingImage, setIsRemovingImage] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const form = useForm<ProductoInput>({
    resolver: zodResolver(productoSchema),
    defaultValues: {
      nombre: producto?.nombre ?? "",
      sku: producto?.sku ?? "",
      precio: producto ? String(producto.precio) : "",
      stock: producto ? String(producto.stock) : "0",
      descripcion: producto?.descripcion ?? "",
      activo: producto ? (producto.activo ? "true" : "false") : "true",
      category_id: producto?.category_id ?? "",
      imagen_url: producto?.imagen_url ?? "",
    },
  })

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      form.reset()
      setServerError(null)
      setLocalImageUrl(producto?.imagen_url ?? null)
    }
    onOpenChange(next)
  }

  const onSubmit = (data: ProductoInput) => {
    setServerError(null)
    // Para "nuevo producto" la imagen subida en preview es la URL
    // que tenemos en localImageUrl; para "editar" es la misma que ya
    // está en data.imagen_url. Forzamos el valor del form a alinearse
    // con el estado local en caso de que el usuario haya subido pero
    // aún no haya hecho submit.
    const finalImageUrl = localImageUrl ?? null
    const merged: ProductoInput = {
      ...data,
      imagen_url: finalImageUrl ?? "",
    }
    const normalized = normalizeProducto(merged)
    const fd = new FormData()
    fd.append("nombre", normalized.nombre)
    fd.append("sku", normalized.sku ?? "")
    fd.append("precio", normalized.precio.toString())
    fd.append("stock", normalized.stock.toString())
    fd.append("descripcion", normalized.descripcion ?? "")
    fd.append("activo", normalized.activo ? "true" : "false")
    if (normalized.category_id) {
      fd.append("category_id", normalized.category_id)
    }
    fd.append("imagen_url", normalized.imagen_url ?? "")

    startTransition(async () => {
      const result: ActionResult = isEdit
        ? await updateProductoAction(producto!.id, fd)
        : await createProductoAction(fd)

      if (result.ok) {
        toast.success(result.message || "Guardado")
        form.reset()
        onOpenChange(false)
        onSuccess?.()
      } else {
        if (result.message) {
          setServerError(result.message)
          toast.error(result.message)
        }
        if (result.fieldErrors) {
          for (const [key, value] of Object.entries(result.fieldErrors)) {
            if (value?.[0]) {
              form.setError(key as keyof ProductoInput, {
                message: value[0],
              })
            }
          }
        }
      }
    })
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const validation = validateProductImageFile(file)
    if (!validation.ok) {
      toast.error(validation.error)
      e.target.value = ""
      return
    }
    if (!producto?.id) {
      // En modo "nuevo" no podemos subir todavía: el path del bucket
      // es `productos/<tenantId>/<productId>.<ext>` y productId sólo
      // existe tras crear la fila. Pedimos al Owner crear el producto
      // primero y luego reabrir el dialog para subir la imagen.
      toast.info(
        "Crea el producto primero y luego sube la imagen desde el dialog de edición.",
      )
      e.target.value = ""
      return
    }
    const fd = new FormData()
    fd.append("file", file)
    setIsUploadingImage(true)
    startTransition(async () => {
      const result = await uploadProductImageAction(producto.id, fd)
      setIsUploadingImage(false)
      e.target.value = ""
      if (result.ok && result.url) {
        setLocalImageUrl(result.url)
        toast.success(result.message ?? "Imagen subida.")
      } else {
        toast.error(result.message ?? "Error al subir la imagen.")
      }
    })
  }

  const handleRemoveImage = () => {
    if (!producto?.id) {
      // En modo "nuevo" no hay imagen subida, sólo limpiamos el
      // estado local (no debería pasar porque el botón está oculto
      // cuando localImageUrl es null, pero por si acaso).
      setLocalImageUrl(null)
      return
    }
    setIsRemovingImage(true)
    startTransition(async () => {
      const result = await removeProductImageAction(producto.id)
      setIsRemovingImage(false)
      if (result.ok) {
        setLocalImageUrl(null)
        toast.success(result.message ?? "Imagen eliminada.")
      } else {
        toast.error(result.message ?? "Error al eliminar la imagen.")
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Editar producto" : "Nuevo producto"}
          </DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Modifica los datos del producto."
              : "Completa los datos del nuevo producto."}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            id="producto-form"
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-4"
          >
            <FormField
              control={form.control}
              name="nombre"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nombre</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="Nombre del producto"
                      autoComplete="off"
                      disabled={isPending}
                      {...field}
                      value={field.value ?? ""}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="sku"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>SKU</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Opcional"
                        autoComplete="off"
                        disabled={isPending}
                        {...field}
                        value={field.value ?? ""}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="category_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Categoría</FormLabel>
                    <Select
                      onValueChange={(v) =>
                        field.onChange(v === NO_CATEGORY ? "" : v)
                      }
                      value={field.value || NO_CATEGORY}
                      disabled={isPending}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Sin categoría" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value={NO_CATEGORY}>
                          Sin categoría
                        </SelectItem>
                        {categorias.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            <span className="inline-flex items-center gap-2">
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: c.color }}
                                aria-hidden
                              />
                              {c.nombre}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="precio"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Precio (COP)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        disabled={isPending}
                        {...field}
                        value={field.value ?? ""}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="stock"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Stock</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        placeholder="0"
                        disabled={isPending}
                        {...field}
                        value={field.value ?? ""}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="descripcion"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Descripción</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Detalles del producto…"
                      rows={3}
                      disabled={isPending}
                      {...field}
                      value={field.value ?? ""}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Imagen del producto (migración 028) */}
            <div className="space-y-2 rounded-md border border-dashed bg-muted/30 p-3">
              <p className="text-xs font-medium text-foreground">
                Imagen del producto (opcional)
              </p>
              <p className="text-xs text-muted-foreground">
                PNG, JPG o WebP. Máximo 5 MB. Se mostrará en el catálogo
                público.
              </p>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-surface-container-low">
                  {localImageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={localImageUrl}
                      alt="Imagen del producto"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="h-8 w-8 text-muted-foreground" />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploadingImage || isRemovingImage}
                  >
                    {isUploadingImage ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                    {localImageUrl ? "Cambiar imagen" : "Subir imagen"}
                  </Button>
                  {localImageUrl ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleRemoveImage}
                      disabled={isUploadingImage || isRemovingImage}
                      className="text-muted-foreground"
                    >
                      {isRemovingImage ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                      Quitar
                    </Button>
                  ) : null}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </div>
              </div>
            </div>

            <FormField
              control={form.control}
              name="activo"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Estado</FormLabel>
                  <Select
                    onValueChange={field.onChange}
                    value={field.value}
                    disabled={isPending}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Selecciona…" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="true">Activo</SelectItem>
                      <SelectItem value="false">Inactivo</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {serverError ? (
              <p
                role="alert"
                className="rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive"
              >
                {serverError}
              </p>
            ) : null}
          </form>
        </Form>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={isPending}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            form="producto-form"
            disabled={isPending}
          >
            {isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Guardando…
              </>
            ) : isEdit ? (
              "Guardar cambios"
            ) : (
              "Crear producto"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
