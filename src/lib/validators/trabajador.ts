import { z } from "zod"

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres`)
    .optional()
    .or(z.literal(""))

const optionalEmail = z
  .string()
  .trim()
  .max(160, "Máximo 160 caracteres")
  .optional()
  .or(z.literal(""))
  .refine(
    (v) => !v || z.string().email().safeParse(v).success,
    "Email inválido",
  )

const pctString = (label: string) =>
  z
    .string()
    .min(1, `${label} es obligatoria`)
    .refine(
      (v) => /^\d+(\.\d{1,2})?$/.test(v.trim()),
      `${label} inválida (usa hasta 2 decimales)`,
    )
    .refine(
      (v) => {
        const n = parseFloat(v)
        return n >= 0 && n <= 100
      },
      `${label} debe estar entre 0 y 100`,
    )

/**
 * Esquema del colaborador (post migración 008):
 *  - Dos comisiones diferenciadas: servicio y producto.
 *  - El campo legacy `comision_pct` (v1) se eliminó en la migración 021.
 */
export const trabajadorSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, "El nombre es obligatorio")
    .max(120, "Máximo 120 caracteres"),
  email: optionalEmail,
  telefono: optionalText(40),
  comision_pct_servicio: pctString("Comisión por servicio"),
  comision_pct_producto: pctString("Comisión por producto"),
  activo: z.enum(["true", "false"]),
})
export type TrabajadorInput = z.infer<typeof trabajadorSchema>

export function normalizeTrabajador(data: TrabajadorInput): {
  nombre: string
  email: string | null
  telefono: string | null
  comision_pct_servicio: number
  comision_pct_producto: number
  activo: boolean
} {
  // Redondeo explícito a 2 decimales para evitar errores de coma flotante
  // (e.g. 0.1 + 0.2 = 0.30000000000000004) que la columna numeric(5,2)
  // truncaría al guardar y se vería diferente al recargar.
  const round2 = (v: number) => Math.round(v * 100) / 100
  const comision_pct_servicio = round2(parseFloat(data.comision_pct_servicio))
  const comision_pct_producto = round2(parseFloat(data.comision_pct_producto))
  return {
    nombre: data.nombre,
    email: data.email && data.email.length > 0 ? data.email : null,
    telefono:
      data.telefono && data.telefono.length > 0 ? data.telefono : null,
    comision_pct_servicio,
    comision_pct_producto,
    activo: data.activo === "true",
  }
}
