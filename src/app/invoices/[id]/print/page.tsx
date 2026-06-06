import { notFound } from "next/navigation"
import { format, parseISO } from "date-fns"
import { es } from "date-fns/locale"

import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { PrintActions } from "@/components/invoices/print-button"
import { getFacturaConLineasAction } from "@/app/(dashboard)/invoices/actions"
import { getCurrentProfile, getCurrentTenant } from "@/lib/auth/membership-server"
import { formatCOP, formatCOPDecimal } from "@/lib/format"
import { cn } from "@/lib/utils"
import { DOCUMENT_TYPE_OPTIONS, type EstadoFactura, type Tenant } from "@/types/database"

interface PageProps {
  params: Promise<{ id: string }>
}

const ESTADO_LABEL: Record<EstadoFactura, string> = {
  emitida: "Emitida",
  pagada: "Pagada",
  no_pagada: "No pagada",
}

const ESTADO_CLASS: Record<EstadoFactura, string> = {
  emitida: "border-foreground/30 bg-foreground/10 text-foreground",
  pagada: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  no_pagada: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
}

function formatDate(iso: string): string {
  return format(parseISO(iso), "dd 'de' MMMM 'de' yyyy", { locale: es })
}

const DOC_LABEL: Record<string, string> = Object.fromEntries(
  DOCUMENT_TYPE_OPTIONS.map((o) => [o.value, o.value]),
)

/**
 * Resuelve la identificación fiscal del emisor:
 *   1. Si tiene NIT propio configurado → "NIT {nit}-{dv}".
 *   2. Si NO tiene NIT pero tiene documento del dueño → "{TIPO} {numero}".
 *   3. Si no tiene nada → texto "pendiente" para que el usuario lo note.
 *
 * El usuario debe completar la config en /settings → Identidad del negocio.
 */
function resolveEmisorIdentificacion(tenant: Tenant | null): {
  label: string
  pending: boolean
} {
  if (tenant?.nit) {
    return {
      label: `NIT ${tenant.nit}${tenant.dv ? `-${tenant.dv}` : ""}`,
      pending: false,
    }
  }
  const type = tenant?.owner_document_type
  const num = tenant?.owner_document_number?.trim()
  if (type && num) {
    return {
      label: `${DOC_LABEL[type] ?? type} ${num}`,
      pending: false,
    }
  }
  return {
    label: "Nit / Identificación: pendiente",
    pending: true,
  }
}

/**
 * Vista de impresión de la factura.
 *
 * Esta ruta es TOP-LEVEL (no está bajo `(dashboard)`) para que la
 * impresión NO incluya el sidebar / header / banners del panel.
 * Al abrir el diálogo de impresión, solo aparece la hoja de la factura.
 */
