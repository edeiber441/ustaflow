import { createGzip } from "zlib"
import { promisify } from "util"

const gzipAsync = promisify(createGzip)

export type CellValue = string | number | boolean | Date | null | undefined

export type XLSXColumn<T> = {
  header: string
  key: keyof T | string
  format?: (value: T) => CellValue
}

export type XLSXSheet<T> = {
  name: string
  columns: XLSXColumn<T>[]
  rows: T[]
}

function colLetter(n: number): string {
  let s = ""
  let i = n
  while (i >= 0) {
    s = String.fromCharCode(65 + (i % 26)) + s
    i = Math.floor(i / 26) - 1
  }
  return s
}

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
}

function cellRef(col: number, row: number): string {
  return `${colLetter(col)}${row + 1}`
}

function formatCellValue(value: CellValue): {
  type: "s" | "n" | "b" | "str" | null
  raw: string
} {
  if (value === null || value === undefined || value === "") {
    return { type: null, raw: "" }
  }
  if (value instanceof Date) {
    return { type: "n", raw: excelDateSerial(value).toString() }
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return { type: null, raw: "" }
    return { type: "n", raw: String(value) }
  }
  if (typeof value === "boolean") {
    return { type: "b", raw: value ? "1" : "0" }
  }
  return { type: "s", raw: xmlEscape(String(value)) }
}

function excelDateSerial(date: Date): number {
  const epoch = Date.UTC(1899, 11, 30)
  return (date.getTime() - epoch) / 86400000
}

function buildSheetXml<T>(sheet: XLSXSheet<T>): string {
  const rows: string[] = []
  const headerCells = sheet.columns
    .map((c, i) => `<c r="${cellRef(i, 0)}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(c.header)}</t></is></c>`)
    .join("")
  rows.push(`<row r="1">${headerCells}</row>`)

  for (let r = 0; r < sheet.rows.length; r++) {
    const row = sheet.rows[r]
    const cells: string[] = []
    for (let c = 0; c < sheet.columns.length; c++) {
      const col = sheet.columns[c]
      const raw = (row as Record<string, unknown>)[col.key as string]
      const formatted =
        col.format && raw !== undefined ? col.format(row) : (raw as CellValue)
      const f = formatCellValue(formatted)
      if (f.type === null) continue
      const ref = cellRef(c, r + 1)
      if (f.type === "s") {
        cells.push(
          `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${f.raw}</t></is></c>`,
        )
      } else {
        cells.push(`<c r="${ref}"><v>${f.raw}</v></c>`)
      }
    }
    rows.push(`<row r="${r + 2}">${cells.join("")}</row>`)
  }

  return [
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`,
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`,
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`,
    `<sheetFormatPr defaultRowHeight="15"/>`,
    `<sheetData>${rows.join("")}</sheetData>`,
    `</worksheet>`,
  ].join("")
}

function buildContentTypes(sheetCount: number): string {
  const overrides: string[] = []
  for (let i = 1; i <= sheetCount; i++) {
    overrides.push(
      `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
  }
  return [
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`,
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`,
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>`,
    `<Default Extension="xml" ContentType="application/xml"/>`,
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>`,
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>`,
    `<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>`,
    ...overrides,
    `</Types>`,
  ].join("")
}

function buildRootRels(): string {
  return [
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`,
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`,
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>`,
    `</Relationships>`,
  ].join("")
}

function buildWorkbookXml(sheetNames: string[]): string {
  const sheets = sheetNames
    .map((name, i) => `<sheet name="${xmlEscape(name)}" sheetId="${i + 1}" r:id="rId${i + 3}"/>`)
    .join("")
  return [
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`,
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`,
    // Obligatorio: las sheetViews dentro de cada sheet referencian un
    // workbookViewId; si no existe el libro, parsers estrictos (OnlyOffice,
    // Numbers) muestran la estructura interna cruda como texto en las celdas.
    `<bookViews><workbookView id="0" activeTab="0"/></bookViews>`,
    `<sheets>${sheets}</sheets>`,
    `</workbook>`,
  ].join("")
}

function buildWorkbookRels(sheetCount: number): string {
  const rels: string[] = []
  // rId1 -> styles, rId2 -> sharedStrings, rId3+ -> worksheets.
  rels.push(
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,
  )
  rels.push(
    `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>`,
  )
  for (let i = 1; i <= sheetCount; i++) {
    rels.push(
      `<Relationship Id="rId${i + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i}.xml"/>`,
    )
  }
  return [
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`,
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`,
    ...rels,
    `</Relationships>`,
  ].join("")
}

const SIG_LOCAL = 0x04034b50
const SIG_CENTRAL = 0x02014b50
const SIG_END = 0x06054b50

function dosTime(d = new Date()): { time: number; date: number } {
  const time =
    ((d.getHours() & 0x1f) << 11) |
    ((d.getMinutes() & 0x3f) << 5) |
    ((d.getSeconds() >> 1) & 0x1f)
  const date =
    (((d.getFullYear() - 1980) & 0x7f) << 9) |
    (((d.getMonth() + 1) & 0x0f) << 5) |
    (d.getDate() & 0x1f)
  return { time, date }
}

