"use client"

import { useState, useTransition } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PhoneInput } from "@/components/ui/phone-input"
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
  createTrabajadorAction,
  updateTrabajadorAction,
  type ActionResult,
} from "@/app/(dashboard)/workers/actions"
import {
  normalizeTrabajador,
  trabajadorSchema,
  type TrabajadorInput,
} from "@/lib/validators/trabajador"
import type { Trabajador } from "@/types/database"

interface WorkerFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  trabajador?: Trabajador
  onSuccess?: () => void
}

export function WorkerFormDialog({
  open,
  onOpenChange,
  trabajador,
  onSuccess,
}: WorkerFormDialogProps) {
  const isEdit = Boolean(trabajador)
  const [isPending, startTransition] = useTransition()
  const [serverError, setServerError] = useState<string | null>(null)

  const form = useForm<TrabajadorInput>({
    resolver: zodResolver(trabajadorSchema),
    defaultValues: {
      nombre: trabajador?.nombre ?? "",
      email: trabajador?.email ?? "",
      telefono: trabajador?.telefono ?? "",
      comision_pct_servicio: trabajador
        ? String(trabajador.comision_pct_servicio ?? 0)
        : "0",
      comision_pct_producto: trabajador
        ? String(trabajador.comision_pct_producto ?? 0)
        : "0",
      activo: trabajador ? (trabajador.activo ? "true" : "false") : "true",
    },
  })

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      form.reset()
      setServerError(null)
    }
    onOpenChange(next)
  }

  const onSubmit = (data: TrabajadorInput) => {
    setServerError(null)
    const normalized = normalizeTrabajador(data)
    const fd = new FormData()
    fd.append("nombre", normalized.nombre)
    fd.append("email", normalized.email ?? "")
    fd.append("telefono", normalized.telefono ?? "")
    fd.append("comision_pct_servicio", normalized.comision_pct_servicio.toString())
    fd.append("comision_pct_producto", normalized.comision_pct_producto.toString())
    fd.append("activo", normalized.activo ? "true" : "false")

    startTransition(async () => {
      const result: ActionResult = isEdit
        ? await updateTrabajadorAction(trabajador!.id, fd)
        : await createTrabajadorAction(fd)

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
              form.setError(key as keyof TrabajadorInput, {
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
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Editar colaborador" : "Nuevo colaborador"}
          </DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Modifica los datos del colaborador."
              : "Completa los datos del nuevo colaborador."}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            id="trabajador-form"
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
                      placeholder="Nombre completo"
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
                name="email"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input
                        type="email"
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
                name="telefono"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <FormLabel>Teléfono</FormLabel>
                    <FormControl>
                      <PhoneInput
                        autoComplete="off"
                        disabled={isPending}
                        value={field.value ?? ""}
                        onChange={field.onChange}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="comision_pct_servicio"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>% por servicio</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        max="100"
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

              <FormField
                control={form.control}
                name="comision_pct_producto"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>% por producto</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        max="100"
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
            form="trabajador-form"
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
              "Crear colaborador"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
