"use client"

import { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { useFieldArray, useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { format } from "date-fns"
import {
  ArrowLeft,
  ArrowRight,
  Loader2,
  Plus,
  Printer,
  Save,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { formatCOP, formatCOPDecimal } from "@/lib/format"
import {
  computeTotals,
  facturaSchema,
  type FacturaInput,
} from "@/lib/validators/factura"
import {
  createFacturaAction,
  deleteFacturaAction,
  updateFacturaAction,
  type ActionResult,
} from "@/app/(dashboard)/invoices/actions"
import type { Cliente, Factura, FacturaLinea } from "@/types/database"

interface InvoiceFormProps {
  mode: "create" | "edit"
  initialFactura?: Factura & { lineas: FacturaLinea[] }
  clientes: Cliente[]
  nextNumero?: string
}

const ESTADO_OPTIONS = [
  { value: "borrador", label: "Borrador" },
  { value: "emitida", label: "Emitida" },
  { value: "pagada", label: "Pagada" },
  { value: "vencida", label: "Vencida" },
  { value: "anulada", label: "Anulada" },
] as const

function todayISO(): string {
  return format(new Date(), "yyyy-MM-dd")
}

function parseNum(s: string, fallback = 0): number {
  const n = parseFloat(s)
  return Number.isFinite(n) ? n : fallback
}

export function InvoiceForm({
  mode,
  initialFactura,
  clientes,
  nextNumero,
}: InvoiceFormProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [serverError, setServerError] = useState<string | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const defaultValues: FacturaInput = useMemo(() => {
    if (initialFactura) {
      return {
        clienteId: initialFactura.cliente_id ?? "",
        fechaEmision: initialFactura.fecha_emision,
        fechaVencimiento: initialFactura.fecha_vencimiento ?? "",
        estado: initialFactura.estado,
        tasaImpuesto: String(initialFactura.tasa_impuesto),
        notas: initialFactura.notas ?? "",
        lineas: initialFactura.lineas.map((l) => ({
          id: l.id,
          descripcion: l.descripcion,
          cantidad: String(l.cantidad),
          precioUnitario: String(l.precio_unitario),
        })),
      }
    }
    return {
      clienteId: "",
      fechaEmision: todayISO(),
      fechaVencimiento: "",
      estado: "borrador",
      tasaImpuesto: "19",
      notas: "",
      lineas: [
        { descripcion: "", cantidad: "1", precioUnitario: "0" },
      ],
    }
  }, [initialFactura])

  const form = useForm<FacturaInput>({
    resolver: zodResolver(facturaSchema),
    defaultValues,
  })

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "lineas",
  })

  const watchedLineas = useWatch({ control: form.control, name: "lineas" })
  const watchedTasa = useWatch({ control: form.control, name: "tasaImpuesto" })

  const totals = useMemo(() => {
    if (!watchedLineas) return { subtotal: 0, impuestos: 0, total: 0 }
    const lineasForCompute = watchedLineas.map((l) => ({
      id: l?.id,
      descripcion: l?.descripcion ?? "",
      cantidad: l?.cantidad ?? "0",
      precioUnitario: l?.precioUnitario ?? "0",
    }))
    return computeTotals(lineasForCompute, watchedTasa ?? "0")
  }, [watchedLineas, watchedTasa])

  const onSubmit = (data: FacturaInput) => {
    setServerError(null)
    const fd = new FormData()
    if (data.clienteId) fd.append("clienteId", data.clienteId)
    fd.append("fechaEmision", data.fechaEmision)
    if (data.fechaVencimiento) fd.append("fechaVencimiento", data.fechaVencimiento)
    fd.append("estado", data.estado)
    fd.append("tasaImpuesto", data.tasaImpuesto)
    if (data.notas) fd.append("notas", data.notas)
    fd.append("lineas", JSON.stringify(data.lineas))

    startTransition(async () => {
      const result: ActionResult & { id?: string } =
        mode === "create"
          ? await createFacturaAction(fd)
          : await updateFacturaAction(initialFactura!.id, fd)

      if (result.ok) {
        toast.success(result.message || "Guardado")
        if (mode === "create" && result.id) {
          router.push(`/invoices/${result.id}`)
        } else {
          router.refresh()
        }
      } else {
        if (result.message) {
          setServerError(result.message)
          toast.error(result.message)
        }
        if (result.fieldErrors) {
          for (const [key, value] of Object.entries(result.fieldErrors)) {
            if (value?.[0]) {
              // Soporta paths anidados como "lineas.0.descripcion"
              form.setError(key as keyof FacturaInput, { message: value[0] })
            }
          }
        }
      }
    })
  }

  const handleDelete = () => {
    startTransition(async () => {
      const result: ActionResult = await deleteFacturaAction(
        initialFactura!.id
      )
      if (result.ok) {
        toast.success(result.message || "Factura eliminada")
        router.push("/invoices")
      } else {
        toast.error(result.message || "Error al eliminar")
      }
    })
  }

  const numero = initialFactura?.numero ?? nextNumero ?? "FAC-?"

  return (
    <>
      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="space-y-6"
        >
          {/* Cabecera */}
          <Card>
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">
                  Factura {numero}
                </CardTitle>
                <p className="text-xs text-muted-foreground">
                  {mode === "create"
                    ? "Crea una nueva factura con sus líneas de detalle."
                    : "Edita los datos de la factura."}
                </p>
              </div>
              {initialFactura ? (
                <Badge variant="outline" className="w-fit">
                  {ESTADO_OPTIONS.find((o) => o.value === initialFactura.estado)
                    ?.label ?? initialFactura.estado}
                </Badge>
              ) : null}
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <FormField
                control={form.control}
                name="clienteId"
                render={({ field }) => (
                  <FormItem className="lg:col-span-2">
                    <FormLabel>Cliente</FormLabel>
                    <Select
                      onValueChange={(v) =>
                        field.onChange(v === "__none__" ? "" : v)
                      }
                      value={field.value || "__none__"}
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
                name="fechaEmision"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Fecha emisión</FormLabel>
                    <FormControl>
                      <Input type="date" disabled={isPending} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="fechaVencimiento"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Vencimiento</FormLabel>
                    <FormControl>
                      <Input
                        type="date"
                        disabled={isPending}
                        {...field}
                        value={field.value ?? ""}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </CardContent>
          </Card>

          {/* Líneas */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Líneas de detalle</CardTitle>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  append({ descripcion: "", cantidad: "1", precioUnitario: "0" })
                }
                disabled={isPending}
              >
                <Plus className="mr-2 h-4 w-4" />
                Agregar línea
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {fields.map((field, index) => {
                const watched = watchedLineas?.[index]
                const cantidad = parseNum(watched?.cantidad ?? "0")
                const precio = parseNum(watched?.precioUnitario ?? "0")
                const subtotal = cantidad * precio
                return (
                  <div
                    key={field.id}
                    className="grid items-start gap-2 sm:grid-cols-12"
                  >
                    <FormField
                      control={form.control}
                      name={`lineas.${index}.descripcion`}
                      render={({ field: f }) => (
                        <FormItem className="sm:col-span-6">
                          {index === 0 ? <FormLabel>Descripción</FormLabel> : null}
                          <FormControl>
                            <Input
                              placeholder="Ej: Corte de cabello"
                              autoComplete="off"
                              disabled={isPending}
                              {...f}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name={`lineas.${index}.cantidad`}
                      render={({ field: f }) => (
                        <FormItem className="sm:col-span-2">
                          {index === 0 ? <FormLabel>Cant.</FormLabel> : null}
                          <FormControl>
                            <Input
                              type="text"
                              inputMode="decimal"
                              autoComplete="off"
                              disabled={isPending}
                              {...f}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name={`lineas.${index}.precioUnitario`}
                      render={({ field: f }) => (
                        <FormItem className="sm:col-span-3">
                          {index === 0 ? <FormLabel>Precio unit.</FormLabel> : null}
                          <FormControl>
                            <Input
                              type="text"
                              inputMode="decimal"
                              autoComplete="off"
                              disabled={isPending}
                              {...f}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <div className="flex items-end gap-1 sm:col-span-1">
                      <div
                        className={cn(
                          "flex h-9 w-full items-center justify-end rounded-md border bg-muted/30 px-2 text-sm font-mono tabular-nums",
                          index === 0 && "sm:mt-[1.4rem]"
                        )}
                      >
                        {formatCOPDecimal(subtotal)}
                      </div>
                      {fields.length > 1 ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-9 w-9 text-muted-foreground hover:text-destructive"
                          onClick={() => remove(index)}
                          disabled={isPending}
                          aria-label="Eliminar línea"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      ) : null}
                    </div>
                  </div>
                )
              })}
            </CardContent>
          </Card>

          {/* Totales + estado + notas */}
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardContent className="grid gap-4 pt-6 sm:grid-cols-2">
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

                <FormField
                  control={form.control}
                  name="tasaImpuesto"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Tasa impuesto (%)</FormLabel>
                      <FormControl>
                        <Input
                          type="text"
                          inputMode="decimal"
                          placeholder="19"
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
                  name="notas"
                  render={({ field }) => (
                    <FormItem className="sm:col-span-2">
                      <FormLabel>Notas</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Notas visibles en la factura…"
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
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Totales
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="font-mono tabular-nums">
                    {formatCOP(totals.subtotal)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">
                    Impuesto ({watchedTasa || "0"}%)
                  </span>
                  <span className="font-mono tabular-nums">
                    {formatCOP(totals.impuestos)}
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between border-t pt-3 text-base font-semibold">
                  <span>Total</span>
                  <span className="font-mono tabular-nums">
                    {formatCOP(totals.total)}
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>

          {serverError ? (
            <p
              role="alert"
              className="rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive"
            >
              {serverError}
            </p>
          ) : null}

          {/* Acciones */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              onClick={() => router.push("/invoices")}
              disabled={isPending}
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Volver
            </Button>
            <div className="flex flex-col gap-2 sm:flex-row">
              {mode === "edit" ? (
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => setDeleteOpen(true)}
                  disabled={isPending}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Eliminar
                </Button>
              ) : null}
              {mode === "edit" ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => window.open(`/invoices/${initialFactura!.id}/print`, "_blank")}
                >
                  <Printer className="mr-2 h-4 w-4" />
                  Imprimir
                </Button>
              ) : null}
              <Button type="submit" disabled={isPending}>
                {isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Guardando…
                  </>
                ) : (
                  <>
                    <Save className="mr-2 h-4 w-4" />
                    Guardar
                    <ArrowRight className="ml-1 h-4 w-4" />
                  </>
                )}
              </Button>
            </div>
          </div>
        </form>
      </Form>

      {mode === "edit" ? (
        <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
          <DialogContent className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Trash2 className="h-4 w-4 text-destructive" />
                ¿Eliminar factura?
              </DialogTitle>
              <DialogDescription>
                Se eliminará la factura <strong>{numero}</strong> y todas sus
                líneas. Esta acción no se puede deshacer.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeleteOpen(false)}
                disabled={isPending}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={handleDelete}
                disabled={isPending}
              >
                {isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Eliminando…
                  </>
                ) : (
                  "Eliminar definitivamente"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  )
}
