import { z } from "zod"

/**
 * Validador de citas (FASE 5 — multi-tenant + RBAC).
 * - fecha: YYYY-MM-DD
 * - horaInicio / horaFin: HH:MM (24h)
 * - clienteId: opcional (citas sin cliente asignado)
 * - trabajadorId: OBLIGATORIO (lo requiere el trigger de overlap)
 * - servicioId: OBLIGATORIO (define duración y precio por defecto)
 */
export const citaSchema = z
  .object({
    fecha: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida (YYYY-MM-DD)"),
    horaInicio: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora de inicio inválida (HH:MM)"),
    horaFin: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora de fin inválida (HH:MM)"),
    clienteId: z
      .string()
      .trim()
      .optional()
      .refine(
        (v) => !v || z.string().uuid().safeParse(v).success,
        "Cliente inválido",
      ),
    trabajadorId: z
      .string()
      .trim()
      .min(1, "Selecciona un colaborador")
      .refine(
        (v) => z.string().uuid().safeParse(v).success,
        "Colaborador inválido",
      ),
    servicioId: z
      .string()
      .trim()
      .min(1, "Selecciona un servicio")
      .refine(
        (v) => z.string().uuid().safeParse(v).success,
        "Servicio inválido",
      ),
    estado: z.enum(["agendada", "completada", "cancelada", "no_asistio"]),
    titulo: z.string().trim().max(120, "Máximo 120 caracteres").optional(),
    notas: z.string().trim().max(500, "Máximo 500 caracteres").optional(),
  })
  .refine(
    (data) => data.horaFin > data.horaInicio,
    {
      message: "La hora de fin debe ser posterior a la de inicio",
      path: ["horaFin"],
    },
  )

export type CitaInput = z.infer<typeof citaSchema>

/** Normaliza el resultado: vacíos → null para la DB. */
export function normalizeCita(data: CitaInput): {
  fecha: string
  horaInicio: string
  horaFin: string
  clienteId: string | null
  trabajadorId: string
  servicioId: string
  estado: CitaInput["estado"]
  titulo: string | null
  notas: string | null
} {
  return {
    fecha: data.fecha,
    horaInicio: data.horaInicio,
    horaFin: data.horaFin,
    clienteId: data.clienteId && data.clienteId.length > 0 ? data.clienteId : null,
    trabajadorId: data.trabajadorId,
    servicioId: data.servicioId,
    estado: data.estado,
    titulo: data.titulo && data.titulo.length > 0 ? data.titulo : null,
    notas: data.notas && data.notas.length > 0 ? data.notas : null,
  }
}
