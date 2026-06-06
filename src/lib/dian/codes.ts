/**
 * Catálogo de códigos DIAN requeridos por el e-Provider de Alegra.
 *
 * Fuentes:
 *   - Tabla de tipos de identificación:
 *     https://e-provider-docs.alegra.com/reference/getidentificationtypes.md
 *   - Formas de pago (PaymentForm): OpenAPI `paymentForm.enum = ["1", "2"]`.
 *   - Métodos de pago (PaymentMethod): tabla DIAN de medios de pago
 *     (códigos "01"-"ZZ"). Lista parcial con los más comunes en UstaFlow.
 *   - Tributos/impuestos: tabla DIAN (códigos "01"=IVA, "04"=INC, etc.).
 *   - Unidades de medida: tabla DIAN ("94"=Unidad es la más usada para
 *     servicios y productos al detal).
 *
 * La idea: una sola fuente de verdad para los códigos en español, accesibles
 * desde el form, los validadores Zod y el mapper de Alegra.
 */

// ----------------------------------------------------------------------------
// Identificación del adquiriente
// ----------------------------------------------------------------------------

/** Códigos DIAN de 2 dígitos para tipo de identificación. */
export const DIAN_IDENTIFICATION_TYPES = {
  "11": "Registro civil (RC)",
  "12": "Tarjeta de identidad (TI)",
  "13": "Cédula de ciudadanía (CC)",
  "21": "Cédula de extranjería (CE)",
  "22": "Documento de identificación extranjero (PA)",
  "31": "NIT",
  "41": "Pasaporte (PP)",
  "42": "Permiso Especial de Permanencia (PEP)",
  "47": "NIT de otro país",
  "48": "Documento Extranjero (DE)",
  "50": "NIT persona natural",
  "91": "NUIP",
} as const

export type DianIdentificationType = keyof typeof DIAN_IDENTIFICATION_TYPES

/** Tipos que requieren dígito de verificación (DV). Solo NIT. */
export const IDENTIFICATION_TYPES_REQUIRING_DV: DianIdentificationType[] = [
  "31",
]

/**
 * Mapea el enum interno `DocumentType` (migración 011) al código DIAN de 2 dígitos.
 *   CC  -> 13
 *   NIT -> 31
 *   CE  -> 21
 *   TI  -> 12
 *   PP  -> 41
 *   RC  -> 11
 *   DE  -> 48  (≈ "Documento Extranjero" en la nueva tabla)
 */
export const DOCUMENT_TYPE_TO_DIAN: Record<string, DianIdentificationType> = {
  CC: "13",
  NIT: "31",
  CE: "21",
  TI: "12",
  PP: "41",
  RC: "11",
  DE: "48",
}

/** Inverso: de código DIAN al enum interno. */
export const DIAN_TO_DOCUMENT_TYPE: Record<string, string> = Object.fromEntries(
  Object.entries(DOCUMENT_TYPE_TO_DIAN).map(([k, v]) => [v, k]),
)

// ----------------------------------------------------------------------------
// Responsabilidades / régimen tributario
// ----------------------------------------------------------------------------

/** Códigos de régimen tributario del adquiriente (campo `regimeCode`). */
export const DIAN_REGIME_CODES = {
  "O-13": "Gran contribuyente",
  "O-15": "Autorretenedor",
  "O-23": "Agente de retención IVA",
  "O-47": "Régimen simple de tributación",
  "R-99-PN": "No aplica – Otros",
} as const

export type DianRegimeCode = keyof typeof DIAN_REGIME_CODES

// ----------------------------------------------------------------------------
// Códigos de tributo (cliente: taxCode.id / línea: item.taxes[].taxCode)
// ----------------------------------------------------------------------------

/** Códigos de tributo que el cliente declara (campo `customer.taxCode.id`). */
export const DIAN_TAX_CODES_CUSTOMER = {
  "01": "IVA",
  "04": "INC",
  ZA: "IVA e INC",
  ZZ: "No aplica",
} as const

