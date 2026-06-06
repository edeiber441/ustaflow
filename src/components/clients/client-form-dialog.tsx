"use client"

import { useState, useTransition } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PhoneInput } from "@/components/ui/phone-input"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  createClienteAction,
  updateClienteAction,
  type ActionResult,
} from "@/app/(dashboard)/clients/actions"
import { clienteSchema, type ClienteInput } from "@/lib/validators/client"
import { DOCUMENT_TYPE_OPTIONS, type DocumentType } from "@/types/database"
import type { Cliente } from "@/types/database"

const DOC_NONE = "__none__"

interface ClientFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  cliente?: Cliente
  onSuccess?: () => void
}

/**
 * Patrón "remontaje controlado":
 * El padre solo conoce open/onOpenChange/cliente. El sub-componente
 * ClientFormBody contiene el `useForm` y se remonta cada vez que cambia
 * `cliente?.id` (gracias al `key`), así RHF re-lee los `defaultValues`.
 * Mismo patrón que worker-access-dialog.tsx y appointment-form-dialog.tsx.
 */
export function ClientFormDialog({
  open,
  onOpenChange,
  cliente,
  onSuccess,
}: ClientFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ClientFormBody
        key={cliente?.id ?? "new"}
        cliente={cliente}
        onClose={() => onOpenChange(false)}
        onSuccess={onSuccess}
      />
    </Dialog>
  )
}

interface ClientFormBodyProps {
  cliente?: Cliente
  onClose: () => void
  onSuccess?: () => void
}

function ClientFormBody({
  cliente,
  onClose,
  onSuccess,
}: ClientFormBodyProps) {
  const isEdit = Boolean(cliente)
  const [isPending, startTransition] = useTransition()
  const [serverError, setServerError] = useState<string | null>(null)

  const form = useForm<ClienteInput>({
    resolver: zodResolver(clienteSchema),
    defaultValues: {
      nombre: cliente?.nombre ?? "",
      email: cliente?.email ?? "",
      telefono: cliente?.telefono ?? "",
      notas: cliente?.notas ?? "",
      documentType: cliente?.document_type ?? "",
      documentNumber: cliente?.document_number ?? "",
      address: cliente?.address ?? "",
      city: cliente?.city ?? "",
    },
  })

  const onSubmit = (data: ClienteInput) => {
    setServerError(null)
    const fd = new FormData()
    fd.append("nombre", data.nombre ?? "")
    fd.append("email", data.email ?? "")
    fd.append("telefono", data.telefono ?? "")
    fd.append("notas", data.notas ?? "")
    fd.append("documentType", data.documentType ?? "")
    fd.append("documentNumber", data.documentNumber ?? "")
    fd.append("address", data.address ?? "")
    fd.append("city", data.city ?? "")

    startTransition(async () => {
      const result: ActionResult = isEdit
        ? await updateClienteAction(cliente!.id, fd)
        : await createClienteAction(fd)

      if (result.ok) {
        toast.success(result.message || "Guardado")
        form.reset()
        onClose()
        onSuccess?.()
      } else {
        if (result.message) {
          setServerError(result.message)
          toast.error(result.message)
        }
        if (result.fieldErrors) {
          for (const [key, value] of Object.entries(result.fieldErrors)) {
            if (value?.[0]) {
              form.setError(key as keyof ClienteInput, { message: value[0] })
            }
          }
        }
      }
    })
  }

  return (
    <>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Editar cliente" : "Nuevo cliente"}
          </DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Modifica los datos del cliente."
              : "Completa los datos del nuevo cliente."}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            id="cliente-form"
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
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input
                        type="email"
                        placeholder="email@ejemplo.com"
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
                  <FormItem>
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

            {/* ───────── Datos de identificación (DIAN) ───────── */}
            <div className="rounded-md border border-dashed border-border bg-muted/30 p-3">
              <p className="mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Datos para facturación electrónica (DIAN)
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="documentType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Tipo de documento
                        <span className="ml-0.5 text-destructive">*</span>
                      </FormLabel>
                      <Select
                        onValueChange={(v) =>
                          field.onChange(v === DOC_NONE ? "" : v)
                        }
                        value={(field.value as string) || DOC_NONE}
                        disabled={isPending}
                      >
                        <FormControl>
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="Selecciona…" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value={DOC_NONE}>
                            — Sin especificar —
                          </SelectItem>
                          {DOCUMENT_TYPE_OPTIONS.map((opt: { value: DocumentType; label: string }) => (
                            <SelectItem key={opt.value} value={opt.value}>
                              {opt.label}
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
                  name="documentNumber"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Número / NIT
                        <span className="ml-0.5 text-destructive">*</span>
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder="Ej. 1234567890"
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
                  name="address"
                  render={({ field }) => (
                    <FormItem className="sm:col-span-2">
                      <FormLabel>
                        Dirección
                        <span className="ml-0.5 text-destructive">*</span>
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder="Ej. Calle 100 #15-20"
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
                  name="city"
                  render={({ field }) => (
                    <FormItem className="sm:col-span-2">
                      <FormLabel>
                        Ciudad
                        <span className="ml-0.5 text-destructive">*</span>
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder="Ej. Bogotá D.C."
                          autoComplete="off"
                          disabled={isPending}
                          {...field}
                          value={field.value ?? ""}
                        />
                      </FormControl>
                      <FormDescription>
                        Obligatorios para emitir facturas electrónicas ante la
                        DIAN.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            <FormField
              control={form.control}
              name="notas"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Notas</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Notas, preferencias o recordatorios…"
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
          </form>
        </Form>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isPending}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            form="cliente-form"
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
              "Crear cliente"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </>
  )
}
