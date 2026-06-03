import { z } from "zod"

/** Validador del formulario público de reserva (sin auth). */
export const publicBookingSchema = z
  .object({
    nombre: z
      .string()
      .min(1, "Tu nombre es obligatorio")
      .max(120, "Máximo 120 caracteres")
      .trim(),
    email: z
      .string()
      .min(1, "El email es obligatorio")
      .trim()
      .toLowerCase()
      .email("Email inválido"),
    telefono: z
      .string()
      .trim()
      .max(40, "Máximo 40 caracteres")
      .optional()
      .or(z.literal("")),
    fecha: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida"),
    horaInicio: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora de inicio inválida (HH:MM)"),
    horaFin: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora de fin inválida (HH:MM)"),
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
    }
  )
  .refine((data) => data.horaFin > data.horaInicio, {
    message: "La hora de fin debe ser posterior a la de inicio",
    path: ["horaFin"],
  })

export type PublicBookingInput = z.infer<typeof publicBookingSchema>