export type DianTaxCodeCustomer = keyof typeof DIAN_TAX_CODES_CUSTOMER

/** Default: 'ZZ' = No aplica. Es lo que la API asume si no se envía. */
export const DEFAULT_CUSTOMER_TAX_CODE: DianTaxCodeCustomer = "ZZ"

/**
 * Códigos de tributo por línea (campo `items[].taxes[].taxCode`).
 * Subset reducido de la tabla DIAN: los más comunes.
 */
export const DIAN_TAX_CODES_ITEM = {
  "01": "IVA",
  "04": "INC",
  "06": "IC (Impuesto al consumo)",
  "22": "Impuesto nacional al consumo de bebidas",
  ZZ: "No aplica (exento)",
} as const

export type DianTaxCodeItem = keyof typeof DIAN_TAX_CODES_ITEM

/** Default: '01' = IVA. */
export const DEFAULT_ITEM_TAX_CODE: DianTaxCodeItem = "01"

// ----------------------------------------------------------------------------
// Unidades de medida (campo `items[].unitCode`)
// ----------------------------------------------------------------------------

/** Códigos de unidades de medida DIAN. Subset reducido. */
export const DIAN_UNIT_CODES = {
  "94": "Unidad (servicios / productos al detal)",
  KGM: "Kilogramo",
  GRM: "Gramo",
  LTR: "Litro",
  MTR: "Metro",
  MTK: "Metro cuadrado",
  MTQ: "Metro cúbico",
  HUR: "Hora",
  MIN: "Minuto",
  DAY: "Día",
  PR: "Par",
  DZN: "Docena",
  BX: "Caja",
} as const

export type DianUnitCode = keyof typeof DIAN_UNIT_CODES

/** Default: '94' = Unidad. */
export const DEFAULT_UNIT_CODE: DianUnitCode = "94"

// ----------------------------------------------------------------------------
// Formas y medios de pago (campo `payments[]`)
// ----------------------------------------------------------------------------

/** Forma de pago (`paymentForm`): Contado vs Crédito. */
export const DIAN_PAYMENT_FORMS = {
  "1": "Contado",
  "2": "Crédito",
} as const

export type DianPaymentForm = keyof typeof DIAN_PAYMENT_FORMS

/** Default: '1' = Contado. */
export const DEFAULT_PAYMENT_FORM: DianPaymentForm = "1"

/**
 * Medios de pago (`paymentMethod`). Subset reducido de la tabla DIAN,
 * los más comunes para UstaFlow.
 *   "10"  = Efectivo
 *   "31"  = Transferencia débito
 *   "48"  = Tarjeta crédito
 *   "49"  = Tarjeta débito
 *   "42"  = Transferencia crédito
 *   "ZZZ" = Otro
 */
export const DIAN_PAYMENT_METHODS = {
  "10": "Efectivo",
  "31": "Transferencia débito",
  "42": "Transferencia crédito",
  "48": "Tarjeta crédito",
  "49": "Tarjeta débito",
  "47": "Cheque",
  "ZZZ": "Otro",
} as const

export type DianPaymentMethod = keyof typeof DIAN_PAYMENT_METHODS

/** Default: '10' = Efectivo. */
export const DEFAULT_PAYMENT_METHOD: DianPaymentMethod = "10"

// ----------------------------------------------------------------------------
// Helper: formatea el porcentaje de impuesto al string que espera la API
// ----------------------------------------------------------------------------

/**
 * Convierte un porcentaje numérico (19, 5, 8, 0) al string que Alegra
 * espera en `items[].taxes[].taxPercentage` (campo `string` con valor
 * numérico sin unidad; ej. `"19"` para 19%).
 */
export function formatTaxPercentage(percentage: number): string {
  if (!Number.isFinite(percentage) || percentage < 0) return "0"
  if (percentage > 100) return "100"
  return String(Number(percentage.toFixed(2)))
}
