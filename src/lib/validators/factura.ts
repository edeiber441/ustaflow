import { z } from "zod"

/** Estados permitidos de factura (post migración 008). */
export const ESTADOS_FACTURA = ["emitida", "pagada", "no_pagada"] as const

/** Tipos de línea posibles. Determinan si la línea descuenta stock o suma a comisiones. */
export const LINEA_TIPOS = ["producto", "servicio", "manual"] as const
export const LineaTipoSchema = z.enum(LINEA_TIPOS)

/** Una línea del detalle de la factura (form la envía como string). */
export const facturaLineaSchema = z
  .object({
    /** Si tiene id, es línea existente (se actualizará); si no, es nueva. */
    id: z.string().uuid().optional(),
    tipo: LineaTipoSchema,
    productoId: z
      .string()
      .uuid()
      .optional()
      .or(z.literal("")),
    servicioId: z
      .string()
      .uuid()
      .optional()
      .or(z.literal("")),
    trabajadorId: z
      .string()
      .uuid()
      .optional()
      .or(z.literal("")),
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
  .superRefine((data, ctx) => {
    if (data.tipo === "producto" && !data.productoId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["productoId"],
        message: "Selecciona un producto",
      })
    }
    if (data.tipo === "servicio") {
      if (!data.servicioId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["servicioId"],
          message: "Selecciona un servicio",
        })
      }
      if (!data.trabajadorId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["trabajadorId"],
          message: "Selecciona el colaborador que realizó el servicio",
        })
      }
    }
  })

/**
 * Esquema de factura simplificado (post migración 008):
 *  - Sin tasa de impuesto, sin fecha de vencimiento.
 *  - Estado: solo 3 valores (emitida, pagada, no_pagada).
 *  - El total es igual al subtotal.
 */
export const facturaSchema = z.object({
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
  estado: z.enum(ESTADOS_FACTURA),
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

export type FacturaInput = z.infer<typeof facturaSchema>
export type FacturaLineaInput = z.infer<typeof facturaLineaSchema>
export type LineaTipo = (typeof LINEA_TIPOS)[number]
export type EstadoFacturaUI = (typeof ESTADOS_FACTURA)[number]

/** Calcula el subtotal a partir de las líneas (sin impuestos). */
export function computeTotals(lineas: FacturaLineaInput[]): {
  subtotal: number
  total: number
} {
  const subtotal = lineas.reduce(
    (acc, l) => acc + parseFloat(l.cantidad) * parseFloat(l.precioUnitario),
    0
  )
  const total = Math.round(subtotal * 100) / 100
  return {
    subtotal: Math.round(subtotal * 100) / 100,
    total,
  }
}

/** Normaliza los datos del form a la forma que espera la DB. */
export function normalizeFactura(data: FacturaInput): {
  cliente_id: string | null
  fecha_emision: string
  estado: EstadoFacturaUI
  notas: string | null
  lineas: {
    id?: string
    tipo: LineaTipo
    producto_id: string | null
    servicio_id: string | null
    trabajador_id: string | null
    descripcion: string
    cantidad: number
    precio_unitario: number
    subtotal: number
    orden: number
  }[]
  subtotal: number
  total: number
} {
  const totals = computeTotals(data.lineas)
  return {
    cliente_id:
      data.clienteId && data.clienteId.length > 0 ? data.clienteId : null,
    fecha_emision: data.fechaEmision,
    estado: data.estado,
    notas: data.notas && data.notas.length > 0 ? data.notas : null,
    lineas: data.lineas.map((l, idx) => ({
      id: l.id,
      tipo: l.tipo,
      producto_id: l.productoId ? l.productoId : null,
      servicio_id: l.servicioId ? l.servicioId : null,
      trabajador_id: l.trabajadorId ? l.trabajadorId : null,
      descripcion: l.descripcion,
      cantidad: parseFloat(l.cantidad),
      precio_unitario: parseFloat(l.precioUnitario),
      subtotal:
        Math.round(parseFloat(l.cantidad) * parseFloat(l.precioUnitario) * 100) / 100,
      orden: idx,
    })),
    subtotal: totals.subtotal,
    total: totals.total,
  }
}
