"use client"

import { useState, useTransition } from "react"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { format } from "date-fns"
import { ArrowDownCircle, ArrowUpCircle, Loader2, Trash2 } from "lucide-react"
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
import { cn } from "@/lib/utils"
import {
  createMovimientoAction,
  updateMovimientoAction,
  type ActionResult,
} from "@/app/(dashboard)/finances/actions"
import {
  movimientoSchema,
  type MovimientoInput,
} from "@/lib/validators/finanza"
import type { Movimiento } from "@/types/database"
import { DeleteMovementDialog } from "@/components/finances/delete-movement-dialog"

interface MovementFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  movimiento?: Movimiento
  onSaved?: () => void
}

const TIPO_OPTIONS = [
  { value: "ingreso", label: "Ingreso", icon: ArrowUpCircle, color: "text-emerald-600" },
  { value: "gasto", label: "Gasto", icon: ArrowDownCircle, color: "text-rose-600" },
] as const

function todayISO(): string {
  return format(new Date(), "yyyy-MM-dd")
}

export function MovementFormDialog({
  open,
  onOpenChange,
  movimiento,
  onSaved,
}: MovementFormDialogProps) {
  const isEdit = Boolean(movimiento)
  const [isPending, startTransition] = useTransition()
  const [serverError, setServerError] = useState<string | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const defaultValues: MovimientoInput = movimiento
    ? {
        tipo: movimiento.tipo,
        monto: String(movimiento.monto),
        fecha: movimiento.fecha,
        descripcion: movimiento.descripcion ?? "",
      }
    : {
        tipo: "gasto",
        monto: "",
        fecha: todayISO(),
        descripcion: "",
      }

  const form = useForm<MovimientoInput>({
    resolver: zodResolver(movimientoSchema),
    defaultValues,
  })

  const reset = () => {
    form.reset(defaultValues)
    setServerError(null)
  }

  const handleOpenChange = (next: boolean) => {
    if (!next) reset()
    onOpenChange(next)
  }

  const onSubmit = (data: MovimientoInput) => {
    setServerError(null)
    const fd = new FormData()
    fd.append("tipo", data.tipo)
    fd.append("monto", data.monto)
    fd.append("fecha", data.fecha)
    if (data.descripcion && data.descripcion.length > 0) {
      fd.append("descripcion", data.descripcion)
    }

    startTransition(async () => {
      const result: ActionResult = isEdit
        ? await updateMovimientoAction(movimiento!.id, fd)
        : await createMovimientoAction(fd)

      if (result.ok) {
        toast.success(result.message || "Guardado")
        onSaved?.()
        handleOpenChange(false)
      } else {
        if (result.message) {
          setServerError(result.message)
          toast.error(result.message)
        }
        if (result.fieldErrors) {
          for (const [key, value] of Object.entries(result.fieldErrors)) {
            if (value?.[0]) {
              form.setError(key as keyof MovimientoInput, { message: value[0] })
            }
          }
        }
      }
    })
  }

  const tipo = useWatch({ control: form.control, name: "tipo" })
  const tipoConfig = TIPO_OPTIONS.find((o) => o.value === tipo)

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {isEdit ? "Editar movimiento" : "Nuevo movimiento"}
            </DialogTitle>
            <DialogDescription>
              {isEdit
                ? "Modifica los datos del movimiento."
                : "Registra un ingreso o gasto de tu negocio."}
            </DialogDescription>
          </DialogHeader>

          <Form {...form}>
            <form
              id="movimiento-form"
              onSubmit={form.handleSubmit(onSubmit)}
              className="space-y-4"
            >
              <FormField
                control={form.control}
                name="tipo"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Tipo</FormLabel>
                    <div className="grid grid-cols-2 gap-2">
                      {TIPO_OPTIONS.map((opt) => {
                        const Icon = opt.icon
                        const active = field.value === opt.value
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => field.onChange(opt.value)}
                            disabled={isPending}
                            className={cn(
                              "flex items-center justify-center gap-2 rounded-md border bg-background px-3 py-2 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
                              active && "border-foreground/40 bg-foreground/5"
                            )}
                            aria-pressed={active}
                          >
                            <Icon className={cn("h-4 w-4", opt.color)} />
                            {opt.label}
                          </button>
                        )
                      })}
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-2 gap-3">
                <FormField
                  control={form.control}
                  name="monto"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Monto</FormLabel>
                      <FormControl>
                        <Input
                          type="text"
                          inputMode="decimal"
                          placeholder="0"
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
                  name="fecha"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Fecha</FormLabel>
                      <FormControl>
                        <Input type="date" disabled={isPending} {...field} />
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
                    <FormLabel>Descripción (opcional)</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder={
                          tipoConfig?.value === "ingreso"
                            ? "Ej: Venta del día"
                            : "Ej: Pago de arriendo"
                        }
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

          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            {isEdit ? (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setDeleteOpen(true)}
                disabled={isPending}
                className="sm:mr-auto"
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Eliminar
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleOpenChange(false)}
                disabled={isPending}
              >
                Cancelar
              </Button>
              <Button type="submit" form="movimiento-form" disabled={isPending}>
                {isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Guardando…
                  </>
                ) : isEdit ? (
                  "Guardar cambios"
                ) : (
                  "Crear movimiento"
                )}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {isEdit && movimiento ? (
        <DeleteMovementDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          movimientoId={movimiento.id}
          onDeleted={() => {
            onSaved?.()
            handleOpenChange(false)
          }}
        />
      ) : null}
    </>
  )
}
