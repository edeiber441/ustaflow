"use client"

import { useState, useTransition } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { format } from "date-fns"
import { Loader2, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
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
  createCitaAction,
  updateCitaAction,
  type ActionResult,
} from "@/app/(dashboard)/calendar/actions"
import { citaSchema, type CitaInput } from "@/lib/validators/cita"
import type { Cita } from "@/types/database"
import { DeleteAppointmentDialog } from "@/components/calendar/delete-appointment-dialog"

interface AppointmentFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  cita?: Cita
  initialDate?: Date
  initialHour?: number
  clientes: { id: string; nombre: string }[]
  onSaved?: () => void
}

const ESTADO_OPTIONS = [
  { value: "agendada", label: "Agendada" },
  { value: "completada", label: "Completada" },
  { value: "cancelada", label: "Cancelada" },
  { value: "no_asistio", label: "No asistió" },
] as const

function ymd(d: Date): string {
  return format(d, "yyyy-MM-dd")
}

function timeOf(iso: string): string {
  return format(new Date(iso), "HH:mm")
}

export function AppointmentFormDialog({
  open,
  onOpenChange,
  cita,
  initialDate,
  initialHour,
  clientes,
  onSaved,
}: AppointmentFormDialogProps) {
  const isEdit = Boolean(cita)
  const [isPending, startTransition] = useTransition()
  const [serverError, setServerError] = useState<string | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const defaultValues: CitaInput = cita
    ? {
        fecha: format(new Date(cita.fecha_hora_inicio), "yyyy-MM-dd"),
        horaInicio: timeOf(cita.fecha_hora_inicio),
        horaFin: timeOf(cita.fecha_hora_fin),
        clienteId: cita.cliente_id ?? undefined,
        estado: cita.estado,
        titulo: "",
        notas: "",
      }
    : {
        fecha: initialDate ? ymd(initialDate) : ymd(new Date()),
        horaInicio: initialHour != null
          ? `${String(initialHour).padStart(2, "0")}:00`
          : "09:00",
        horaFin: initialHour != null
          ? `${String(Math.min(23, initialHour + 1)).padStart(2, "0")}:00`
          : "10:00",
        clienteId: undefined,
        estado: "agendada",
        titulo: "",
        notas: "",
      }

  const form = useForm<CitaInput>({
    resolver: zodResolver(citaSchema),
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

  const onSubmit = (data: CitaInput) => {
    setServerError(null)
    const fd = new FormData()
    fd.append("fecha", data.fecha)
    fd.append("horaInicio", data.horaInicio)
    fd.append("horaFin", data.horaFin)
    if (data.clienteId) fd.append("clienteId", data.clienteId)
    fd.append("estado", data.estado)
    if (data.titulo) fd.append("titulo", data.titulo)
    if (data.notas) fd.append("notas", data.notas)

    startTransition(async () => {
      const result: ActionResult = isEdit
        ? await updateCitaAction(cita!.id, fd)
        : await createCitaAction(fd)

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
              form.setError(key as keyof CitaInput, { message: value[0] })
            }
          }
        }
      }
    })
  }

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{isEdit ? "Editar cita" : "Nueva cita"}</DialogTitle>
            <DialogDescription>
              {isEdit
                ? "Modifica los datos de la cita."
                : "Completa los datos para agendar una nueva cita."}
            </DialogDescription>
          </DialogHeader>

          <Form {...form}>
            <form
              id="cita-form"
              onSubmit={form.handleSubmit(onSubmit)}
              className="space-y-4"
            >
              <FormField
                control={form.control}
                name="clienteId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Cliente (opcional)</FormLabel>
                    <Select
                      onValueChange={(v) => field.onChange(v === "__none__" ? undefined : v)}
                      value={field.value ?? "__none__"}
                      disabled={isPending}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Selecciona un cliente" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="__none__">— Sin cliente —</SelectItem>
                        {clientes.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.nombre}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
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

              <div className="grid grid-cols-2 gap-3">
                <FormField
                  control={form.control}
                  name="horaInicio"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Hora inicio</FormLabel>
                      <FormControl>
                        <Input type="time" disabled={isPending} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="horaFin"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Hora fin</FormLabel>
                      <FormControl>
                        <Input type="time" disabled={isPending} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="estado"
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
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {ESTADO_OPTIONS.map((o) => (
                          <SelectItem key={o.value} value={o.value}>
                            {o.label}
                          </SelectItem>
                        ))}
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
              <Button type="submit" form="cita-form" disabled={isPending}>
                {isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Guardando…
                  </>
                ) : isEdit ? (
                  "Guardar cambios"
                ) : (
                  "Crear cita"
                )}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {isEdit && cita ? (
        <DeleteAppointmentDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          citaId={cita.id}
          onDeleted={() => {
            onSaved?.()
            handleOpenChange(false)
          }}
        />
      ) : null}
    </>
  )
}
