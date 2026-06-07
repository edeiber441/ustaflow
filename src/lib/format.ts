/**
 * Formateo monetario determinista (compatible SSR/CSR).
 *
 * ⚠️  Por qué NO usamos `Intl.NumberFormat`:
 *    - La salida de `Intl.NumberFormat("es-CO", { style: "currency", currency: "COP" })`
 *      difiere entre Node.js (ICU C) y los navegadores (ICU JS): a veces usa
 *      U+00A0 (non-breaking space) entre `$` y el número, otras veces un
 *      espacio normal (U+0020). Eso produce un `Hydration failed` en cada
 *      `formatCOP` / `formatCOPDecimal` que renderiza un Client Component.
 *    - Esta implementación es pura, sin `Intl`, y produce el MISMO string
 *      en server y client.
 *
 * Formato colombiano: `$ 1.234.567,89`
 *  - `$` + espacio normal (U+0020) + entero con `.` como separador de miles
 *  - `,` como separador decimal, hasta 2 dígitos.
 */

/**
 * Inserta puntos como separador de miles y, opcionalmente, decimales con coma.
 * No usa `Intl` para que server y client produzcan el mismo string.
 */
function formatNumberParts(n: number, decimals: number): string {
  // Redondeo a los decimales pedidos.
  const factor = 10 ** decimals
  const rounded = Math.round(n * factor) / factor
  const negative = rounded < 0
  const abs = Math.abs(rounded)

  // toFixed con `decimals` dígitos; el resultado SIEMPRE tiene punto decimal.
  const fixed = abs.toFixed(decimals)
  const [intRaw, decRaw] = fixed.split(".")
  // Miles: cada 3 dígitos desde la derecha.
  const intWithDots = intRaw.replace(/\B(?=(\d{3})+(?!\d))/g, ".")
  const body = decimals > 0 ? `${intWithDots},${decRaw}` : intWithDots
  return negative ? `-${body}` : body
}

/** Formatea como moneda colombiana sin decimales (resúmenes grandes). */
export function formatCOP(n: number): string {
  const safe = Number.isFinite(n) ? n : 0
  return `$ ${formatNumberParts(safe, 0)}`
}

/**
 * Formatea como moneda colombiana con hasta 2 decimales (montos en tablas).
 * Si el número es entero, lo muestra sin coma decimal (más limpio).
 */
export function formatCOPDecimal(n: number): string {
  const safe = Number.isFinite(n) ? n : 0
  if (Number.isInteger(safe)) {
    return `$ ${formatNumberParts(safe, 0)}`
  }
  return `$ ${formatNumberParts(safe, 2)}`
}

/**
 * Trunca un texto a `max` caracteres SIN cortar palabras a la mitad.
 * Si el texto es más largo, agrega "…" al final.
 *
 * Útil para descripciones de producto en la grilla del catálogo
 * (queremos que se vean tarjetas uniformes aunque la descripción sea
 * un párrafo entero).
 */
export function truncarTexto(texto: string, max: number): string {
  const t = texto.trim()
  if (t.length <= max) return t
  // Recortamos al límite y luego al último espacio entero para no
  // cortar palabras. Si no hay espacio, cortamos duro.
  const slice = t.slice(0, max)
  const lastSpace = slice.lastIndexOf(" ")
  const base = lastSpace > max * 0.5 ? slice.slice(0, lastSpace) : slice
  return `${base.trimEnd()}…`
}
