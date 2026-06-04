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
 *  - `comision_pct` legacy se conserva en la DB pero el form solo emite los
 *    dos nuevos. En la normalización, si los nuevos son 0 y el legacy tiene
 *    valor, se respeta el legacy.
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
  /** Mantenido por compat: la DB lo acepta pero la UI ya no lo edita. */
  comision_pct: number
  activo: boolean
} {
  const comision_pct_servicio = parseFloat(data.comision_pct_servicio)
  const comision_pct_producto = parseFloat(data.comision_pct_producto)
  return {
    nombre: data.nombre,
    email: data.email && data.email.length > 0 ? data.email : null,
    telefono:
      data.telefono && data.telefono.length > 0 ? data.telefono : null,
    comision_pct_servicio,
    comision_pct_producto,
    // Por compat: mantenemos el campo legacy sincronizado con el de servicio
    comision_pct: comision_pct_servicio,
    activo: data.activo === "true",
  }
}
