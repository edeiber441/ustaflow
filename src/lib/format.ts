const COP_FORMATTER = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
})

const DECIMAL_FORMATTER = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 2,
})

/** Formatea como moneda colombiana sin decimales (default para resúmenes grandes). */
export function formatCOP(n: number): string {
  return COP_FORMATTER.format(n)
}

/** Formatea como moneda colombiana con hasta 2 decimales (para montos en tablas). */
export function formatCOPDecimal(n: number): string {
  return DECIMAL_FORMATTER.format(n)
}
