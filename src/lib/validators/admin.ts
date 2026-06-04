import { z } from "zod"

export const createUserSchema = z.object({
  email: z
    .string()
    .min(1, "El email es obligatorio")
    .trim()
    .toLowerCase()
    .email("Email inválido"),
  businessName: z
    .string()
    .min(1, "El nombre del negocio es obligatorio")
    .max(120, "Máximo 120 caracteres")
    .trim(),
  initialPeriod: z.enum([
    "1 semana",
    "2 semanas",
    "1 mes",
    "3 meses",
    "6 meses",
    "1 año",
    "Vitalicio",
  ]),
  notes: z
    .string()
    .trim()
    .max(1000, "Máximo 1000 caracteres")
    .optional()
    .or(z.literal("")),
})

export type CreateUserInput = z.infer<typeof createUserSchema>

export const updateMembershipSchema = z
  .object({
    period: z.enum([
      "1 semana",
      "2 semanas",
      "1 mes",
      "3 meses",
      "6 meses",
      "1 año",
      "Vitalicio",
      "Personalizado",
    ]),
    customEndDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida (YYYY-MM-DD)")
      .optional()
      .or(z.literal("")),
    isActive: z.boolean(),
    notes: z
      .string()
      .trim()
      .max(1000, "Máximo 1000 caracteres")
      .optional()
      .or(z.literal("")),
    businessName: z
      .string()
      .trim()
      .max(120, "Máximo 120 caracteres")
      .optional()
      .or(z.literal("")),
  })
  .refine(
    (data) => data.period !== "Personalizado" || (data.customEndDate && data.customEndDate.length > 0),
    {
      message: "Selecciona una fecha de fin",
      path: ["customEndDate"],
    }
  )

export type UpdateMembershipInput = z.infer<typeof updateMembershipSchema>

export const editUserSchema = z.object({
  fullName: z
    .string()
    .trim()
    .max(120, "Máximo 120 caracteres")
    .optional()
    .or(z.literal("")),
  email: z
    .string()
    .trim()
    .min(1, "El email es obligatorio")
    .toLowerCase()
    .email("Email inválido"),
  role: z.enum(["owner", "worker", "superadmin"]),
  isActive: z.boolean(),
})

export type EditUserInput = z.infer<typeof editUserSchema>
