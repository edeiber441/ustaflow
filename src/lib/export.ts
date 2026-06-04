import "server-only"

import { createClient } from "@/lib/supabase/server"
import { getSession, can } from "@/lib/auth/roles"
import type { ModuleId } from "@/lib/auth/permissions"
import { buildXLSX, type XLSXColumn, type XLSXSheet } from "@/lib/xlsx"
import type {
  Cita,
  Cliente,
  Factura,
  FacturaLinea,
  Movimiento,
  Producto,
  Servicio,
  Trabajador,
} from "@/types/database"

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return ""
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ""
  return d.toISOString().slice(0, 10)
}

function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return ""
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ""
  return d.toISOString().slice(0, 16).replace("T", " ")
}

const clientesColumns: XLSXColumn<Cliente>[] = [
  { header: "ID", key: "id" },
  { header: "Nombre", key: "nombre" },
  { header: "Email", key: "email" },
  { header: "Teléfono", key: "telefono" },
  { header: "Notas", key: "notas" },
  { header: "Creado", key: "created_at", format: (r) => fmtDate(r.created_at) },
]

const serviciosColumns: XLSXColumn<Servicio>[] = [
  { header: "ID", key: "id" },
  { header: "Nombre", key: "nombre" },
  { header: "Precio", key: "precio" },
  { header: "Duración (min)", key: "duracion_min" },
  { header: "Descripción", key: "descripcion" },
  { header: "Activo", key: "activo", format: (r) => (r.activo ? "Sí" : "No") },
]

const productosColumns: XLSXColumn<Producto>[] = [
  { header: "ID", key: "id" },
  { header: "Nombre", key: "nombre" },
  { header: "SKU", key: "sku" },
  { header: "Precio", key: "precio" },
  { header: "Stock", key: "stock" },
  { header: "Descripción", key: "descripcion" },
  { header: "Activo", key: "activo", format: (r) => (r.activo ? "Sí" : "No") },
]

const trabajadoresColumns: XLSXColumn<Trabajador>[] = [
  { header: "ID", key: "id" },
  { header: "Nombre", key: "nombre" },
  { header: "Email", key: "email" },
  { header: "Teléfono", key: "telefono" },
  { header: "Comisión (%)", key: "comision_pct" },
  { header: "Activo", key: "activo", format: (r) => (r.activo ? "Sí" : "No") },
  { header: "Con acceso", key: "user_id", format: (r) => (r.user_id ? "Sí" : "No") },
]

type CitaRow = Cita & {
  cliente_nombre: string | null
  trabajador_nombre: string | null
  servicio_nombre: string | null
}
const citasColumns: XLSXColumn<CitaRow>[] = [
  { header: "ID", key: "id" },
  { header: "Fecha", key: "fecha_hora_inicio", format: (r) => fmtDate(r.fecha_hora_inicio) },
  { header: "Hora inicio", key: "fecha_hora_inicio", format: (r) => fmtDateTime(r.fecha_hora_inicio) },
  { header: "Hora fin", key: "fecha_hora_fin", format: (r) => fmtDateTime(r.fecha_hora_fin) },
  { header: "Cliente", key: "cliente_nombre" },
  { header: "Colaborador", key: "trabajador_nombre" },
  { header: "Servicio", key: "servicio_nombre" },
  { header: "Estado", key: "estado" },
  { header: "Título", key: "titulo" },
  { header: "Notas", key: "notas" },
]

const finanzasColumns: XLSXColumn<Movimiento>[] = [
  { header: "ID", key: "id" },
  { header: "Fecha", key: "fecha" },
  { header: "Tipo", key: "tipo" },
  { header: "Monto", key: "monto" },
  { header: "Descripción", key: "descripcion" },
]

type FacturaRow = Factura & {
  cliente_nombre: string | null
}
const facturasColumns: XLSXColumn<FacturaRow>[] = [
  { header: "ID", key: "id" },
  { header: "Número", key: "numero" },
  { header: "Fecha emisión", key: "fecha_emision" },
  { header: "Fecha vencimiento", key: "fecha_vencimiento" },
  { header: "Cliente", key: "cliente_nombre" },
  { header: "Estado", key: "estado" },
  { header: "Subtotal", key: "subtotal" },
  { header: "Tasa impuesto", key: "tasa_impuesto" },
  { header: "Impuestos", key: "impuestos" },
  { header: "Total", key: "total" },
  { header: "Notas", key: "notas" },
]

