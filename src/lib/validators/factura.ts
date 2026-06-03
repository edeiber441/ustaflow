import { z } from "zod"

/** Una línea del detalle de la factura (form la envía como string). */
export const facturaLineaSchema = z.object({
  /** Si tiene id, es línea existente (se actualizará); si no, es nueva. */
  id: z.string().uuid().optional(),
  descripcion: z
    .string()
    .min(1, "La descripción es obligatoria")
    .max(200, "Máximo 200 caracteres")
    .trim(),
  cantidad: z
    .string()
    .min(1, "La cantidad es obligatoria")
    .refine((v) => /^\d+(\.\d{1,2})?$/.test(v.trim()), "Cantidad inválida")
    .refine((v) => parseFloat(v) > 0, "Debe ser mayor a 0"),
  precioUnitario: z
    .string()
    .min(1, "El precio es obligatorio")
    .refine(
      (v) => /^\d+(\.\d{1,2})?$/.test(v.trim()),
      "Precio inválido"
    )
    .refine((v) => parseFloat(v) >= 0, "No puede ser negativo"),
})

export const facturaSchema = z
  .object({
    clienteId: z
      .string()
      .trim()
      .optional()
      .refine(
        (v) => !v || z.string().uuid().safeParse(v).success,
        "Cliente inválido"
      ),
    fechaEmision: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de emisión inválida"),
    fechaVencimiento: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de vencimiento inválida")
      .optional()
      .or(z.literal("")),
    estado: z.enum([
      "borrador",
      "emitida",
      "pagada",
      "vencida",
      "anulada",
    ]),
    tasaImpuesto: z
      .string()
      .min(1, "La tasa es obligatoria")
      .refine(
        (v) => /^\d+(\.\d{1,2})?$/.test(v.trim()),
        "Tasa inválida"
      )
      .refine(
        (v) => parseFloat(v) >= 0 && parseFloat(v) <= 100,
        "Tasa entre 0 y 100"
      ),
    notas: z
      .string()
      .trim()
      .max(500, "Máximo 500 caracteres")
      .optional()
      .or(z.literal("")),
    lineas: z
      .array(facturaLineaSchema)
      .min(1, "Agrega al menos una línea"),
  })
  .refine(
    (data) =>
      !data.fechaVencimiento ||
      data.fechaVencimiento >= data.fechaEmision,
    {
      message: "Vencimiento no puede ser anterior a la emisión",
      path: ["fechaVencimiento"],
    }
  )

export type FacturaInput = z.infer<typeof facturaSchema>
export type FacturaLineaInput = z.infer<typeof facturaLineaSchema>

/** Calcula los totales a partir de las líneas y la tasa. */
export function computeTotals(lineas: FacturaLineaInput[], tasa: string): {
  subtotal: number
  impuestos: number
  total: number
} {
  const subtotal = lineas.reduce(
    (acc, l) => acc + parseFloat(l.cantidad) * parseFloat(l.precioUnitario),
    0
  )
  const tasaNum = parseFloat(tasa) || 0
  const impuestos = Math.round(subtotal * tasaNum) / 100
  const total = Math.round((subtotal + impuestos) * 100) / 100
  return {
    subtotal: Math.round(subtotal * 100) / 100,
    impuestos,
    total,
  }
}

/** Normaliza los datos del form a la forma que espera la DB. */
export function normalizeFactura(data: FacturaInput): {
  cliente_id: string | null
  fecha_emision: string
  fecha_vencimiento: string | null
  estado: FacturaInput["estado"]
  tasa_impuesto: number
  notas: string | null
  lineas: {
    id?: string
    descripcion: string
    cantidad: number
    precio_unitario: number
    subtotal: number
    orden: number
  }[]
  subtotal: number
  impuestos: number
  total: number
} {
  const totals = computeTotals(data.lineas, data.tasaImpuesto)
  return {
    cliente_id:
      data.clienteId && data.clienteId.length > 0 ? data.clienteId : null,
    fecha_emision: data.fechaEmision,
    fecha_vencimiento:
      data.fechaVencimiento && data.fechaVencimiento.length > 0
        ? data.fechaVencimiento
        : null,
    estado: data.estado,
    tasa_impuesto: parseFloat(data.tasaImpuesto),
    notas: data.notas && data.notas.length > 0 ? data.notas : null,
    lineas: data.lineas.map((l, idx) => ({
      id: l.id,
      descripcion: l.descripcion,
      cantidad: parseFloat(l.cantidad),
      precio_unitario: parseFloat(l.precioUnitario),
      subtotal:
        Math.round(parseFloat(l.cantidad) * parseFloat(l.precioUnitario) * 100) / 100,
      orden: idx,
    })),
    subtotal: totals.subtotal,
    impuestos: totals.impuestos,
    total: totals.total,
  }
}
