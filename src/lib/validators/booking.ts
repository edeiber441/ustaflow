import { z } from "zod"

/**
 * Validador del formulario público de reserva (sin auth).
 * - servicioId / trabajadorId: obligatorios (lo requiere el trigger de overlap).
 */
export const publicBookingSchema = z
  .object({
    nombre: z
      .string()
      .min(1, "Tu nombre completo es obligatorio")
      .max(120, "Máximo 120 caracteres")
      .trim(),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email("Email inválido")
      .max(160, "Máximo 160 caracteres")
      .optional()
      .or(z.literal("")),
    telefono: z
      .string()
      .trim()
      .regex(
        /^\+57[0-9]{10}$/,
        "Tu celular debe tener 10 dígitos (ej. +57 300 123 4567)",
      ),
    servicioId: z
      .string()
      .trim()
      .min(1, "Selecciona un servicio")
      .refine(
        (v) => z.string().uuid().safeParse(v).success,
        "Servicio inválido",
      ),
    trabajadorId: z
      .string()
      .trim()
      .min(1, "Selecciona un colaborador")
      .refine(
        (v) => z.string().uuid().safeParse(v).success,
        "Colaborador inválido",
      ),
    fecha: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida"),
    horaInicio: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora de inicio inválida (HH:MM)"),
    horaFin: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora de fin inválida (HH:MM)")
      .optional()
      .or(z.literal("")),
    notas: z
      .string()
      .trim()
      .max(500, "Máximo 500 caracteres")
      .optional()
      .or(z.literal("")),
  })
  .refine(
    (data) => {
      // La fecha no puede ser en el pasado (comparamos a día local)
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      const f = new Date(`${data.fecha}T00:00:00`)
      return f.getTime() >= today.getTime()
    },
    {
      message: "La fecha no puede ser en el pasado",
      path: ["fecha"],
    },
  )

export type PublicBookingInput = z.infer<typeof publicBookingSchema>
