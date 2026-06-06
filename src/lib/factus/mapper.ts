import "server-only"

import type { Cliente, Factura, FacturaLinea, Tenant } from "@/types/database"

/**
 * Mapper de una factura interna → payload de `POST /v2/bills/validate` (Factus).
 *
 * Factus usa su PROPIO catálogo de IDs (distinto a los códigos DIAN de 2
 * dígitos que guardamos en `@/lib/dian/codes`). Aquí traducimos del modelo
 * interno (enum `DocumentType`, etc.) a los IDs que espera Factus.
 *
 * Referencia de catálogos Factus (sandbox):
 *   - identification_document_id (tipo de documento del adquiriente)
 *   - legal_organization_id      (1 = Persona Jurídica, 2 = Persona Natural)
 *   - tribute_id (customer)       (18 = IVA, 21 = No responsable de IVA)
 *   - tribute_id (item)           (1 = IVA, 4 = INC, 21 = No aplica)
 *   - unit_measure_id             (70 = Unidad)
 *   - standard_code_id            (1 = Estándar de adopción del contribuyente)
 *
 * Si algún catálogo de tu cuenta difiere, ajusta las constantes de abajo.
 * Server-only: no importar desde Client Components.
 */

// ---------------------------------------------------------------------------
// Error tipado
// ---------------------------------------------------------------------------

/** Falta el rango de numeración (Resolución DIAN) en el tenant. */
export class MissingNumberingRangeError extends Error {
  constructor(
    message = "Configura el Rango de Numeración (Resolución DIAN) de Factus en Configuración → Facturación Electrónica antes de emitir.",
  ) {
    super(message)
    this.name = "MissingNumberingRangeError"
  }
}

// ---------------------------------------------------------------------------
// Catálogos Factus (defaults sandbox)
// ---------------------------------------------------------------------------

/** Enum interno `DocumentType` → `identification_document_id` de Factus. */
const DOCUMENT_TYPE_TO_FACTUS_ID: Record<string, number> = {
  RC: 1, // Registro civil
  TI: 2, // Tarjeta de identidad
  CC: 3, // Cédula de ciudadanía
  CE: 5, // Cédula de extranjería
  NIT: 6, // NIT
  PP: 7, // Pasaporte
  DE: 8, // Documento de identificación extranjero
}

/** Default cuando el cliente no tiene tipo de documento: Cédula de ciudadanía. */
const DEFAULT_IDENTIFICATION_DOCUMENT_ID = 3

/** Persona Jurídica (1) si NIT; Persona Natural (2) en cualquier otro caso. */
const LEGAL_ORG_JURIDICA = 1
const LEGAL_ORG_NATURAL = 2

/** Tributo del adquiriente: 21 = No responsable de IVA (lo más común). */
const CUSTOMER_TRIBUTE_NO_IVA = 21

/** Tributo por línea: 1 = IVA. */
const ITEM_TRIBUTE_IVA = 1

/** Unidad de medida por defecto: 70 = Unidad. */
const DEFAULT_UNIT_MEASURE_ID = 70

/** Estándar de adopción del contribuyente. */
const DEFAULT_STANDARD_CODE_ID = 1

/** Forma de pago: 1 = Contado, 2 = Crédito. Solo emitimos facturas pagadas. */
const PAYMENT_FORM_CONTADO = "1"

/** Medio de pago por defecto: 10 = Efectivo (catálogo DIAN). */
const DEFAULT_PAYMENT_METHOD_CODE = "10"

// ---------------------------------------------------------------------------
// Tipos del payload
// ---------------------------------------------------------------------------

export type FactusBillCustomer = {
  identification: string
  dv?: string
  company?: string
  trade_name?: string
  names?: string
  address?: string
  email?: string
  phone?: string
  legal_organization_id: number
  tribute_id: number
  identification_document_id: number
}

export type FactusBillItem = {
  code_reference: string
  name: string
  quantity: number
  discount_rate: number
  price: number
  tax_rate: string
  unit_measure_id: number
  standard_code_id: number
  is_excluded: number
  tribute_id: number
}

export type FactusBillPayload = {
  numbering_range_id: number
  reference_code: string
  observation: string
  payment_form: string
  payment_method_code: string
  customer: FactusBillCustomer
  items: FactusBillItem[]
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Formatea un porcentaje numérico al string que Factus espera ("19.00"). */
function formatTaxRate(percentage: number): string {
  const n = Number.isFinite(percentage) ? Math.max(0, Math.min(100, percentage)) : 0
  return n.toFixed(2)
}

/** Redondea a 2 decimales (precios). */
function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100
}

// ---------------------------------------------------------------------------
// Mapper principal
// ---------------------------------------------------------------------------

/**
 * Construye el payload de `POST /v2/bills/validate`.
 *
 * @throws {MissingNumberingRangeError} si el tenant no tiene
 *   `factus_numbering_range_id` configurado.
 */
export function mapFacturaToFactusPayload(
  factura: Factura,
  lineas: FacturaLinea[],
  cliente: Cliente | null,
  tenant: Tenant,
): FactusBillPayload {
  const numberingRangeId = tenant.factus_numbering_range_id
  if (numberingRangeId == null) {
    throw new MissingNumberingRangeError()
  }

  // --- Adquiriente (customer) ---
  const docType = cliente?.document_type ?? null
  const identificationDocumentId =
    (docType && DOCUMENT_TYPE_TO_FACTUS_ID[docType]) ||
    DEFAULT_IDENTIFICATION_DOCUMENT_ID
  const isJuridica = docType === "NIT"

  const nombre = (cliente?.nombre ?? "Consumidor final").trim()
  const customer: FactusBillCustomer = {
    // Factus exige identificación. Sin cliente usamos "222222222222"
    // (consumidor final genérico de la DIAN).
    identification: (cliente?.document_number ?? "222222222222").trim(),
    legal_organization_id: isJuridica ? LEGAL_ORG_JURIDICA : LEGAL_ORG_NATURAL,
    tribute_id: CUSTOMER_TRIBUTE_NO_IVA,
    identification_document_id: identificationDocumentId,
  }
  if (isJuridica) {
    customer.company = nombre
  } else {
    customer.names = nombre
  }
  if (cliente?.dv) customer.dv = cliente.dv
  if (cliente?.address) customer.address = cliente.address
  if (cliente?.email) customer.email = cliente.email
  if (cliente?.telefono) customer.phone = cliente.telefono

  // --- Ítems ---
  const items: FactusBillItem[] = lineas.map((l, idx) => {
    const excluded = l.tax_code === "ZZ" || l.tax_percentage === 0
    return {
      code_reference:
        l.producto_id ?? l.servicio_id ?? `LINE-${idx + 1}`,
      name: l.descripcion,
      quantity: l.cantidad,
      discount_rate: round2(l.discount_pct ?? 0),
      price: round2(l.precio_unitario),
      tax_rate: formatTaxRate(l.tax_percentage),
      unit_measure_id: DEFAULT_UNIT_MEASURE_ID,
      standard_code_id: DEFAULT_STANDARD_CODE_ID,
      is_excluded: excluded ? 1 : 0,
      tribute_id: ITEM_TRIBUTE_IVA,
    }
  })

  return {
    numbering_range_id: numberingRangeId,
    reference_code: factura.numero,
    observation: factura.notas ?? "",
    payment_form: PAYMENT_FORM_CONTADO,
    payment_method_code: DEFAULT_PAYMENT_METHOD_CODE,
    customer,
    items,
  }
}
