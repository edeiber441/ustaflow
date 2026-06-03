import { z } from "zod"

export const clienteSchema = z.object({
  nombre: z
    .string()
    .min(1, "El nombre es obligatorio")
    .max(120, "Máximo 120 caracteres")
    .trim(),
  email: z
    .string()
    .trim()
    .max(160)
    .optional()
    .refine(
      (v) => !v || z.string().email().safeParse(v).success,
      "Email inválido"
    ),
  telefono: z
    .string()
    .trim()
    .max(40, "Máximo 40 caracteres")
    .optional(),
  notas: z
    .string()
    .trim()
    .max(1000, "Máximo 1000 caracteres")
    .optional(),
})

export type ClienteInput = z.infer<typeof clienteSchema>

/** Convierte strings vacíos a null para guardar en la DB. */
export function normalizeCliente(
  data: ClienteInput
): {
  nombre: string
  email: string | null
  telefono: string | null
  notas: string | null
} {
  return {
    nombre: data.nombre,
    email: data.email && data.email.length > 0 ? data.email : null,
    telefono: data.telefono && data.telefono.length > 0 ? data.telefono : null,
    notas: data.notas && data.notas.length > 0 ? data.notas : null,
  }
}
