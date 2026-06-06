import { z } from "zod"

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres`)
    .optional()
    .or(z.literal(""))

const requiredMoney = (label: string) =>
  z
    .string()
    .min(1, `${label} es obligatorio`)
    .refine(
      (v) => /^\d+(\.\d{1,2})?$/.test(v.trim()),
      `${label} inválido (usa hasta 2 decimales, sin negativos)`,
    )
    .refine((v) => parseFloat(v) >= 0, `${label} no puede ser negativo`)

export const servicioSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, "El nombre es obligatorio")
    .max(120, "Máximo 120 caracteres"),
  precio: requiredMoney("El precio"),
  duracion_min: z
    .string()
    .optional()
    .refine(
      (v) => !v || /^\d+$/.test(v.trim()),
      "Duración inválida (solo minutos enteros)",
    )
    .refine(
      (v) => !v || (parseInt(v, 10) >= 1 && parseInt(v, 10) <= 1440),
      "Duración debe estar entre 1 y 1440 minutos",
    ),
  descripcion: optionalText(500),
  activo: z.enum(["true", "false"]),
})
export type ServicioInput = z.infer<typeof servicioSchema>

export function normalizeServicio(data: ServicioInput): {
  nombre: string
  precio: number
  duracion_min: number | null
  descripcion: string | null
  activo: boolean
} {
  return {
    nombre: data.nombre,
    // Redondeo explícito a 2 decimales para evitar errores de coma flotante
    // (e.g. 0.1 + 0.2 = 0.30000000000000004) que la columna numeric(12,2)
    // truncaría al guardar y se vería diferente al recargar.
    precio: Math.round(parseFloat(data.precio) * 100) / 100,
    duracion_min:
      data.duracion_min && data.duracion_min.length > 0
        ? parseInt(data.duracion_min, 10)
        : null,
    descripcion:
      data.descripcion && data.descripcion.length > 0 ? data.descripcion : null,
    activo: data.activo === "true",
  }
}
