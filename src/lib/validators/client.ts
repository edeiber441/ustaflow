import { z } from "zod"
import type { DocumentType } from "@/types/database"

/** Tipos de documento aceptados (alineados con `clientes.document_type`). */
export const DOCUMENT_TYPES = [
  "CC",
  "NIT",
  "CE",
  "TI",
  "PP",
  "RC",
  "DE",
] as const

/**
 * Esquema de cliente extendido (migración 011) con los campos
 * obligatorios para facturación DIAN:
 *  - document_type   (CC, NIT, CE…)
 *  - document_number (NIT o número de identificación)
 *  - address         (dirección fiscal)
 *  - city            (ciudad / municipio)
 *
 * Para mantener compatibilidad con clientes existentes (registrados antes
 * de la migración 011) los nuevos campos son **opcionales en el form**,
 * pero se mostrarán como obligatorios en la UI con un asterisco y se
 * exigirán cuando el cliente se use en una factura electrónica.
 */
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
    .optional()
    .refine(
      (v) =>
        !v ||
        /^\+57[0-9]{10}$/.test(v) ||
        /^[0-9+\-\s()]{7,40}$/.test(v),
      "Formato inválido (ej. +57 300 123 4567)",
    ),
  notas: z
    .string()
    .trim()
    .max(1000, "Máximo 1000 caracteres")
    .optional(),
  documentType: z
    .enum(DOCUMENT_TYPES, { message: "Tipo de documento inválido" })
    .optional()
    .or(z.literal("")),
  documentNumber: z
    .string()
    .trim()
    .max(40, "Máximo 40 caracteres")
    .optional()
    .refine(
      (v) => !v || /^[0-9A-Za-z\-]{3,40}$/.test(v),
      "Solo letras, números y guiones (3-40)"
    ),
  address: z
    .string()
    .trim()
    .max(200, "Máximo 200 caracteres")
    .optional(),
  city: z
    .string()
    .trim()
    .max(120, "Máximo 120 caracteres")
    .optional(),
})

export type ClienteInput = z.infer<typeof clienteSchema>

/**
 * Convierte strings vacíos a null para guardar en la DB.
 * Acepta un objeto parcial para tolerar registros legacy que aún no
 * tengan los campos DIAN.
 */
export function normalizeCliente(
  data: Partial<ClienteInput>
): {
  nombre: string
  email: string | null
  telefono: string | null
  notas: string | null
  document_type: DocumentType | null
  document_number: string | null
  address: string | null
  city: string | null
} {
  return {
    nombre: (data.nombre ?? "").trim(),
    email: data.email && data.email.length > 0 ? data.email : null,
    telefono: data.telefono && data.telefono.length > 0 ? data.telefono : null,
    notas: data.notas && data.notas.length > 0 ? data.notas : null,
    document_type:
      data.documentType && (data.documentType as string).length > 0
        ? (data.documentType as DocumentType)
        : null,
    document_number:
      data.documentNumber && data.documentNumber.length > 0
        ? data.documentNumber
        : null,
    address: data.address && data.address.length > 0 ? data.address : null,
    city: data.city && data.city.length > 0 ? data.city : null,
  }
}