export default async function PrintInvoicePage({ params }: PageProps) {
  const { id } = await params
  const [factura, profile, tenant] = await Promise.all([
    getFacturaConLineasAction(id),
    getCurrentProfile(),
    getCurrentTenant(),
  ])
  if (!factura) notFound()

  const emisorIdent = resolveEmisorIdentificacion(tenant)
  const businessName = tenant?.business_name?.trim() || "Tu Negocio"
  const logoUrl = tenant?.logo_url ?? null

  return (
    <div className="min-h-screen bg-muted/30 print:bg-white">
      {factura.dian_excluded ? (
        <div
          role="status"
          className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-center text-xs font-medium text-amber-800 dark:text-amber-300 print:border-amber-500/40 print:bg-amber-500/10"
        >
          Factura interna — no es una factura electrónica DIAN.
        </div>
      ) : null}

      <PrintActions
        backHref={`/invoices/${factura.id}`}
        numero={factura.numero}
      />

      {/* Hoja de la factura */}
      <article className="mx-auto my-6 max-w-3xl bg-card p-8 shadow-sm print:my-0 print:shadow-none print:border-0 print:bg-white">
        <header className="flex flex-col gap-4 border-b pb-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoUrl}
                alt={`Logo de ${businessName}`}
                className="h-16 w-16 shrink-0 rounded-md border border-border object-contain"
              />
            ) : null}
            <div>
              <p className="text-base font-semibold leading-tight tracking-tight text-foreground">
                {businessName}
              </p>
              <p
                className={cn(
                  "mt-0.5 text-xs",
                  emisorIdent.pending
                    ? "text-amber-700 dark:text-amber-400"
                    : "text-muted-foreground",
                )}
              >
                {emisorIdent.label}
              </p>
              {profile?.full_name && profile.full_name !== businessName ? (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {profile.full_name}
                </p>
              ) : null}
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">
              Factura
            </p>
            <h1 className="font-mono text-2xl font-semibold tracking-tight">
              {factura.numero}
            </h1>
            <Badge
              variant="outline"
              className={cn("mt-1 border text-sm", ESTADO_CLASS[factura.estado])}
            >
              {ESTADO_LABEL[factura.estado]}
            </Badge>
            <p className="mt-2 text-xs text-muted-foreground">
              Emisión: {formatDate(factura.fecha_emision)}
            </p>
          </div>
        </header>

        <section className="mt-6 grid gap-6 sm:grid-cols-2">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              De
            </p>
            <p className="mt-1 font-medium">{businessName}</p>
            <p
              className={cn(
                "text-sm",
                emisorIdent.pending
                  ? "text-amber-700 dark:text-amber-400"
                  : "text-muted-foreground",
              )}
            >
              {emisorIdent.label}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Para
            </p>
            {factura.cliente_id ? (
              <ClienteBlock clienteId={factura.cliente_id} />
            ) : (
              <p className="mt-1 text-sm italic text-muted-foreground">
                Sin cliente asignado
              </p>
            )}
          </div>
        </section>

        <section className="mt-8">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">#</TableHead>
                <TableHead>Descripción</TableHead>
                <TableHead className="w-20 text-right">Cant.</TableHead>
                <TableHead className="w-32 text-right">Precio unit.</TableHead>
                <TableHead className="w-32 text-right">Subtotal</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {factura.lineas.map((l, i) => (
                <TableRow key={l.id}>
                  <TableCell className="text-muted-foreground">
                    {i + 1}
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    {l.descripcion}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {Number(l.cantidad)}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {formatCOPDecimal(Number(l.precio_unitario))}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {formatCOPDecimal(Number(l.subtotal))}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>

        <section className="mt-6 flex justify-end">
          <dl className="w-full max-w-xs space-y-2 text-sm">
            <div className="flex items-center justify-between border-t pt-2 text-base font-semibold">
              <dt>Total</dt>
              <dd className="font-mono tabular-nums">
                {formatCOP(Number(factura.total))}
              </dd>
            </div>
          </dl>
        </section>

        {factura.notas ? (
          <section className="mt-8 border-t pt-6">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Notas
            </p>
            <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
              {factura.notas}
            </p>
          </section>
        ) : null}

        <footer className="mt-12 border-t pt-4 text-center text-xs text-muted-foreground">
          Gracias por tu preferencia.
        </footer>
      </article>

      {/* Estilos específicos para impresión */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @media print {
              body { background: #fff !important; }
              .no-print { display: none !important; }
              @page { margin: 1.2cm; size: A4; }
            }
          `,
        }}
      />
    </div>
  )
}

/** Sub-componente que obtiene el nombre del cliente (server-side). */
async function ClienteBlock({ clienteId }: { clienteId: string }) {
  const { createClient } = await import("@/lib/supabase/server")
  const supabase = await createClient()
  const { data } = await supabase
    .from("clientes")
    .select("nombre, email, telefono")
    .eq("id", clienteId)
    .maybeSingle()
  if (!data) {
    return (
      <p className="mt-1 text-sm italic text-muted-foreground">
        Cliente no encontrado
      </p>
    )
  }
  return (
    <>
      <p className="mt-1 font-medium">{data.nombre}</p>
      {data.email ? (
        <p className="text-sm text-muted-foreground">{data.email}</p>
      ) : null}
      {data.telefono ? (
        <p className="text-sm text-muted-foreground">{data.telefono}</p>
      ) : null}
    </>
  )
}
