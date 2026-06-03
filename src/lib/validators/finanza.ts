import { z } from "zod"

export const movimientoSchema = z.object({
  tipo: z.enum(["ingreso", "gasto"]),
  /**
   * En el form el monto llega como string. Validamos que sea decimal positivo
   * con hasta 2 decimales y lo normalizamos a número en el server action.
   */
  monto: z
    .string()
    .min(1, "El monto es obligatorio")
    .refine(
      (v) => /^\d+(\.\d{1,2})?$/.test(v.trim()),
      "Monto inválido (usa hasta 2 decimales, sin negativos)"
    )
    .refine(
      (v) => parseFloat(v) >= 0,
      "El monto no puede ser negativo"
    ),
  fecha: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida (YYYY-MM-DD)"),
  descripcion: z
    .string()
    .trim()
    .max(200, "Máximo 200 caracteres")
    .optional()
    .or(z.literal("")),
})

export type MovimientoInput = z.infer<typeof movimientoSchema>

/** Normaliza el resultado del form a los tipos de la DB. */
export function normalizeMovimiento(data: MovimientoInput): {
  tipo: "ingreso" | "gasto"
  monto: number
  fecha: string
  descripcion: string | null
} {
  return {
    tipo: data.tipo,
    monto: parseFloat(data.monto),
    fecha: data.fecha,
    descripcion: data.descripcion && data.descripcion.length > 0 ? data.descripcion : null,
  }
}
