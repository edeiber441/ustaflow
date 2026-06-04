"use client"

import { useState, useTransition } from "react"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2, Plus, Tags } from "lucide-react"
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
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import {
  createCategoriaAction,
  updateCategoriaAction,
  type ActionResult,
} from "@/app/(dashboard)/inventory/actions"
import {
  categoriaSchema,
  type CategoriaInput,
} from "@/lib/validators/categoria"
import type { InventarioCategoria } from "@/types/database"

interface CategoryFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  categoria?: InventarioCategoria
  onSuccess?: () => void
}

const COLOR_PRESETS = [
  "#6b7280", // gris
  "#0ea5e9", // sky
  "#10b981", // emerald
  "#f59e0b", // amber
  "#ef4444", // red
  "#a855f7", // purple
  "#ec4899", // pink
  "#14b8a6", // teal
  "#f97316", // orange
  "#8b5cf6", // violet
]

export function CategoryFormDialog({
  open,
  onOpenChange,
  categoria,
  onSuccess,
}: CategoryFormDialogProps) {
  const isEdit = Boolean(categoria)
  const [isPending, startTransition] = useTransition()
  const [serverError, setServerError] = useState<string | null>(null)

  const form = useForm<CategoriaInput>({
    resolver: zodResolver(categoriaSchema),
    defaultValues: {
      nombre: categoria?.nombre ?? "",
      color: categoria?.color ?? "#6b7280",
      descripcion: categoria?.descripcion ?? "",
    },
  })

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      form.reset()
      setServerError(null)
    }
    onOpenChange(next)
  }

  const onSubmit = (data: CategoriaInput) => {
    setServerError(null)
    const fd = new FormData()
    fd.append("nombre", data.nombre)
    fd.append("color", data.color)
    if (data.descripcion) fd.append("descripcion", data.descripcion)

    startTransition(async () => {
      const result: ActionResult = isEdit
        ? await updateCategoriaAction(categoria!.id, fd)
        : await createCategoriaAction(fd)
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
              form.setError(key as keyof CategoriaInput, {
                message: value[0],
              })
            }
          }
        }
      }
    })
  }

  const colorValue = useWatch({ control: form.control, name: "color" })

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline">
          <Plus className="mr-2 h-4 w-4" />
          Nueva categoría
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Tags className="h-5 w-5" />
            {isEdit ? "Editar categoría" : "Nueva categoría"}
          </DialogTitle>
          <DialogDescription>
            Agrupa tus productos para encontrarlos y filtrarlos más rápido.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            id="categoria-form"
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
                      placeholder="Ej: Cuidado facial"
                      autoComplete="off"
                      disabled={isPending}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="color"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Color</FormLabel>
                  <FormControl>
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={colorValue || "#6b7280"}
                          onChange={(e) => field.onChange(e.target.value)}
                          disabled={isPending}
                          className="h-10 w-14 cursor-pointer rounded-md border border-input bg-background p-0.5"
                          aria-label="Selector de color"
                        />
                        <Input
                          value={field.value ?? ""}
                          onChange={(e) => field.onChange(e.target.value)}
                          disabled={isPending}
                          placeholder="#6b7280"
                          className="font-mono"
                        />
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {COLOR_PRESETS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => field.onChange(c)}
                            disabled={isPending}
                            aria-label={`Color ${c}`}
                            className="h-6 w-6 rounded-md border border-border transition-transform hover:scale-110 disabled:opacity-50"
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                    </div>
                  </FormControl>
                  <FormDescription>
                    El color se mostrará como una etiqueta en los productos.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="descripcion"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Descripción (opcional)</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Notas internas sobre esta categoría…"
                      rows={2}
                      disabled={isPending}
                      {...field}
                      value={field.value ?? ""}
                    />
                  </FormControl>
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
          <Button type="submit" form="categoria-form" disabled={isPending}>
            {isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Guardando…
              </>
            ) : isEdit ? (
              "Guardar cambios"
            ) : (
              "Crear categoría"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
