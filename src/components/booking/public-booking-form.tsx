"use client"

import { useState, useTransition } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { addDays, format, startOfDay } from "date-fns"
import { CheckCircle2, Loader2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent } from "@/components/ui/card"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { cn } from "@/lib/utils"
import { publicBookingSchema, type PublicBookingInput } from "@/lib/validators/booking"
import { publicBookingAction, type PublicBookingResult } from "@/app/reservar/[token]/actions"

interface PublicBookingFormProps {
  token: string
  businessName: string
}

function todayISO(): string {
  return format(startOfDay(new Date()), "yyyy-MM-dd")
}

function minDateISO(daysAhead: number): string {
  return format(addDays(startOfDay(new Date()), daysAhead), "yyyy-MM-dd")
}

export function PublicBookingForm({ token, businessName }: PublicBookingFormProps) {
  const [isPending, startTransition] = useTransition()
  const [serverError, setServerError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  const form = useForm<PublicBookingInput>({
    resolver: zodResolver(publicBookingSchema),
    defaultValues: {
      nombre: "",
      email: "",
      telefono: "",
      fecha: "",
      horaInicio: "09:00",
      horaFin: "10:00",
      notas: "",
    },
  })

  const onSubmit = (data: PublicBookingInput) => {
    setServerError(null)
    const fd = new FormData()
    fd.append("nombre", data.nombre)
    fd.append("email", data.email)
    if (data.telefono) fd.append("telefono", data.telefono)
    fd.append("fecha", data.fecha)
    fd.append("horaInicio", data.horaInicio)
    fd.append("horaFin", data.horaFin)
    if (data.notas) fd.append("notas", data.notas)

    startTransition(async () => {
      const result: PublicBookingResult = await publicBookingAction(token, fd)
      if (result.ok) {
        setSuccess(true)
      } else {
        if (result.message) {
          setServerError(result.message)
        }
        if (result.fieldErrors) {
          for (const [key, value] of Object.entries(result.fieldErrors)) {
            if (value?.[0]) {
              form.setError(key as keyof PublicBookingInput, {
                message: value[0],
              })
            }
          }
        }
      }
    })
  }

  if (success) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
          <CheckCircle2 className="h-12 w-12 text-emerald-600" />
          <h2 className="text-xl font-semibold">¡Cita agendada!</h2>
          <p className="max-w-sm text-sm text-muted-foreground">
            Te contactaremos pronto para confirmar los detalles. Si necesitas
            cambiar algo, responde al correo o WhatsApp que te enviaremos.
          </p>
        </CardContent>
      </Card>
    )
  }

  // Atajos de fecha: hoy / mañana / en 3 días
  const shortcuts = [
    { label: "Hoy", value: todayISO(), disabled: false },
    { label: "Mañana", value: minDateISO(1), disabled: false },
    { label: "En 3 días", value: minDateISO(3), disabled: false },
    { label: "En 1 semana", value: minDateISO(7), disabled: false },
  ]

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="space-y-4"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="nombre"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Tu nombre</FormLabel>
                <FormControl>
                  <Input
                    placeholder="María González"
                    autoComplete="name"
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
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Email</FormLabel>
                <FormControl>
                  <Input
                    type="email"
                    placeholder="tu@email.com"
                    autoComplete="email"
                    disabled={isPending}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <FormField
          control={form.control}
          name="telefono"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Teléfono (opcional)</FormLabel>
              <FormControl>
                <Input
                  type="tel"
                  placeholder="+57 300 000 0000"
                  autoComplete="tel"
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
              <FormLabel>Día</FormLabel>
              <FormControl>
                <Input
                  type="date"
                  min={todayISO()}
                  disabled={isPending}
                  {...field}
                />
              </FormControl>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {shortcuts.map((s) => (
                  <button
                    key={s.value}
                    type="button"
                    disabled={isPending}
                    onClick={() => field.onChange(s.value)}
                    className={cn(
                      "rounded-md border bg-background px-2.5 py-1 text-xs font-medium transition-colors hover:bg-muted disabled:opacity-50",
                      field.value === s.value &&
                        "border-foreground/40 bg-foreground/5"
                    )}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="horaInicio"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Hora de inicio</FormLabel>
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
                <FormLabel>Hora de fin</FormLabel>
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
          name="notas"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Notas (opcional)</FormLabel>
              <FormControl>
                <Textarea
                  placeholder="¿Algo que debamos saber? (motivo, preferencias…)"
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

        {serverError ? (
          <p
            role="alert"
            className="rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive"
          >
            {serverError}
          </p>
        ) : null}

        <Button type="submit" size="lg" className="w-full" disabled={isPending}>
          {isPending ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Enviando…
            </>
          ) : (
            `Agendar cita con ${businessName}`
          )}
        </Button>
      </form>
    </Form>
  )
}
