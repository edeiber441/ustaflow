type CellValue = string | number | boolean | null | undefined

export type CSVColumn<T> = {
  key: keyof T
  header: string
}

function escapeCell(value: CellValue): string {
  if (value === null || value === undefined) return ""
  const str = String(value)
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

/**
 * Convierte un array de filas en un string CSV (RFC 4180).
 */
export function toCSV<T>(rows: T[], columns: CSVColumn<T>[]): string {
  const header = columns.map((c) => escapeCell(c.header)).join(",")
  const body = rows
    .map((row) => columns.map((c) => escapeCell(row[c.key] as CellValue)).join(","))
    .join("\n")
  return `${header}\n${body}`
}

/**
 * Construye un nombre de archivo con fecha del día (YYYY-MM-DD).
 */
export function datedFilename(prefix: string, ext = "csv"): string {
  const d = new Date()
  const date = d.toISOString().slice(0, 10)
  return `${prefix}-${date}.${ext}`
}

/**
 * Dispara la descarga de un CSV en el navegador (client-side).
 * Se usa dentro de un onClick: downloadCSV(`clientes-...`, csvString)
 */
export function downloadCSV(filename: string, csv: string): void {
  // BOM para que Excel detecte UTF-8 correctamente
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
