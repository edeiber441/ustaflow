"use client"

import { useState, useTransition } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2 } from "lucide-react"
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
  createServicioAction,
  updateServicioAction,
  type ActionResult,
} from "@/app/(dashboard)/services/actions"
import {
  normalizeServicio,
  servicioSchema,
  type ServicioInput,
} from "@/lib/validators/servicio"
import type { Servicio } from "@/types/database"

interface ServiceFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  servicio?: Servicio
  onSuccess?: () => void
}

export function ServiceFormDialog({
  open,
  onOpenChange,
  servicio,
  onSuccess,
}: ServiceFormDialogProps) {
  const isEdit = Boolean(servicio)
  const [isPending, startTransition] = useTransition()
  const [serverError, setServerError] = useState<string | null>(null)

  const form = useForm<ServicioInput>({
    resolver: zodResolver(servicioSchema),
    defaultValues: {
      nombre: servicio?.nombre ?? "",
      precio: servicio ? String(servicio.precio) : "",
      duracion_min:
        servicio?.duracion_min != null ? String(servicio.duracion_min) : "",
      descripcion: servicio?.descripcion ?? "",
      activo: servicio ? (servicio.activo ? "true" : "false") : "true",
    },
  })

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      form.reset()
      setServerError(null)
    }
    onOpenChange(next)
  }

  const onSubmit = (data: ServicioInput) => {
    setServerError(null)
    const normalized = normalizeServicio(data)
    const fd = new FormData()
    fd.append("nombre", normalized.nombre)
    fd.append("precio", normalized.precio.toString())
    fd.append(
      "duracion_min",
      normalized.duracion_min != null ? String(normalized.duracion_min) : "",
    )
    fd.append("descripcion", normalized.descripcion ?? "")
    fd.append("activo", normalized.activo ? "true" : "false")

    startTransition(async () => {
      const result: ActionResult = isEdit
        ? await updateServicioAction(servicio!.id, fd)
        : await createServicioAction(fd)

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
              form.setError(key as keyof ServicioInput, {
                message: value[0],
              })
            }
          }
        }
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Editar servicio" : "Nuevo servicio"}
          </DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Modifica los datos del servicio."
              : "Completa los datos del nuevo servicio."}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            id="servicio-form"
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
                      placeholder="Nombre del servicio"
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
                name="duracion_min"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Duración (min, opcional)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        inputMode="numeric"
                        step="1"
                        min="1"
                        max="1440"
                        placeholder="30"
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
                      placeholder="Descripción del servicio"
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
            form="servicio-form"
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
              "Crear servicio"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
