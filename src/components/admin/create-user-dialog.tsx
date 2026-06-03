"use client"

import { useState, useTransition } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Copy, Eye, EyeOff, Loader2, Mail } from "lucide-react"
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
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Separator } from "@/components/ui/separator"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  createClientUserAction,
  type AdminActionResult,
} from "@/app/(dashboard)/admin/actions"
import {
  createUserSchema,
  type CreateUserInput,
} from "@/lib/validators/admin"
import { endDateForPeriod } from "@/lib/auth/membership"

interface CreateUserDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated?: () => void
}

const PERIOD_OPTIONS = [
  { value: "1 semana", label: "1 semana (7 días)" },
  { value: "2 semanas", label: "2 semanas (14 días)" },
  { value: "1 mes", label: "1 mes (30 días)" },
  { value: "3 meses", label: "3 meses (90 días)" },
  { value: "6 meses", label: "6 meses (180 días)" },
  { value: "1 año", label: "1 año (365 días)" },
  { value: "Vitalicio", label: "Vitalicio" },
] as const

export function CreateUserDialog({
  open,
  onOpenChange,
  onCreated,
}: CreateUserDialogProps) {
  const [isPending, startTransition] = useTransition()
  const [serverError, setServerError] = useState<string | null>(null)
  const [credentials, setCredentials] = useState<{ email: string; password: string } | null>(
    null
  )
  const [showPassword, setShowPassword] = useState(false)

  const form = useForm<CreateUserInput>({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      email: "",
      businessName: "",
      initialPeriod: "1 mes",
      notes: "",
    },
  })

  const reset = () => {
    form.reset()
    setServerError(null)
    setCredentials(null)
    setShowPassword(false)
  }

  const handleOpenChange = (next: boolean) => {
    if (!next) reset()
    onOpenChange(next)
  }

  const copyToClipboard = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value)
      toast.success(`${label} copiado al portapapeles`)
    } catch {
      toast.error("No se pudo copiar")
    }
  }

  const onSubmit = (data: CreateUserInput) => {
    setServerError(null)
    const fd = new FormData()
    fd.append("email", data.email)
    fd.append("businessName", data.businessName)
    fd.append("initialPeriod", data.initialPeriod)
    if (data.notes) fd.append("notes", data.notes)

    startTransition(async () => {
      const result: AdminActionResult & {
        credentials?: { email: string; password: string }
      } = await createClientUserAction(fd)

      if (result.ok) {
        if (result.credentials) {
          setCredentials(result.credentials)
        } else {
          handleOpenChange(false)
        }
        onCreated?.()
      } else {
        if (result.message) {
          setServerError(result.message)
          toast.error(result.message)
        }
        if (result.fieldErrors) {
          for (const [key, value] of Object.entries(result.fieldErrors)) {
            if (value?.[0]) {
              form.setError(key as keyof CreateUserInput, { message: value[0] })
            }
          }
        }
      }
    })
  }

  // Pantalla 2: mostrar credenciales generadas
  if (credentials) {
    const today = new Date().toISOString().slice(0, 10)
    const period = form.getValues("initialPeriod")
    const endDate = endDateForPeriod(period, today)

    return (
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Mail className="h-5 w-5" />
              Cliente creado
            </DialogTitle>
            <DialogDescription>
              Guarda estas credenciales en un lugar seguro. <strong>No se volverán
              a mostrar</strong>.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="rounded-md border bg-muted/30 p-3 text-xs">
              <p>
                <span className="font-medium">Membresía inicial:</span> {period}
                {endDate ? ` (hasta ${endDate})` : " (sin vencimiento)"}
              </p>
            </div>

            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">Email</p>
              <div className="flex items-center gap-2 rounded-md border bg-muted/40 px-3 py-2">
                <code className="flex-1 truncate text-sm">{credentials.email}</code>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => copyToClipboard(credentials.email, "Email")}
                  aria-label="Copiar email"
                >
                  <Copy className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">
                Contraseña temporal
              </p>
              <div className="flex items-center gap-2 rounded-md border bg-muted/40 px-3 py-2">
                <code className="flex-1 truncate font-mono text-sm">
                  {showPassword ? credentials.password : "•".repeat(14)}
                </code>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? "Ocultar" : "Mostrar"}
                >
                  {showPassword ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() =>
                    copyToClipboard(credentials.password, "Contraseña")
                  }
                  aria-label="Copiar contraseña"
                >
                  <Copy className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <Separator />

            <div className="rounded-md border bg-card p-3 text-xs text-muted-foreground">
              <p className="font-medium text-foreground">Recomendación</p>
              <p className="mt-1">
                Pídele al cliente que cambie la contraseña en su primer inicio
                de sesión.
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              onClick={() => {
                copyToClipboard(
                  `Email: ${credentials.email}\nContraseña: ${credentials.password}`,
                  "Credenciales"
                )
              }}
            >
              <Copy className="mr-2 h-4 w-4" />
              Copiar todo
            </Button>
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
              Listo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Crear cliente</DialogTitle>
          <DialogDescription>
            Crea una cuenta con membresía inicial. La contraseña se mostrará una sola vez.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            id="create-user-form"
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-4"
          >
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email del cliente</FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      placeholder="cliente@negocio.com"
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
              name="businessName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nombre del negocio</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="Ej: Estética María"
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
              name="initialPeriod"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Membresía inicial</FormLabel>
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
                      {PERIOD_OPTIONS.map((p) => (
                        <SelectItem key={p.value} value={p.value}>
                          {p.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>
                    Se puede cambiar más adelante desde la tabla.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Notas (opcional)</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Ej: Pagó por transferencia el 01/06"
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
          <Button type="submit" form="create-user-form" disabled={isPending}>
            {isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Creando…
              </>
            ) : (
              "Crear cliente"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