type FacturaLineaRow = FacturaLinea & {
  numero_factura: string
  producto_nombre: string | null
  servicio_nombre: string | null
  trabajador_nombre: string | null
}
const facturaLineasColumns: XLSXColumn<FacturaLineaRow>[] = [
  { header: "ID", key: "id" },
  { header: "Factura #", key: "numero_factura" },
  { header: "Tipo", key: "tipo" },
  { header: "Descripción", key: "descripcion" },
  { header: "Cantidad", key: "cantidad" },
  { header: "Precio unitario", key: "precio_unitario" },
  { header: "Subtotal", key: "subtotal" },
  { header: "Producto", key: "producto_nombre" },
  { header: "Servicio", key: "servicio_nombre" },
  { header: "Colaborador", key: "trabajador_nombre" },
]

export type ExportResult = {
  ok: boolean
  buffer?: Buffer
  filename?: string
  message?: string
  counts?: Record<string, number>
}

export async function buildTenantExport(): Promise<ExportResult> {
  const session = await getSession()
  if (!session) {
    return { ok: false, message: "No autenticado." }
  }
  const tenantId = session.tenantId
  if (!tenantId) {
    return { ok: false, message: "No se pudo determinar el tenant." }
  }

  const perms = session.permissions
  const allowed = (m: ModuleId) => session.isSuperAdmin || can(perms, m)

  const supabase = await createClient()
  const sheets: XLSXSheet<unknown>[] = []
  const counts: Record<string, number> = {}

  if (allowed("clientes")) {
    const { data } = await supabase
      .from("clientes")
      .select("*")
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: true })
    const rows = (data ?? []) as Cliente[]
    sheets.push({ name: "Clientes", columns: clientesColumns as XLSXColumn<unknown>[], rows })
    counts.clientes = rows.length
  }

  if (allowed("services")) {
    const { data } = await supabase
      .from("servicios")
      .select("*")
      .eq("tenant_id", tenantId)
      .order("nombre", { ascending: true })
    const rows = (data ?? []) as Servicio[]
    sheets.push({ name: "Servicios", columns: serviciosColumns as XLSXColumn<unknown>[], rows })
    counts.servicios = rows.length
  }

  if (allowed("inventory")) {
    const { data } = await supabase
      .from("productos")
      .select("*")
      .eq("tenant_id", tenantId)
      .order("nombre", { ascending: true })
    const rows = (data ?? []) as Producto[]
    sheets.push({ name: "Inventario", columns: productosColumns as XLSXColumn<unknown>[], rows })
    counts.productos = rows.length
  }

  if (allowed("workers")) {
    const { data } = await supabase
      .from("trabajadores")
      .select("*")
      .eq("tenant_id", tenantId)
      .order("nombre", { ascending: true })
    const rows = (data ?? []) as Trabajador[]
    sheets.push({
      name: "Colaboradores",
      columns: trabajadoresColumns as XLSXColumn<unknown>[],
      rows,
    })
    counts.trabajadores = rows.length
  }

  if (allowed("calendar")) {
    const [citasRes, clientesRes, trabajadoresRes, serviciosRes] =
      await Promise.all([
        supabase
          .from("citas")
          .select("*")
          .eq("tenant_id", tenantId)
          .order("fecha_hora_inicio", { ascending: true })
          .limit(10000),
        allowed("clientes")
          ? supabase
              .from("clientes")
              .select("id, nombre")
              .eq("tenant_id", tenantId)
          : Promise.resolve({ data: [] as { id: string; nombre: string }[] }),
        allowed("workers")
          ? supabase
              .from("trabajadores")
              .select("id, nombre")
              .eq("tenant_id", tenantId)
          : Promise.resolve({ data: [] as { id: string; nombre: string }[] }),
        allowed("services")
          ? supabase
              .from("servicios")
              .select("id, nombre")
              .eq("tenant_id", tenantId)
          : Promise.resolve({ data: [] as { id: string; nombre: string }[] }),
      ])

    const clienteMap = new Map<string, string>()
    for (const c of (clientesRes.data ?? []) as { id: string; nombre: string }[]) {
      clienteMap.set(c.id, c.nombre)
    }
    const trabajadorMap = new Map<string, string>()
    for (const t of (trabajadoresRes.data ?? []) as { id: string; nombre: string }[]) {
      trabajadorMap.set(t.id, t.nombre)
    }
    const servicioMap = new Map<string, string>()
    for (const s of (serviciosRes.data ?? []) as { id: string; nombre: string }[]) {
      servicioMap.set(s.id, s.nombre)
    }

    const citasRows: CitaRow[] = ((citasRes.data ?? []) as Cita[]).map((c) => ({
      ...c,
      cliente_nombre: c.cliente_id ? clienteMap.get(c.cliente_id) ?? null : null,
      trabajador_nombre: c.trabajador_id
        ? trabajadorMap.get(c.trabajador_id) ?? null
        : null,
      servicio_nombre: c.servicio_id ? servicioMap.get(c.servicio_id) ?? null : null,
    }))
    sheets.push({
      name: "Citas",
      columns: citasColumns as XLSXColumn<unknown>[],
      rows: citasRows,
    })
    counts.citas = citasRows.length
  }

  if (allowed("finances")) {
    const { data } = await supabase
      .from("finanzas")
      .select("*")
      .eq("tenant_id", tenantId)
      .order("fecha", { ascending: false })
    const rows = (data ?? []) as Movimiento[]
    sheets.push({
      name: "Finanzas",
      columns: finanzasColumns as XLSXColumn<unknown>[],
      rows,
    })
    counts.movimientos = rows.length
  }

  if (allowed("invoices")) {
    const [facturasRes, clientesRes, productosRes, serviciosRes, trabajadoresRes] =
      await Promise.all([
        supabase
          .from("facturas")
          .select("*")
          .eq("tenant_id", tenantId)
          .order("fecha_emision", { ascending: false }),
        allowed("clientes")
          ? supabase
              .from("clientes")
              .select("id, nombre")
              .eq("tenant_id", tenantId)
          : Promise.resolve({ data: [] as { id: string; nombre: string }[] }),
        allowed("inventory")
          ? supabase
              .from("productos")
              .select("id, nombre")
              .eq("tenant_id", tenantId)
          : Promise.resolve({ data: [] as { id: string; nombre: string }[] }),
        allowed("services")
          ? supabase
              .from("servicios")
              .select("id, nombre")
              .eq("tenant_id", tenantId)
          : Promise.resolve({ data: [] as { id: string; nombre: string }[] }),
        allowed("workers")
          ? supabase
              .from("trabajadores")
              .select("id, nombre")
              .eq("tenant_id", tenantId)
          : Promise.resolve({ data: [] as { id: string; nombre: string }[] }),
      ])

    const numeroMap = new Map<string, string>()
    for (const f of (facturasRes.data ?? []) as Factura[]) {
      numeroMap.set(f.id, f.numero)
    }
    const ids = Array.from(numeroMap.keys())
    const lineasRes =
      ids.length === 0
        ? { data: [] as FacturaLinea[] }
        : await supabase
            .from("factura_lineas")
            .select("*")
            .in("factura_id", ids)
            .order("created_at", { ascending: true })
            .limit(20000)
            .then((r) => ({ data: (r.data ?? []) as FacturaLinea[] }))

    const clienteMap = new Map<string, string>()
    for (const c of (clientesRes.data ?? []) as { id: string; nombre: string }[]) {
      clienteMap.set(c.id, c.nombre)
    }
    const productoMap = new Map<string, string>()
    for (const p of (productosRes.data ?? []) as { id: string; nombre: string }[]) {
      productoMap.set(p.id, p.nombre)
    }
    const servicioMap = new Map<string, string>()
    for (const s of (serviciosRes.data ?? []) as { id: string; nombre: string }[]) {
      servicioMap.set(s.id, s.nombre)
    }
    const trabajadorMap = new Map<string, string>()
    for (const t of (trabajadoresRes.data ?? []) as { id: string; nombre: string }[]) {
      trabajadorMap.set(t.id, t.nombre)
    }

    const facturasRows: FacturaRow[] = ((facturasRes.data ?? []) as Factura[]).map(
      (f) => ({
        ...f,
        cliente_nombre: f.cliente_id ? clienteMap.get(f.cliente_id) ?? null : null,
      }),
    )
    sheets.push({
      name: "Facturas",
      columns: facturasColumns as XLSXColumn<unknown>[],
      rows: facturasRows,
    })
    counts.facturas = facturasRows.length

    const lineasRows: FacturaLineaRow[] = ((lineasRes.data ?? []) as FacturaLinea[]).map(
      (l) => ({
        ...l,
        numero_factura: numeroMap.get(l.factura_id) ?? "",
        producto_nombre: l.producto_id ? productoMap.get(l.producto_id) ?? null : null,
        servicio_nombre: l.servicio_id ? servicioMap.get(l.servicio_id) ?? null : null,
        trabajador_nombre: l.trabajador_id
          ? trabajadorMap.get(l.trabajador_id) ?? null
          : null,
      }),
    )
    sheets.push({
      name: "Factura líneas",
      columns: facturaLineasColumns as XLSXColumn<unknown>[],
      rows: lineasRows,
    })
    counts.factura_lineas = lineasRows.length
  }

  const buffer = buildXLSX(sheets)
  const d = new Date().toISOString().slice(0, 10)
  return {
    ok: true,
    buffer,
    filename: `ustaflow-export-${d}.xlsx`,
    counts,
  }
}
