import { z } from "zod"

const HEX_RE = /^#[0-9a-fA-F]{6}$/

export const categoriaSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, "El nombre es obligatorio")
    .max(60, "Máximo 60 caracteres"),
  color: z
    .string()
    .trim()
    .min(1, "Selecciona un color")
    .regex(HEX_RE, "Color inválido (usa formato #rrggbb)"),
  descripcion: z
    .string()
    .trim()
    .max(500, "Máximo 500 caracteres")
    .optional()
    .or(z.literal("")),
})

export type CategoriaInput = z.infer<typeof categoriaSchema>

export function normalizeCategoria(data: CategoriaInput): {
  nombre: string
  color: string
  descripcion: string | null
} {
  return {
    nombre: data.nombre,
    color: data.color.toLowerCase(),
    descripcion:
      data.descripcion && data.descripcion.length > 0
        ? data.descripcion
        : null,
  }
}
