"use client"

import { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { useFieldArray, useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { format } from "date-fns"
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowRight,
  FileX,
  Loader2,
  Lock,
  Package,
  Plus,
  Printer,
  Save,
  Scissors,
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
  ESTADOS_FACTURA,
  LINEA_TIPOS,
  computeTotals,
  facturaSchema,
  type FacturaInput,
  type LineaTipo,
} from "@/lib/validators/factura"
import {
  DEFAULT_ITEM_TAX_CODE,
  DEFAULT_UNIT_CODE,
  DIAN_TAX_CODES_ITEM,
} from "@/lib/dian/codes"
import {
  createFacturaAction,
  deleteFacturaAction,
  restoreFacturaAction,
  updateFacturaAction,
  type ActionResult,
} from "@/app/(dashboard)/invoices/actions"
import type {
  Cliente,
  Factura,
  FacturaLinea,
  Producto,
  Servicio,
  Trabajador,
} from "@/types/database"

interface InvoiceFormProps {
  mode: "create" | "edit"
  initialFactura?: Factura & { lineas: FacturaLinea[] }
  clientes: Cliente[]
  productos?: Producto[]
  servicios?: Servicio[]
  trabajadores?: Trabajador[]
  nextNumero?: string
  /** ¿El usuario actual es Owner? Define si ve el selector de estado. */
  canChangeStatus: boolean
}

const ESTADO_OPTIONS: { value: (typeof ESTADOS_FACTURA)[number]; label: string }[] = [
  { value: "emitida", label: "Emitida" },
  { value: "pagada", label: "Pagada" },
  { value: "no_pagada", label: "No pagada" },
]

const TIPO_OPTIONS: { value: LineaTipo; label: string }[] = [
  { value: "manual", label: "Manual" },
  { value: "producto", label: "Producto" },
  { value: "servicio", label: "Servicio" },
]

const TIPO_NONE = "__none__"

/** Opciones de unidad de medida para el Select (subset de las DIAN). */
const UNIT_CODE_OPTIONS: { value: string; label: string }[] = [
  { value: "94", label: "Unidad" },
  { value: "KGM", label: "Kilogramo" },
  { value: "LTR", label: "Litro" },
  { value: "HUR", label: "Hora" },
  { value: "MIN", label: "Minuto" },
  { value: "DAY", label: "Día" },
  { value: "MTR", label: "Metro" },
  { value: "PR", label: "Par" },
  { value: "DZN", label: "Docena" },
]

/** Opciones de porcentaje de impuesto más comunes en Colombia. */
const TAX_PERCENTAGE_OPTIONS: { value: string; label: string }[] = [
  { value: "0", label: "0% (Exento)" },
  { value: "5", label: "5% (IVA)" },
  { value: "8", label: "8% (IVA)" },
  { value: "19", label: "19% (IVA general)" },
]

function todayISO(): string {
  return format(new Date(), "yyyy-MM-dd")
}

function parseNum(s: string, fallback = 0): number {
  const n = parseFloat(s)
  return Number.isFinite(n) ? n : fallback
}

function lineaTipoToBadge(tipo: LineaTipo) {
  if (tipo === "producto") {
    return { label: "Prod", icon: Package }
  }
  if (tipo === "servicio") {
    return { label: "Serv", icon: Scissors }
  }
  return { label: "Manual", icon: null }
}

function emptyLinea(): {
  tipo: LineaTipo
  descripcion: string
  cantidad: string
  precioUnitario: string
  productoId: string
  servicioId: string
  trabajadorId: string
  unitCode: string
  taxCode: string
  taxPercentage: string
  discountPct: string
} {
  return {
    tipo: "manual",
    descripcion: "",
    cantidad: "1",
    precioUnitario: "0",
    productoId: "",
    servicioId: "",
    trabajadorId: "",
    unitCode: DEFAULT_UNIT_CODE,
    taxCode: DEFAULT_ITEM_TAX_CODE,
    taxPercentage: "0",
    discountPct: "0",
  }
}

export function InvoiceForm({
  mode,
  initialFactura,
  clientes,
  productos = [],
  servicios = [],
  trabajadores = [],
  nextNumero,
  canChangeStatus,
}: InvoiceFormProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [serverError, setServerError] = useState<string | null>(null)
  const [archiveOpen, setArchiveOpen] = useState(false)
  const isArchived = initialFactura?.deleted_at != null

  const defaultValues: FacturaInput = useMemo(() => {
    if (initialFactura) {
      return {
        clienteId: initialFactura.cliente_id ?? "",
        fechaEmision: initialFactura.fecha_emision,
        estado: initialFactura.estado,
        notas: initialFactura.notas ?? "",
        dianExcluded: initialFactura.dian_excluded ?? false,
        lineas: initialFactura.lineas.map((l) => ({
          id: l.id,
          tipo: (l.tipo as LineaTipo) ?? "manual",
          productoId: l.producto_id ?? "",
          servicioId: l.servicio_id ?? "",
          trabajadorId: l.trabajador_id ?? "",
          descripcion: l.descripcion,
          cantidad: String(l.cantidad),
          precioUnitario: String(l.precio_unitario),
          unitCode: l.unit_code || DEFAULT_UNIT_CODE,
          taxCode: l.tax_code || DEFAULT_ITEM_TAX_CODE,
          taxPercentage: String(l.tax_percentage ?? 0),
          discountPct: String(l.discount_pct ?? 0),
        })),
      }
    }
    return {
      clienteId: "",
      fechaEmision: todayISO(),
      estado: "emitida",
      notas: "",
      dianExcluded: false,
      lineas: [emptyLinea()],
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
  const watchedEstado = useWatch({ control: form.control, name: "estado" })

  const totales = useMemo(() => {
    if (!watchedLineas) return { subtotal: 0, total: 0 }
    const lineasForCompute = watchedLineas.map((l) => ({
      id: l?.id,
      tipo: l?.tipo ?? "manual",
      descripcion: l?.descripcion ?? "",
      cantidad: l?.cantidad ?? "0",
      precioUnitario: l?.precioUnitario ?? "0",
    }))
    return computeTotals(
      lineasForCompute as unknown as Parameters<typeof computeTotals>[0]
    )
  }, [watchedLineas])

  function handleTipoChange(index: number, nuevoTipo: LineaTipo) {
    form.setValue(`lineas.${index}.tipo`, nuevoTipo, { shouldValidate: false })
    if (nuevoTipo === "manual") {
      form.setValue(`lineas.${index}.productoId`, "")
      form.setValue(`lineas.${index}.servicioId`, "")
      form.setValue(`lineas.${index}.trabajadorId`, "")
    } else if (nuevoTipo === "producto") {
      form.setValue(`lineas.${index}.servicioId`, "")
      form.setValue(`lineas.${index}.trabajadorId`, "")
    } else if (nuevoTipo === "servicio") {
      form.setValue(`lineas.${index}.productoId`, "")
    }
  }

  function handleProductoChange(index: number, productoId: string) {
    form.setValue(`lineas.${index}.productoId`, productoId)
    if (productoId && productoId !== TIPO_NONE) {
      const p = productos.find((x) => x.id === productoId)
      if (p) {
        form.setValue(`lineas.${index}.descripcion`, p.nombre, {
          shouldDirty: true,
        })
        form.setValue(
          `lineas.${index}.precioUnitario`,
          String(p.precio ?? 0),
          { shouldDirty: true }
        )
      }
    }
  }

  function handleServicioChange(index: number, servicioId: string) {
    form.setValue(`lineas.${index}.servicioId`, servicioId)
    if (servicioId && servicioId !== TIPO_NONE) {
      const s = servicios.find((x) => x.id === servicioId)
      if (s) {
        form.setValue(`lineas.${index}.descripcion`, s.nombre, {
          shouldDirty: true,
        })
        form.setValue(`lineas.${index}.precioUnitario`, String(s.precio ?? 0), {
          shouldDirty: true,
        })
      }
    }
  }

  const onSubmit = (data: FacturaInput) => {
    setServerError(null)
    const fd = new FormData()
    if (data.clienteId) fd.append("clienteId", data.clienteId)
    fd.append("fechaEmision", data.fechaEmision)
    fd.append("estado", data.estado)
    if (data.notas) fd.append("notas", data.notas)
    fd.append("dianExcluded", data.dianExcluded ? "true" : "false")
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
              form.setError(key as keyof FacturaInput, { message: value[0] })
            }
          }
        }
      }
    })
  }

  const handleArchive = () => {
    if (!initialFactura) return
    startTransition(async () => {
      const result: ActionResult = await deleteFacturaAction(initialFactura.id)
      if (result.ok) {
        toast.success(result.message || "Factura archivada")
        router.push("/invoices")
      } else {
        toast.error(result.message || "Error al archivar")
      }
    })
  }

  const handleRestore = () => {
    if (!initialFactura) return
    startTransition(async () => {
      const result: ActionResult = await restoreFacturaAction(initialFactura.id)
      if (result.ok) {
        toast.success(result.message || "Factura restaurada")
        router.refresh()
      } else {
        toast.error(result.message || "Error al restaurar")
      }
    })
  }

  const numero = initialFactura?.numero ?? nextNumero ?? "FAC-?"
  const estadoActual = initialFactura?.estado ?? watchedEstado ?? "emitida"

  return (
    <>
      {isArchived ? (
        <div
          role="status"
          className="mb-4 flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm text-amber-800 dark:text-amber-300"
        >
          <Archive className="h-4 w-4 shrink-0" />
          <p>
            Esta factura está <strong>archivada</strong>. El formulario está
            en modo lectura; restáurala para editarla.
          </p>
        </div>
      ) : null}
      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="space-y-6"
        >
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
              <Badge variant="outline" className="w-fit">
                {ESTADO_OPTIONS.find((o) => o.value === estadoActual)?.label ??
                  estadoActual}
              </Badge>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <FormField
                control={form.control}
                name="clienteId"
                render={({ field }) => (
                  <FormItem className="lg:col-span-2">
                    <FormLabel>Cliente</FormLabel>
                    <Select
                      onValueChange={(v) =>
                        field.onChange(v === TIPO_NONE ? "" : v)
                      }
                      value={field.value || TIPO_NONE}
                      disabled={isPending}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Selecciona un cliente" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value={TIPO_NONE}>— Sin cliente —</SelectItem>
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
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Líneas de detalle</CardTitle>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => append(emptyLinea())}
                disabled={isPending}
              >
                <Plus className="mr-2 h-4 w-4" />
                Agregar línea
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {fields.map((field, index) => {
                const watched = watchedLineas?.[index]
                const tipo: LineaTipo = (watched?.tipo as LineaTipo) ?? "manual"
                const cantidad = parseNum(watched?.cantidad ?? "0")
                const precio = parseNum(watched?.precioUnitario ?? "0")
                const subtotal = cantidad * precio
                const badge = lineaTipoToBadge(tipo)
                const BadgeIcon = badge.icon
                return (
                  <div
                    key={field.id}
                    className="rounded-lg border bg-card/50 p-3"
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">
                          #{index + 1}
                        </span>
                        <Badge
                          variant="outline"
                          className="font-mono text-[10px] uppercase tracking-wide"
                        >
                          {BadgeIcon ? (
                            <BadgeIcon className="mr-1 h-3 w-3" />
                          ) : null}
                          {badge.label}
                        </Badge>
                      </div>
                      {fields.length > 1 ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-muted-foreground hover:text-destructive"
                          onClick={() => remove(index)}
                          disabled={isPending}
                          aria-label="Eliminar línea"
                        >
                          <Trash2 className="mr-1 h-3.5 w-3.5" />
                          Quitar
                        </Button>
                      ) : null}
                    </div>

                    <div className="grid items-start gap-2 sm:grid-cols-12">
                      <FormField
                        control={form.control}
                        name={`lineas.${index}.tipo`}
                        render={() => (
                          <FormItem className="sm:col-span-3">
                            {index === 0 ? <FormLabel>Tipo</FormLabel> : null}
                            <Select
                              value={tipo}
                              onValueChange={(v) =>
                                handleTipoChange(index, v as LineaTipo)
                              }
                              disabled={isPending}
                            >
                              <FormControl>
                                <SelectTrigger className="w-full">
                                  <SelectValue />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                {TIPO_OPTIONS.map((o) => (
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

                      {tipo === "producto" ? (
                        <FormField
                          control={form.control}
                          name={`lineas.${index}.productoId`}
                          render={() => (
                            <FormItem className="sm:col-span-3">
                              {index === 0 ? <FormLabel>Producto</FormLabel> : null}
                              <Select
                                value={
                                  (watched?.productoId as string) || TIPO_NONE
                                }
                                onValueChange={(v) =>
                                  handleProductoChange(index, v)
                                }
                                disabled={isPending}
                              >
                                <FormControl>
                                  <SelectTrigger className="w-full">
                                    <SelectValue placeholder="Selecciona" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  <SelectItem value={TIPO_NONE}>
                                    — Selecciona —
                                  </SelectItem>
                                  {productos.map((p) => (
                                    <SelectItem key={p.id} value={p.id}>
                                      {p.nombre} · {formatCOP(Number(p.precio))}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      ) : null}

                      {tipo === "servicio" ? (
                        <>
                          <FormField
                            control={form.control}
                            name={`lineas.${index}.servicioId`}
                            render={() => (
                              <FormItem className="sm:col-span-3">
                                {index === 0 ? <FormLabel>Servicio</FormLabel> : null}
                                <Select
                                  value={
                                    (watched?.servicioId as string) || TIPO_NONE
                                  }
                                  onValueChange={(v) =>
                                    handleServicioChange(index, v)
                                  }
                                  disabled={isPending}
                                >
                                  <FormControl>
                                    <SelectTrigger className="w-full">
                                      <SelectValue placeholder="Selecciona" />
                                    </SelectTrigger>
                                  </FormControl>
                                  <SelectContent>
                                    <SelectItem value={TIPO_NONE}>
                                      — Selecciona —
                                    </SelectItem>
                                    {servicios.map((s) => (
                                      <SelectItem key={s.id} value={s.id}>
                                        {s.nombre} · {formatCOP(Number(s.precio))}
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
                            name={`lineas.${index}.trabajadorId`}
                            render={() => (
                              <FormItem className="sm:col-span-3">
                                {index === 0 ? <FormLabel>Colaborador</FormLabel> : null}
                                <Select
                                  value={
                                    (watched?.trabajadorId as string) || TIPO_NONE
                                  }
                                  onValueChange={(v) =>
                                    form.setValue(
                                      `lineas.${index}.trabajadorId`,
                                      v === TIPO_NONE ? "" : v
                                    )
                                  }
                                  disabled={isPending}
                                >
                                  <FormControl>
                                    <SelectTrigger className="w-full">
                                      <SelectValue placeholder="Selecciona" />
                                    </SelectTrigger>
                                  </FormControl>
                                  <SelectContent>
                                    <SelectItem value={TIPO_NONE}>
                                      — Selecciona —
                                    </SelectItem>
                                    {trabajadores.map((t) => (
                                      <SelectItem key={t.id} value={t.id}>
                                        {t.nombre}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </>
                      ) : null}

                      <FormField
                        control={form.control}
                        name={`lineas.${index}.descripcion`}
                        render={({ field: f }) => (
                          <FormItem
                            className={cn(
                              "sm:col-span-6",
                              tipo !== "manual" && "sm:col-span-3"
                            )}
                          >
                            {index === 0 ? <FormLabel>Descripción</FormLabel> : null}
                            <FormControl>
                              <Input
                                placeholder="Descripción de la línea"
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
                        <div className="flex h-9 w-full items-center justify-end rounded-md border bg-muted/30 px-2 text-sm font-mono tabular-nums">
                          {formatCOPDecimal(subtotal)}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 grid items-end gap-2 border-t pt-3 sm:grid-cols-12">
                      <FormField
                        control={form.control}
                        name={`lineas.${index}.unitCode`}
                        render={({ field: f }) => (
                          <FormItem className="sm:col-span-3">
                            <FormLabel className="text-[11px] uppercase tracking-wide text-muted-foreground">
                              Unidad (DIAN)
                            </FormLabel>
                            <Select
                              value={f.value || DEFAULT_UNIT_CODE}
                              onValueChange={f.onChange}
                              disabled={isPending}
                            >
                              <FormControl>
                                <SelectTrigger className="w-full">
                                  <SelectValue />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                {UNIT_CODE_OPTIONS.map((o) => (
                                  <SelectItem key={o.value} value={o.value}>
                                    {o.value} · {o.label}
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
                        name={`lineas.${index}.taxCode`}
                        render={({ field: f }) => (
                          <FormItem className="sm:col-span-3">
                            <FormLabel className="text-[11px] uppercase tracking-wide text-muted-foreground">
                              Tributo
                            </FormLabel>
                            <Select
                              value={f.value || DEFAULT_ITEM_TAX_CODE}
                              onValueChange={f.onChange}
                              disabled={isPending}
                            >
                              <FormControl>
                                <SelectTrigger className="w-full">
                                  <SelectValue />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                {Object.entries(DIAN_TAX_CODES_ITEM).map(([k, v]) => (
                                  <SelectItem key={k} value={k}>
                                    {k} · {v}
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
                        name={`lineas.${index}.taxPercentage`}
                        render={({ field: f }) => (
                          <FormItem className="sm:col-span-3">
                            <FormLabel className="text-[11px] uppercase tracking-wide text-muted-foreground">
                              % Impuesto
                            </FormLabel>
                            <Select
                              value={f.value || "0"}
                              onValueChange={f.onChange}
                              disabled={isPending}
                            >
                              <FormControl>
                                <SelectTrigger className="w-full">
                                  <SelectValue />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                {TAX_PERCENTAGE_OPTIONS.map((o) => (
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
                        name={`lineas.${index}.discountPct`}
                        render={({ field: f }) => (
                          <FormItem className="sm:col-span-3">
                            <FormLabel className="text-[11px] uppercase tracking-wide text-muted-foreground">
                              % Descuento
                            </FormLabel>
                            <FormControl>
                              <Input
                                type="text"
                                inputMode="decimal"
                                autoComplete="off"
                                disabled={isPending}
                                {...f}
                                value={f.value ?? "0"}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  </div>
                )
              })}
            </CardContent>
          </Card>

          {canChangeStatus ? (
            <Card>
              <CardHeader className="flex flex-row items-center gap-2 pb-2">
                <FileX className="h-4 w-4 text-muted-foreground" />
                <CardTitle className="text-base">
                  Facturación electrónica (DIAN)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <FormField
                  control={form.control}
                  name="dianExcluded"
                  render={({ field }) => {
                    const checked = Boolean(field.value)
                    const lockedForSent =
                      mode === "edit" &&
                      initialFactura?.dian_status !== undefined &&
                      initialFactura.dian_status !== "no_enviada"
                    return (
                      <FormItem>
                        <label
                          className={cn(
                            "flex items-start gap-3 rounded-md border p-3 transition-colors",
                            checked
                              ? "border-amber-500/40 bg-amber-500/5"
                              : "border-border",
                            lockedForSent && "cursor-not-allowed opacity-60",
                          )}
                        >
                          <input
                            type="checkbox"
                            className="mt-0.5 h-4 w-4 rounded border-input accent-amber-600"
                            checked={checked}
                            disabled={isPending || lockedForSent}
                            onChange={(e) =>
                              field.onChange(e.currentTarget.checked)
                            }
                            aria-label="Marcar esta factura como interna"
                          />
                          <div className="flex-1 space-y-0.5">
                            <p className="text-sm font-medium text-foreground">
                              Factura interna (no se enviará a la DIAN)
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Úsala para registrar cobros del día a día
                              del negocio sin que se consideren factura
                              electrónica. No genera CUFE ni PDF legal.
                            </p>
                            {lockedForSent ? (
                              <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-400">
                                Esta factura ya fue emitida o rechazada
                                por la DIAN, no se puede cambiar.
                              </p>
                            ) : null}
                          </div>
                        </label>
                        <FormMessage />
                      </FormItem>
                    )
                  }}
                />
              </CardContent>
            </Card>
          ) : null}

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardContent className="grid gap-4 pt-6 sm:grid-cols-2">
                {canChangeStatus ? (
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
                ) : (
                  <div className="rounded-md border bg-muted/30 px-3 py-2 text-sm">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Lock className="h-3.5 w-3.5" />
                      <span className="text-xs font-medium uppercase tracking-wide">
                        Estado
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-medium">
                      Emitida
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Solo el propietario puede marcarla como pagada o no pagada.
                    </p>
                  </div>
                )}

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
                <div className="flex items-center justify-between border-t pt-3 text-base font-semibold">
                  <span>Total</span>
                  <span className="font-mono tabular-nums">
                    {formatCOP(totales.total)}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {totales.total > 0
                    ? "Total a cobrar al cliente"
                    : "Agrega líneas para ver el total"}
                </p>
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
              {mode === "edit" && isArchived ? (
                <Button
                  type="button"
                  onClick={handleRestore}
                  disabled={isPending}
                >
                  <ArchiveRestore className="mr-2 h-4 w-4" />
                  Restaurar factura
                </Button>
              ) : null}
              {mode === "edit" && !isArchived ? (
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => setArchiveOpen(true)}
                  disabled={isPending}
                >
                  <Archive className="mr-2 h-4 w-4" />
                  Archivar factura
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
              <Button
                type="submit"
                disabled={isPending || isArchived}
                title={isArchived ? "Restaura la factura para guardar cambios" : undefined}
              >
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

      {mode === "edit" && !isArchived ? (
        <Dialog open={archiveOpen} onOpenChange={setArchiveOpen}>
          <DialogContent className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Archive className="h-4 w-4 text-muted-foreground" />
                ¿Archivar factura?
              </DialogTitle>
              <DialogDescription>
                Vas a <strong>archivar</strong> la factura{" "}
                <strong>{numero}</strong>. Desaparecerá del listado y del
                resumen, pero sus <strong>líneas y el ingreso financiero
                asociado se conservan intactos</strong>. Puedes restaurarla
                después desde la lista de facturas con el filtro
                «Mostrar archivadas».
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setArchiveOpen(false)}
                disabled={isPending}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={handleArchive}
                disabled={isPending}
              >
                {isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Archivando…
                  </>
                ) : (
                  "Archivar"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  )
}

// Re-exporto por si algún importador lo busca en este módulo.
export { LINEA_TIPOS, ESTADOS_FACTURA }