import { Buffer } from "buffer"
import { crc32 } from "zlib"

type Entry = {
  name: string
  data: Buffer
  crc: number
  size: number
  offset: number
  time: number
  date: number
}

function buildZip(parts: { name: string; data: Buffer }[]): Buffer {
  const { time, date } = dosTime()
  const entries: Entry[] = []
  const chunks: Buffer[] = []
  let offset = 0

  for (const p of parts) {
    const nameBuf = Buffer.from(p.name, "utf8")
    const data = p.data
    const crc = crc32(data)
    const entry: Entry = {
      name: p.name,
      data,
      crc,
      size: data.length,
      offset,
      time,
      date,
    }
    entries.push(entry)

    const local = Buffer.alloc(30)
    local.writeUInt32LE(SIG_LOCAL, 0)     // signature
    local.writeUInt16LE(20, 4)            // version needed to extract
    local.writeUInt16LE(0, 6)             // general purpose bit flag
    local.writeUInt16LE(0, 8)             // compression method (0 = stored)
    local.writeUInt16LE(time, 10)         // last mod file TIME
    local.writeUInt16LE(date, 12)         // last mod file DATE
    local.writeUInt32LE(crc, 14)          // crc-32
    local.writeUInt32LE(data.length, 18)  // compressed size
    local.writeUInt32LE(data.length, 22)  // uncompressed size
    local.writeUInt16LE(nameBuf.length, 26) // file name length
    local.writeUInt16LE(0, 28)            // extra field length

    chunks.push(local, nameBuf, data)
    offset += local.length + nameBuf.length + data.length
  }

  const centralStart = offset
  let centralSize = 0
  for (const e of entries) {
    const nameBuf = Buffer.from(e.name, "utf8")
    const central = Buffer.alloc(46)
    central.writeUInt32LE(SIG_CENTRAL, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0, 8)
    central.writeUInt16LE(0, 10)
    central.writeUInt16LE(e.time, 12)
    central.writeUInt16LE(e.date, 14)
    central.writeUInt32LE(e.crc, 16)
    central.writeUInt32LE(e.size, 20)
    central.writeUInt32LE(e.size, 24)
    central.writeUInt16LE(nameBuf.length, 28)
    central.writeUInt16LE(0, 30)
    central.writeUInt16LE(0, 32)
    central.writeUInt16LE(0, 34)
    central.writeUInt16LE(0, 36)
    central.writeUInt32LE(0, 38)
    central.writeUInt32LE(e.offset, 42)
    chunks.push(central, nameBuf)
    centralSize += central.length + nameBuf.length
  }

  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(SIG_END, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(centralSize, 12)
  eocd.writeUInt32LE(centralStart, 16)
  eocd.writeUInt16LE(0, 20)
  chunks.push(eocd)

  return Buffer.concat(chunks)
}

/** Estilos mínimos: fuente por defecto + sin formatos. */
const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="1">
    <font><sz val="11"/><name val="Calibri"/></font>
  </fonts>
  <fills count="1">
    <fill><patternFill patternType="none"/></fill>
  </fills>
  <borders count="1">
    <border><left/><right/><top/><bottom/><diagonal/></border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
  </cellXfs>
  <cellStyles count="1">
    <cellStyle name="Normal" xfId="0" builtinId="0"/>
  </cellStyles>
</styleSheet>`

/** SharedStrings vacío: las celdas usan `t="inlineStr"` así que no hace
 *  falta poblar strings compartidos, pero el archivo debe existir. */
const SHARED_STRINGS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="0" uniqueCount="0"/>`

export function buildXLSX<T>(sheets: XLSXSheet<T>[]): Buffer {
  if (sheets.length === 0) {
    sheets = [{ name: "Datos", columns: [], rows: [] }]
  }
  const parts: { name: string; data: Buffer }[] = []
  parts.push({
    name: "[Content_Types].xml",
    data: Buffer.from(buildContentTypes(sheets.length), "utf8"),
  })
  parts.push({
    name: "_rels/.rels",
    data: Buffer.from(buildRootRels(), "utf8"),
  })
  parts.push({
    name: "xl/workbook.xml",
    data: Buffer.from(buildWorkbookXml(sheets.map((s) => s.name)), "utf8"),
  })
  parts.push({
    name: "xl/_rels/workbook.xml.rels",
    data: Buffer.from(buildWorkbookRels(sheets.length), "utf8"),
  })
  parts.push({
    name: "xl/styles.xml",
    data: Buffer.from(STYLES_XML, "utf8"),
  })
  parts.push({
    name: "xl/sharedStrings.xml",
    data: Buffer.from(SHARED_STRINGS_XML, "utf8"),
  })
  sheets.forEach((sheet, i) => {
    parts.push({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      data: Buffer.from(buildSheetXml(sheet), "utf8"),
    })
  })
  return buildZip(parts)
}

export function xlsxFilename(prefix: string): string {
  const d = new Date()
  const date = d.toISOString().slice(0, 10)
  return `${prefix}-${date}.xlsx`
}

export { gzipAsync }
